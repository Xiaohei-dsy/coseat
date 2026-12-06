import { randomUUID } from 'node:crypto'
import type { BotRosterEntry } from '../../shared/bot-roster'
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import type {
  BotGroupExternalAsk,
  BotGroupExternalMember
} from '../../shared/external-agents/external-agent-types'
import { externalMemberKey } from '../../shared/external-agents/external-agent-types'
import type {
  BotGroupMentionStages,
  BotGroupSmartRoute
} from '../../shared/external-agents/smart-router-types'
import type { ExternalGroupMemberSummary, GroupRosterMember } from './group-roster-context'

export type SmartAudienceResolution = {
  audienceIds: string[]
  smartRoute: BotGroupSmartRoute
}

export type SmartMentionStagesResolution = {
  mentionStages: BotGroupMentionStages | null
}

export type ExternalGroupGatewayHooks = {
  resolveExternalMembers: (
    externalAgentIds: readonly string[],
    joinedAfter: number,
    existing?: readonly BotGroupExternalMember[]
  ) => BotGroupExternalMember[]
  hasExternalAgents: () => boolean
  getExternalAgentRole: (externalAgentId: string) => string | null
  listExternalRosterEntries: () => BotRosterEntry[]
  resolveSmartAudience: (input: {
    group: BotGroup
    text: string
    replyTo?: { authorName: string; excerpt: string }
    history: readonly BotGroupMessage[]
    completed: ReadonlyMap<string, string>
    members: readonly GroupRosterMember[]
    pausedLocalBotIds: ReadonlySet<string>
  }) => Promise<SmartAudienceResolution>
  planSmartMentionStages?: (input: {
    group: BotGroup
    text: string
    replyTo?: { authorName: string; excerpt: string }
    history: readonly BotGroupMessage[]
    completed: ReadonlyMap<string, string>
    members: readonly GroupRosterMember[]
    mentionedAudienceIds: readonly string[]
    pausedLocalBotIds: ReadonlySet<string>
  }) => Promise<SmartMentionStagesResolution>
  onGroupMessagePosted: (input: {
    group: BotGroup
    message: BotGroupMessage
    asks: readonly BotGroupExternalAsk[]
    history: readonly BotGroupMessage[]
    completed: ReadonlyMap<string, string>
    members?: readonly ExternalGroupMemberSummary[]
  }) => void
  onExternalAsksStopped: (groupId: string, requestIds: readonly string[]) => void
  onPendingExternalAsksRestored: (messages: readonly BotGroupMessage[]) => void
}

export type ExternalGatewayRuntimeOwner = {
  bots: { list: () => readonly unknown[] }
}

const hooksByRuntime = new WeakMap<ExternalGatewayRuntimeOwner, ExternalGroupGatewayHooks>()

export function setExternalGroupGatewayHooks(
  runtime: ExternalGatewayRuntimeOwner,
  hooks: ExternalGroupGatewayHooks
): void {
  hooksByRuntime.set(runtime, hooks)
}

export function getExternalGroupGatewayHooks(
  runtime: ExternalGatewayRuntimeOwner
): ExternalGroupGatewayHooks | null {
  return hooksByRuntime.get(runtime) ?? null
}

export async function resolveSmartGroupAudience(
  runtime: ExternalGatewayRuntimeOwner,
  input: Parameters<ExternalGroupGatewayHooks['resolveSmartAudience']>[0]
): Promise<SmartAudienceResolution> {
  const hooks = getExternalGroupGatewayHooks(runtime)
  if (!hooks) {
    return { audienceIds: [], smartRoute: { status: 'unconfigured' } }
  }
  return hooks.resolveSmartAudience(input)
}

export async function planSmartGroupMentionStages(
  runtime: ExternalGatewayRuntimeOwner,
  input: Parameters<NonNullable<ExternalGroupGatewayHooks['planSmartMentionStages']>>[0]
): Promise<SmartMentionStagesResolution> {
  const hooks = getExternalGroupGatewayHooks(runtime)
  if (!hooks?.planSmartMentionStages) {
    return { mentionStages: null }
  }
  return hooks.planSmartMentionStages(input)
}

export function buildExternalAsks(
  group: Pick<BotGroup, 'externalMembers'>,
  audience: readonly string[]
): BotGroupExternalAsk[] {
  if (!group.externalMembers?.length) {
    return []
  }
  const audienceSet = new Set(audience)
  return group.externalMembers.flatMap((member) => {
    if (!audienceSet.has(externalMemberKey(member.externalAgentId))) {
      return []
    }
    return [
      {
        requestId: `ext-ask-${randomUUID()}`,
        externalAgentId: member.externalAgentId,
        name: member.name,
        platform: member.platform,
        avatar: member.avatar,
        state: 'queued' as const
      }
    ]
  })
}

export function resolveGroupExternalRoster(
  runtime: ExternalGatewayRuntimeOwner,
  localCount: number,
  requestedIds: readonly string[] | undefined,
  joinedAfter: number,
  existing?: readonly BotGroupExternalMember[]
): BotGroupExternalMember[] {
  const roster =
    requestedIds === undefined
      ? [...(existing ?? [])]
      : requestedIds.length === 0
        ? []
        : (getExternalGroupGatewayHooks(runtime)?.resolveExternalMembers(
            requestedIds,
            joinedAfter,
            existing
          ) ?? [])
  if (localCount + roster.length === 0) {
    throw new BotFailureError('groupEmptyBeforeSend')
  }
  return roster
}

export function resolveCreateExternal(
  runtime: ExternalGatewayRuntimeOwner,
  localCount: number,
  input: { externalAgentIds?: readonly string[] }
): BotGroupExternalMember[] {
  return resolveGroupExternalRoster(runtime, localCount, input.externalAgentIds ?? [], 0)
}

export function resolveUpdateExternal(
  groups: {
    runtime: ExternalGatewayRuntimeOwner
    store: {
      roomMessages: (
        groupId: string,
        threadId: string | undefined,
        limit: number
      ) => { sequence: number }[]
    }
  },
  localCount: number,
  input: { externalAgentIds?: readonly string[] },
  previous: Pick<BotGroup, 'id' | 'threads' | 'externalMembers'>
): BotGroupExternalMember[] {
  const joinedAfter = Math.max(
    0,
    ...[undefined, ...(previous.threads ?? []).map((thread) => thread.id)].map(
      (threadId) => groups.store.roomMessages(previous.id, threadId, 1)[0]?.sequence ?? 0
    )
  )
  return resolveGroupExternalRoster(
    groups.runtime,
    localCount,
    input.externalAgentIds,
    joinedAfter,
    previous.externalMembers
  )
}

export function groupHasAnyMember(group: Pick<BotGroup, 'members' | 'externalMembers'>): boolean {
  return group.members.length + (group.externalMembers?.length ?? 0) > 0
}

export function groupAttachmentClaimOwners(
  group: Pick<BotGroup, 'members' | 'folderWorkspaceId'>
): string[] {
  return group.members.length > 0
    ? group.members.map((member) => member.sessionId)
    : [`bot-group-home:${group.folderWorkspaceId}`]
}

export function hasExternalReplyTarget(
  externalMembers: readonly BotGroupExternalMember[] | undefined,
  botId: string
): boolean {
  return (externalMembers ?? []).some(
    (member) => externalMemberKey(member.externalAgentId) === botId
  )
}

export function hasReplyMember(
  localBots: readonly { id: string }[],
  externalMembers: readonly BotGroupExternalMember[] | undefined,
  botId: string
): boolean {
  return localBots.some((bot) => bot.id === botId) || hasExternalReplyTarget(externalMembers, botId)
}

export function resolveRetainedReplyMode(next: BotGroup): BotGroup['replyMode'] {
  const { replyMode } = next
  if (
    replyMode.kind === 'bot' &&
    !next.members.some((member) => member.botId === replyMode.botId) &&
    !hasExternalReplyTarget(next.externalMembers, replyMode.botId)
  ) {
    return { kind: 'mentions' }
  }
  return replyMode
}

export type ExternalPostSlot = {
  prepareFields: (
    group: BotGroup,
    audience: readonly string[],
    history: readonly BotGroupMessage[],
    completed: ReadonlyMap<string, string>,
    members?: readonly ExternalGroupMemberSummary[]
  ) => { externalAsks?: BotGroupExternalAsk[] }
  dispatch: (runtime: ExternalGatewayRuntimeOwner, message: BotGroupMessage) => void
}

export function createExternalPostSlot(): ExternalPostSlot {
  let pending: {
    group: BotGroup
    history: readonly BotGroupMessage[]
    completed: ReadonlyMap<string, string>
    members?: readonly ExternalGroupMemberSummary[]
  } | null = null
  return {
    prepareFields(group, audience, history, completed, members) {
      const asks = buildExternalAsks(group, audience)
      if (asks.length > 0) {
        pending = { group, history, completed, members }
        return { externalAsks: asks }
      }
      return {}
    },
    dispatch(runtime, message) {
      if (pending && message.externalAsks?.length) {
        getExternalGroupGatewayHooks(runtime)?.onGroupMessagePosted({
          group: pending.group,
          message,
          asks: message.externalAsks,
          history: pending.history,
          completed: pending.completed,
          members: pending.members
        })
      }
    }
  }
}
