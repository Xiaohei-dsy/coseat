import {
  BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH,
  truncateRosterSummary,
  type BotRosterEntry
} from '../../shared/bot-roster'
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import {
  botGroupTurnReplyText,
  type BotGroup,
  type BotGroupMessage
} from '../../shared/bots/bot-group'
import {
  externalMemberKey,
  type BotGroupExternalAsk,
  type BotGroupExternalMember,
  type ExternalAgentRecord
} from '../../shared/external-agents/external-agent-types'
import type { RemoteWorkspaceCapabilityDescriptor } from '../../shared/external-agents/remote-workspace-types'
import { type ExternalAttachmentStaging, maskOutboundText } from './external-group-attachments'
import {
  formatOutboundAuthor,
  type ExternalGroupRuntimeHandle
} from './external-group-reply-commit'
import type { ExternalAgentGatewayStore, StoredInboxItem } from './gateway-store'
import { advanceGroupReadWatermark } from './group-read-watermarks-store'
import { resolveMessageCoordinationHint } from './group-mention-coordination'
import type { ExternalGroupMemberSummary } from './group-roster-context'
import type { ExternalWakeDispatcher } from './wake-dispatcher'

export function resolveExternalGroupMembers(
  store: ExternalAgentGatewayStore,
  externalAgentIds: readonly string[],
  joinedAfter: number,
  existing?: readonly BotGroupExternalMember[]
): BotGroupExternalMember[] {
  const kept = new Map((existing ?? []).map((member) => [member.externalAgentId, member]))
  const seen = new Set<string>()
  const resolved: BotGroupExternalMember[] = []
  for (const agentId of externalAgentIds) {
    if (seen.has(agentId)) {
      throw new BotFailureError('groupBotTwice')
    }
    seen.add(agentId)
    const prior = kept.get(agentId)
    const agent = store.getAgent(agentId)
    if (!agent && !prior) {
      throw new BotFailureError('groupBotGone')
    }
    resolved.push(
      agent
        ? {
            externalAgentId: agent.id,
            name: agent.name,
            platform: agent.platform,
            avatar: agent.avatar,
            joinedAfter: prior?.joinedAfter ?? joinedAfter,
            checkinEveryMinutes: agent.checkinEveryMinutes
          }
        : prior!
    )
  }
  return resolved
}

export type ExternalRecentContextEntry = {
  id: string
  sequence: number
  author: { name: string; human: boolean; isOwner: boolean }
  text: string
  createdAt: number
}

const DEFAULT_RECENT_CONTEXT_ENTRY_CHARS = 2_000
const DEFAULT_RECENT_CONTEXT_ITEMS = 30
const DEFAULT_RECENT_CONTEXT_TOTAL_CHARS = 16_000

function truncateContextText(text: string, maxChars: number): string {
  const trimmed = text.trim()
  if (trimmed.length <= maxChars) {
    return trimmed
  }
  return `${trimmed.slice(0, Math.max(1, maxChars - 1))}…`
}

export function buildExternalRecentContext(
  history: readonly BotGroupMessage[],
  completed?: ReadonlyMap<string, string>,
  options?: { maxItems?: number; maxTotalChars?: number; maxEntryChars?: number }
): ExternalRecentContextEntry[] {
  const maxItems = options?.maxItems ?? DEFAULT_RECENT_CONTEXT_ITEMS
  const maxTotalChars = options?.maxTotalChars ?? DEFAULT_RECENT_CONTEXT_TOTAL_CHARS
  const maxEntryChars = options?.maxEntryChars ?? DEFAULT_RECENT_CONTEXT_ENTRY_CHARS
  const flattened: ExternalRecentContextEntry[] = []

  for (const entry of history) {
    if (entry.text.trim().length > 0) {
      flattened.push({
        id: entry.id,
        sequence: entry.sequence,
        author: formatOutboundAuthor(entry),
        text: truncateContextText(maskOutboundText(entry.text), maxEntryChars),
        createdAt: entry.createdAt
      })
    }
    for (const turn of entry.turns) {
      const replyText =
        completed?.get(turn.operationId) ?? botGroupTurnReplyText(turn.reply, turn.answer)
      if (replyText && replyText.trim().length > 0) {
        flattened.push({
          id: turn.operationId,
          sequence: entry.sequence,
          author: { name: turn.botName, human: false, isOwner: false },
          text: truncateContextText(maskOutboundText(replyText), maxEntryChars),
          createdAt: entry.createdAt
        })
      }
    }
    for (const ask of entry.remoteAsks ?? []) {
      if (ask.reply?.kind === 'answer' && ask.reply.text.trim().length > 0) {
        flattened.push({
          id: ask.requestId,
          sequence: entry.sequence,
          author: { name: ask.name, human: false, isOwner: false },
          text: truncateContextText(maskOutboundText(ask.reply.text), maxEntryChars),
          createdAt: entry.createdAt
        })
      }
    }
    for (const ask of entry.externalAsks ?? []) {
      if (ask.reply?.kind === 'answer' && ask.reply.text.trim().length > 0) {
        flattened.push({
          id: ask.requestId,
          sequence: entry.sequence,
          author: { name: ask.name, human: false, isOwner: false },
          text: truncateContextText(maskOutboundText(ask.reply.text), maxEntryChars),
          createdAt: ask.reply.at
        })
      }
    }
  }

  const bounded = flattened.slice(-maxItems)
  let totalChars = 0
  let start = bounded.length
  for (let index = bounded.length - 1; index >= 0; index -= 1) {
    const cost = bounded[index].text.length + bounded[index].author.name.length + 48
    if (start < bounded.length && totalChars + cost > maxTotalChars) {
      break
    }
    totalChars += cost
    start = index
  }
  return bounded.slice(start)
}

export function enqueueExternalGroupAsks(deps: {
  store: ExternalAgentGatewayStore
  attachments: ExternalAttachmentStaging
  wakeDispatcher: ExternalWakeDispatcher
  onInboxItemEnqueued: (item: StoredInboxItem) => void
  group: BotGroup
  message: BotGroupMessage
  rootMessage?: BotGroupMessage
  asks: readonly BotGroupExternalAsk[]
  history: readonly BotGroupMessage[]
  completed?: ReadonlyMap<string, string>
  members?: readonly ExternalGroupMemberSummary[]
  resolveWorkspaceDescriptor?: (
    groupId: string,
    externalAgentId: string
  ) => RemoteWorkspaceCapabilityDescriptor | null
}): void {
  const { group, message, asks, members } = deps
  const stagedAttachments = deps.attachments.stage(message.images, asks)
  const recentContext = buildExternalRecentContext(deps.history, deps.completed)
  const isOwnerPost = message.author.kind === 'owner'
  for (const ask of asks) {
    const liveAgent = deps.store.getAgent(ask.externalAgentId)
    const workspace = deps.resolveWorkspaceDescriptor?.(group.id, ask.externalAgentId) ?? null
    const memberName = liveAgent?.name ?? ask.name
    const coordinationHint = resolveMessageCoordinationHint(
      message,
      deps.rootMessage ?? message,
      memberName
    )
    const item = deps.store.enqueueInboxItem({
      externalAgentId: ask.externalAgentId,
      groupId: group.id,
      threadId: message.threadId ?? null,
      messageId: message.id,
      requestId: ask.requestId,
      payload: {
        kind: 'group.ask',
        groupId: group.id,
        groupName: group.name,
        ...(message.threadId ? { threadId: message.threadId } : {}),
        messageId: message.id,
        sequence: message.sequence,
        requestId: ask.requestId,
        you: {
          name: memberName,
          role: truncateRosterSummary(liveAgent?.description, BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH)
        },
        ...(members && members.length > 0 ? { members } : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        ...(workspace && workspace.accessLevel !== 'none' ? { workspace } : {}),
        ...(coordinationHint ? { coordinationHint } : {}),
        author: formatOutboundAuthor(message),
        text: maskOutboundText(message.text),
        attachments: stagedAttachments,
        recentContext,
        createdAt: message.createdAt
      }
    })
    deps.onInboxItemEnqueued(item)
    void deps.wakeDispatcher.dispatch({
      agentId: ask.externalAgentId,
      groupId: group.id,
      requestId: ask.requestId,
      isOwnerMention: isOwnerPost
    })
  }
}

export function listExternalAgentRosterEntries(store: ExternalAgentGatewayStore): BotRosterEntry[] {
  return store.listAgents().map((agent) => ({
    id: agent.id,
    name: agent.name,
    agent: 'external',
    externalPlatform: agent.platform,
    paused: false,
    specialty: truncateRosterSummary(agent.description, BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH),
    linked: []
  }))
}

export function advanceExternalReadOnInboxDelivery(
  groups: ExternalGroupRuntimeHandle,
  agentId: string,
  items: readonly StoredInboxItem[]
): void {
  if (items.length === 0) {
    return
  }
  const changedGroups = new Set<string>()
  for (const item of items) {
    const seq =
      item.payload &&
      typeof item.payload === 'object' &&
      'sequence' in item.payload &&
      typeof item.payload.sequence === 'number' &&
      Number.isFinite(item.payload.sequence)
        ? item.payload.sequence
        : 0
    if (
      seq > 0 &&
      advanceGroupReadWatermark(
        groups.store.db,
        item.groupId,
        item.threadId ?? undefined,
        externalMemberKey(agentId),
        seq
      )
    ) {
      changedGroups.add(item.groupId)
    }
  }
  for (const groupId of changedGroups) {
    groups.changed(groupId)
  }
}

export function recordExternalReadReceipt(
  groups: ExternalGroupRuntimeHandle,
  store: ExternalAgentGatewayStore,
  agent: ExternalAgentRecord,
  groupId: string,
  lastReadSequence: number,
  threadId?: string
): { ok: boolean } {
  let isMember = false
  try {
    isMember =
      groups.store.get(groupId).externalMembers?.some((m) => m.externalAgentId === agent.id) ===
      true
  } catch {
    isMember = false
  }
  if (!isMember) {
    return { ok: false }
  }
  const wmArgs = [
    groups.store.db,
    groupId,
    threadId,
    externalMemberKey(agent.id),
    lastReadSequence
  ] as const
  if (advanceGroupReadWatermark(...wmArgs)) {
    groups.changed(groupId)
  }
  store.touchLastSeen(agent.id)
  return { ok: true }
}
