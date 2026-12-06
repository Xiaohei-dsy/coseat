import { BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH, truncateRosterSummary } from '../../shared/bot-roster'
import {
  externalMemberKey,
  type ExternalAgentRecord
} from '../../shared/external-agents/external-agent-types'
import {
  hasActiveExternalTurn,
  resolveExternalGroupWorkspaceRoots,
  resolveExternalWorkspaceDescriptor
} from './external-group-workspace-bridge'
import {
  advanceExternalReadOnInboxDelivery,
  enqueueExternalGroupAsks,
  listExternalAgentRosterEntries,
  recordExternalReadReceipt,
  resolveExternalGroupMembers
} from './external-group-read-receipts'
import { resolveBridgeMentionStages, resolveBridgeSmartAudience } from './group-smart-routing'
import { advanceGroupReadWatermark } from './group-read-watermarks-store'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { ExternalAttachmentStaging } from './external-group-attachments'
import type { ExternalGroupGatewayHooks } from './external-group-hooks'
import {
  commitExternalReply,
  locateActiveExternalAskMessage,
  type ExternalGroupRuntimeHandle,
  type PostExternalReplyInput,
  type PostExternalReplyResult
} from './external-group-reply-commit'
import { findExternalAskMessage } from './external-group-store-queries'
import type { ExternalAgentGatewayStore, StoredInboxItem } from './gateway-store'
import type { ExternalWakeDispatcher } from './wake-dispatcher'

const THINKING_TTL_MS = 120_000

export type { PostExternalReplyResult } from './external-group-reply-commit'

export class ExternalGroupBridge {
  private readonly attachments = new ExternalAttachmentStaging()
  private readonly thinkingTimers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(
    private readonly store: ExternalAgentGatewayStore,
    private readonly getGroups: () => ExternalGroupRuntimeHandle,
    private readonly wakeDispatcher: ExternalWakeDispatcher,
    private readonly onInboxItemEnqueued: (item: StoredInboxItem) => void,
    private readonly onStopNotified: (
      agentIds: readonly string[],
      groupId: string,
      requestIds: readonly string[]
    ) => void,
    private readonly onAgentsChanged: () => void
  ) {}

  readonly hooks: ExternalGroupGatewayHooks = {
    resolveExternalMembers: (externalAgentIds, joinedAfter, existing) =>
      resolveExternalGroupMembers(this.store, externalAgentIds, joinedAfter, existing),

    hasExternalAgents: () => this.store.listAgents().length > 0,

    getExternalAgentRole: (externalAgentId) =>
      truncateRosterSummary(
        this.store.getAgent(externalAgentId)?.description,
        BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH
      ),

    listExternalRosterEntries: () => listExternalAgentRosterEntries(this.store),

    resolveSmartAudience: (input) => resolveBridgeSmartAudience(input),

    planSmartMentionStages: (input) => resolveBridgeMentionStages(input),

    onGroupMessagePosted: (post) => {
      const rootMessage = post.message.rootRequestId
        ? (this.getGroups().store.message(post.message.rootRequestId) ?? undefined)
        : undefined
      enqueueExternalGroupAsks({
        ...post,
        rootMessage,
        store: this.store,
        attachments: this.attachments,
        wakeDispatcher: this.wakeDispatcher,
        onInboxItemEnqueued: this.onInboxItemEnqueued,
        resolveWorkspaceDescriptor: this.resolveWorkspaceDescriptor
      })
    },

    onExternalAsksStopped: (groupId, requestIds) => {
      this.store.cancelInboxRequests(requestIds)
      const affectedAgents = new Set<string>()
      const groups = this.getGroups()
      for (const requestId of requestIds) {
        const msg = findExternalAskMessage(groups.store, requestId)
        const ask = msg?.externalAsks?.find((entry) => entry.requestId === requestId)
        if (ask) {
          affectedAgents.add(ask.externalAgentId)
          this.clearThinkingTimer(ask.requestId)
        }
      }
      this.onStopNotified([...affectedAgents], groupId, requestIds)
    },

    onPendingExternalAsksRestored: (messages) => {
      const now = Date.now()
      for (const message of messages) {
        for (const ask of message.externalAsks ?? []) {
          if (ask.thinkingUntil && ask.thinkingUntil > now && !ask.reply && !ask.stopped) {
            this.armThinkingExpiry(
              message.groupId,
              message.id,
              ask.requestId,
              ask.thinkingUntil - now
            )
          }
        }
      }
    }
  }

  async handleThinking(
    agent: ExternalAgentRecord,
    groupId: string,
    done: boolean,
    requestId?: string
  ): Promise<{ ok: boolean; thinkingUntil: number | null }> {
    const groups = this.getGroups()
    if (!this.isAgentInGroup(groups, agent.id, groupId)) {
      return { ok: false, thinkingUntil: null }
    }
    const now = Date.now()
    const thinkingUntil = done ? undefined : now + THINKING_TTL_MS
    const found = await runKeyedSerializedOperation(groups.queues, groupId, async () => {
      const target = locateActiveExternalAskMessage(groups, groupId, agent.id, requestId)
      const ask = target?.externalAsks?.find(
        (entry) =>
          entry.externalAgentId === agent.id &&
          !entry.reply &&
          !entry.stopped &&
          (!requestId || entry.requestId === requestId)
      )
      if (!target?.externalAsks || !ask) {
        return null
      }
      groups.store.update({
        ...target,
        externalAsks: target.externalAsks.map((entry) => {
          if (entry.requestId !== ask.requestId) {
            return entry
          }
          if (thinkingUntil === undefined) {
            const { thinkingUntil: _cleared, ...rest } = entry
            return rest
          }
          return { ...entry, state: 'sent' as const, thinkingUntil }
        })
      })
      groups.changed(groupId)
      return { messageId: target.id, requestId: ask.requestId }
    })

    if (found) {
      if (thinkingUntil === undefined) {
        this.clearThinkingTimer(found.requestId)
      } else {
        this.armThinkingExpiry(groupId, found.messageId, found.requestId, THINKING_TTL_MS)
      }
    }
    this.store.touchLastSeen(agent.id, now)
    return { ok: true, thinkingUntil: thinkingUntil ?? null }
  }

  async handlePostMessage(
    agent: ExternalAgentRecord,
    groupId: string,
    reply: PostExternalReplyInput
  ): Promise<PostExternalReplyResult> {
    const groups = this.getGroups()
    if (!this.isAgentInGroup(groups, agent.id, groupId)) {
      return { kind: 'forbidden', error: 'Assistant is not a member of this group.' }
    }
    if (reply.opKey) {
      const priorMessageId = this.store.findOpKey(agent.id, groupId, reply.opKey)
      if (priorMessageId) {
        const existing = groups.store.message(priorMessageId)
        return {
          kind: 'ok',
          messageId: priorMessageId,
          sequence: existing?.sequence ?? 0,
          duplicated: true
        }
      }
    }
    const now = Date.now()
    const outcome = await commitExternalReply({
      groups,
      store: this.store,
      agent,
      groupId,
      reply,
      now,
      clearThinkingTimer: (id) => this.clearThinkingTimer(id)
    })
    this.store.touchLastSeen(agent.id, now)
    if (outcome.result.kind === 'ok') {
      const seq = Math.max(reply.lastSeenSeq ?? 0, outcome.result.sequence)
      if (
        advanceGroupReadWatermark(
          groups.store.db,
          groupId,
          reply.threadId,
          externalMemberKey(agent.id),
          seq
        )
      ) {
        groups.changed(groupId)
      }
    }
    this.onAgentsChanged()
    if (outcome.handoffSource) {
      const source = outcome.handoffSource
      void groups
        .handOffMentions({
          sourceMessage: source,
          speakerExternalId: agent.id,
          speakerName: agent.name,
          replyText: reply.text
        })
        .catch((error: unknown) =>
          console.warn('[external-agent-gateway] handoff mentions failed', error)
        )
        .finally(() => {
          void groups
            .onStageSettled?.(source)
            ?.catch((error: unknown) =>
              console.warn('[external-agent-gateway] stage advancement failed', error)
            )
        })
    }
    return outcome.result
  }

  handleReadReceipt = (
    agent: ExternalAgentRecord,
    groupId: string,
    seq: number,
    threadId?: string
  ) => recordExternalReadReceipt(this.getGroups(), this.store, agent, groupId, seq, threadId)

  noteInboxDelivered = (agentId: string, items: readonly StoredInboxItem[]) =>
    advanceExternalReadOnInboxDelivery(this.getGroups(), agentId, items)

  readAttachment = (agentId: string, attachmentId: string) =>
    this.attachments.read(agentId, attachmentId)

  isMemberOfGroup = (agentId: string, groupId: string) =>
    this.isAgentInGroup(this.getGroups(), agentId, groupId)
  hasActiveTurn = (agentId: string, groupId: string, requestId: string) =>
    hasActiveExternalTurn(this.getGroups(), agentId, groupId, requestId)
  resolveWorkspaceDescriptor = (groupId: string, externalAgentId: string) =>
    resolveExternalWorkspaceDescriptor(this.store, this.getGroups(), groupId, externalAgentId)
  resolveGroupWorkspaceRoots = (groupId: string) =>
    resolveExternalGroupWorkspaceRoots(this.getGroups(), groupId)
  notifyGroupChanged = (groupId: string) => this.getGroups().changed(groupId)

  dispose(): void {
    for (const timer of this.thinkingTimers.values()) {
      clearTimeout(timer)
    }
    this.thinkingTimers.clear()
  }

  private isAgentInGroup(
    groups: Pick<ExternalGroupRuntimeHandle, 'store'>,
    agentId: string,
    groupId: string
  ): boolean {
    try {
      const group = groups.store.get(groupId)
      return group.externalMembers?.some((member) => member.externalAgentId === agentId) === true
    } catch {
      return false
    }
  }

  private armThinkingExpiry(
    groupId: string,
    messageId: string,
    requestId: string,
    delayMs: number
  ): void {
    this.clearThinkingTimer(requestId)
    const timer = setTimeout(() => {
      this.thinkingTimers.delete(requestId)
      const groups = this.getGroups()
      void runKeyedSerializedOperation(groups.queues, groupId, async () => {
        const current = groups.store.message(messageId)
        if (!current?.externalAsks) {
          return
        }
        groups.store.update({
          ...current,
          externalAsks: current.externalAsks.map((ask) => {
            if (ask.requestId !== requestId || !ask.thinkingUntil) {
              return ask
            }
            const { thinkingUntil: _expired, ...rest } = ask
            return rest
          })
        })
        groups.changed(groupId)
      }).catch(() => undefined)
    }, delayMs)
    timer.unref?.()
    this.thinkingTimers.set(requestId, timer)
  }

  private clearThinkingTimer(requestId: string): void {
    const existing = this.thinkingTimers.get(requestId)
    if (existing) {
      clearTimeout(existing)
      this.thinkingTimers.delete(requestId)
    }
  }
}
