import { randomUUID } from 'node:crypto'
import type { BotGroupMessage } from '../../shared/bots/bot-group'
import type { ExternalAgentRecord } from '../../shared/external-agents/external-agent-types'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { botGroupMessageSummary } from '../bots/bot-group-attachments'
import type { BotGroupStore } from '../bots/bot-group-store'
import { maskOutboundText } from './external-group-attachments'
import { findExternalAskMessage } from './external-group-store-queries'
import type { ExternalAgentGatewayStore } from './gateway-store'

export type ExternalGroupRuntimeHandle = {
  store: BotGroupStore
  queues: Map<string, Promise<void>>
  changed: (groupId?: string) => void
  markUnread: (groupId: string) => void
  handOffMentions: (input: {
    sourceMessage: BotGroupMessage
    speakerExternalId: string
    speakerName: string
    replyText: string
  }) => Promise<unknown>
  onStageSettled?: (message: BotGroupMessage) => Promise<unknown>
}

export type PostExternalReplyInput = {
  text: string
  requestId?: string
  opKey?: string
  lastSeenSeq?: number
  ignoreNew?: boolean
  threadId?: string
}

export type PostExternalReplyResult =
  | { kind: 'ok'; messageId: string; sequence: number; duplicated?: boolean }
  | {
      kind: 'conflict'
      latestSequence: number
      newMessages: {
        id: string
        sequence: number
        author: { name: string; human: boolean; isOwner: boolean }
        text: string
        createdAt: number
      }[]
    }
  | { kind: 'forbidden'; error: string }
  | { kind: 'not-found'; error: string }

export function formatOutboundAuthor(message: Pick<BotGroupMessage, 'author'>): {
  name: string
  human: boolean
  isOwner: boolean
} {
  if (message.author.kind === 'owner') {
    return { name: 'Owner', human: true, isOwner: true }
  }
  return { name: message.author.name, human: false, isOwner: false }
}

export function locateActiveExternalAskMessage(
  groups: Pick<ExternalGroupRuntimeHandle, 'store'>,
  groupId: string,
  agentId: string,
  requestId?: string
): BotGroupMessage | null {
  if (requestId) {
    const direct = findExternalAskMessage(groups.store, requestId)
    if (direct && direct.groupId === groupId) {
      return direct
    }
  }
  return (
    groups.store
      .messages(groupId, 40)
      .findLast(
        (entry) =>
          entry.externalAsks?.some(
            (ask) => ask.externalAgentId === agentId && !ask.reply && !ask.stopped
          ) === true
      ) ?? null
  )
}

export function commitExternalReply(input: {
  groups: ExternalGroupRuntimeHandle
  store: ExternalAgentGatewayStore
  agent: ExternalAgentRecord
  groupId: string
  reply: PostExternalReplyInput
  now: number
  clearThinkingTimer: (requestId: string) => void
}): Promise<{ result: PostExternalReplyResult; handoffSource: BotGroupMessage | null }> {
  const { groups, store, agent, groupId, reply, now, clearThinkingTimer } = input
  return runKeyedSerializedOperation(groups.queues, groupId, async () => {
    const roomMessages = groups.store.roomMessages(groupId, reply.threadId, 40)
    const latestSeq = roomMessages.at(-1)?.sequence ?? 0
    if (reply.lastSeenSeq !== undefined && !reply.ignoreNew && latestSeq > reply.lastSeenSeq) {
      const newMessages = roomMessages
        .filter((entry) => entry.sequence > (reply.lastSeenSeq ?? 0))
        .map((entry) => ({
          id: entry.id,
          sequence: entry.sequence,
          author: formatOutboundAuthor(entry),
          text: maskOutboundText(entry.text),
          createdAt: entry.createdAt
        }))
      return {
        result: { kind: 'conflict', latestSequence: latestSeq, newMessages },
        handoffSource: null
      }
    }

    const target = locateActiveExternalAskMessage(groups, groupId, agent.id, reply.requestId)
    const matchedAsk = target?.externalAsks?.find(
      (entry) =>
        entry.externalAgentId === agent.id &&
        !entry.reply &&
        (!reply.requestId || entry.requestId === reply.requestId)
    )
    if (target?.externalAsks && matchedAsk) {
      clearThinkingTimer(matchedAsk.requestId)
      const updated: BotGroupMessage = {
        ...target,
        externalAsks: target.externalAsks.map((entry) => {
          if (entry.requestId !== matchedAsk.requestId) {
            return entry
          }
          const { thinkingUntil: _cleared, ...rest } = entry
          return {
            ...rest,
            state: 'sent' as const,
            reply: { kind: 'answer' as const, text: reply.text, at: now }
          }
        })
      }
      groups.store.update(updated)
      groups.store.setLatest(
        groupId,
        { authorName: agent.name, text: reply.text, at: now },
        { after: latestSeq, reply: groups.store.reserveReplyOrder() }
      )
      if (reply.opKey) {
        store.recordOpKey(agent.id, groupId, reply.opKey, updated.id, now)
      }
      groups.markUnread(groupId)
      groups.changed(groupId)
      return {
        result: { kind: 'ok', messageId: updated.id, sequence: updated.sequence },
        handoffSource: updated
      }
    }

    const appended = groups.store.append({
      id: `ext-msg-${randomUUID()}`,
      groupId,
      ...(reply.threadId ? { threadId: reply.threadId } : {}),
      author: { kind: 'bot', id: `external:${agent.id}`, name: agent.name },
      text: reply.text,
      createdAt: now,
      turns: []
    })
    groups.store.setLatest(
      groupId,
      { authorName: agent.name, text: botGroupMessageSummary(appended), at: now },
      { post: appended.sequence }
    )
    if (reply.opKey) {
      store.recordOpKey(agent.id, groupId, reply.opKey, appended.id, now)
    }
    groups.markUnread(groupId)
    groups.changed(groupId)
    return {
      result: { kind: 'ok', messageId: appended.id, sequence: appended.sequence },
      handoffSource: appended
    }
  })
}
