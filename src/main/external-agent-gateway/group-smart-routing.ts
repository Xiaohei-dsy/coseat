import type { BotGroup, BotGroupMessage, BotGroupMessageReplyTo } from '../../shared/bots/bot-group'
import { botGroupAudience, remoteMemberKey } from '../../shared/bots/bot-group-mentions'
import type { Bot } from '../../shared/bot-types'
import { externalMemberKey } from '../../shared/external-agents/external-agent-types'
import type {
  BotGroupMentionStages,
  BotGroupSmartRoute
} from '../../shared/external-agents/smart-router-types'
import { stripSentImagePromptMarkers } from '../../shared/native-chat/transcript/images/native-chat-sent-image-prompt-markers'
import { completedGroupReplies } from '../bots/bot-group-completed-replies'
import { collectRemoteAnswers } from '../bots/bot-group-remote-answers'
import type { BotGroupRuntime } from '../bots/bot-group-runtime'
import {
  planSmartGroupMentionStages,
  resolveSmartGroupAudience,
  type SmartAudienceResolution,
  type SmartMentionStagesResolution
} from './external-group-hooks'
import { buildExternalRecentContext } from './external-group-read-receipts'
import { collectGroupRosterMembers, type GroupRosterMember } from './group-roster-context'
import { loadSmartRouterConfig } from './smart-router-config'
import {
  planMentionStagesWithJev,
  routeGroupMessageWithJev,
  type SmartRouteCandidate
} from './smart-router-jev'

export type PreLockSmartResolution =
  | { kind: 'smart-route'; resolution: SmartAudienceResolution }
  | { kind: 'mention-stages'; mentionStages: BotGroupMentionStages }

function toSmartCandidates(
  members: readonly GroupRosterMember[],
  pausedLocalBotIds: ReadonlySet<string>,
  restrictAudienceIds?: ReadonlySet<string>
): SmartRouteCandidate[] {
  return members.flatMap((member): SmartRouteCandidate[] => {
    const audienceId =
      member.kind === 'local' && member.key.startsWith('local:')
        ? member.key.slice('local:'.length)
        : member.key
    if (member.kind === 'local' && pausedLocalBotIds.has(audienceId)) {
      return []
    }
    if (restrictAudienceIds && !restrictAudienceIds.has(audienceId)) {
      return []
    }
    return [
      {
        audienceId,
        memberKey: member.key,
        name: member.name,
        kind: member.kind,
        platform: member.platform,
        role: member.role
      }
    ]
  })
}

export async function resolveBridgeSmartAudience(input: {
  group: BotGroup
  text: string
  replyTo?: { authorName: string; excerpt: string }
  history: readonly BotGroupMessage[]
  completed: ReadonlyMap<string, string>
  members: readonly GroupRosterMember[]
  pausedLocalBotIds: ReadonlySet<string>
}): Promise<SmartAudienceResolution> {
  const candidates = toSmartCandidates(input.members, input.pausedLocalBotIds)
  const recentContext = buildExternalRecentContext(input.history, input.completed, {
    maxItems: 12,
    maxTotalChars: 6_000,
    maxEntryChars: 600
  })
  return routeGroupMessageWithJev({
    groupName: input.group.name,
    latestMessageText: input.text,
    replyTo: input.replyTo,
    recentContext,
    candidates,
    config: await loadSmartRouterConfig()
  })
}

export async function resolveBridgeMentionStages(input: {
  group: BotGroup
  text: string
  replyTo?: { authorName: string; excerpt: string }
  history: readonly BotGroupMessage[]
  completed: ReadonlyMap<string, string>
  members: readonly GroupRosterMember[]
  mentionedAudienceIds: readonly string[]
  pausedLocalBotIds: ReadonlySet<string>
}): Promise<SmartMentionStagesResolution> {
  const candidates = toSmartCandidates(
    input.members,
    input.pausedLocalBotIds,
    new Set(input.mentionedAudienceIds)
  )
  if (candidates.length < 2) {
    return { mentionStages: null }
  }
  const recentContext = buildExternalRecentContext(input.history, input.completed, {
    maxItems: 12,
    maxTotalChars: 6_000,
    maxEntryChars: 600
  })
  const outcome = await planMentionStagesWithJev({
    groupName: input.group.name,
    latestMessageText: input.text,
    replyTo: input.replyTo,
    recentContext,
    candidates,
    config: await loadSmartRouterConfig()
  })
  if (outcome.kind !== 'staged' || outcome.stages.length < 2) {
    return { mentionStages: null }
  }
  return {
    mentionStages: {
      status: 'running',
      currentStageIndex: 0,
      stages: outcome.stages,
      model: outcome.model,
      latencyMs: outcome.latencyMs
    }
  }
}

/** Runs Jev smart routing (0 mentions) or semantic staging (>=2 explicit mentions) outside the write lock. */
export async function resolvePreLockSmartAudience(
  groups: BotGroupRuntime,
  input: {
    groupId: string
    threadId?: string
    revision: number
    messageId: string
    text: string
    images?: readonly string[]
    replyTo?: BotGroupMessageReplyTo
  }
): Promise<PreLockSmartResolution | null> {
  if (groups.store.message(input.messageId)) {
    return null
  }
  let group: BotGroup
  try {
    group = groups.store.room(input.groupId, input.threadId)
  } catch {
    return null
  }
  if (group.replyMode.kind !== 'smart' || group.revision !== input.revision) {
    return null
  }
  const allBots = groups.runtime.bots.list()
  const localBots = group.members
    .map((member) => allBots.find((bot) => bot.id === member.botId))
    .filter((bot): bot is Bot => bot !== undefined)
  const cleanText = stripSentImagePromptMarkers(input.text, input.images?.length ?? 0)
  let explicitAudience: string[]
  try {
    explicitAudience = botGroupAudience(cleanText, group, localBots)
  } catch {
    return null
  }
  const hasEveryone = /@everyone(?:\b|$)/i.test(cleanText)
  if (hasEveryone || explicitAudience.length === 1) {
    return null
  }
  const page = groups.store.roomMessages(group.id, input.threadId, 20)
  const completed = await completedGroupReplies(groups, page)
  const history = collectRemoteAnswers(groups, page)
  const members = await collectGroupRosterMembers(groups.runtime, group)
  const pausedLocalBotIds = new Set(localBots.filter((bot) => bot.paused).map((bot) => bot.id))

  if (explicitAudience.length >= 2) {
    const staged = await planSmartGroupMentionStages(groups.runtime, {
      group,
      text: cleanText,
      replyTo: input.replyTo,
      history,
      completed,
      members,
      mentionedAudienceIds: explicitAudience,
      pausedLocalBotIds
    })
    return staged.mentionStages
      ? { kind: 'mention-stages', mentionStages: staged.mentionStages }
      : null
  }

  const resolution = await resolveSmartGroupAudience(groups.runtime, {
    group,
    text: cleanText,
    replyTo: input.replyTo,
    history,
    completed,
    members,
    pausedLocalBotIds
  })
  return { kind: 'smart-route', resolution }
}

export function resolveSmartDeliveryAudience(
  input: { messageId?: string; text: string; images?: readonly string[] },
  group: Pick<BotGroup, 'replyMode' | 'members' | 'remoteMembers' | 'externalMembers'>,
  bots: readonly Bot[],
  preLock: PreLockSmartResolution | null
): { audience: string[]; smartRoute?: BotGroupSmartRoute; mentionStages?: BotGroupMentionStages } {
  const explicitAudience = botGroupAudience(
    stripSentImagePromptMarkers(input.text, input.images?.length ?? 0),
    group,
    bots
  )
  const activeLocal = bots.filter(
    (bot) => !bot.paused && group.members.some((member) => member.botId === bot.id)
  )
  const activeAudience = new Set<string>([
    ...activeLocal.map((bot) => bot.id),
    ...(group.remoteMembers ?? []).map(remoteMemberKey),
    ...(group.externalMembers ?? []).map((member) => externalMemberKey(member.externalAgentId))
  ])

  if (
    preLock?.kind === 'mention-stages' &&
    group.replyMode.kind === 'smart' &&
    explicitAudience.length >= 2
  ) {
    const allowed = new Set(explicitAudience.filter((id) => activeAudience.has(id)))
    const filteredStages = preLock.mentionStages.stages
      .map((stage, index) => {
        const keptIndices = stage.memberKeys
          .map((key, idx) => (allowed.has(key) ? idx : -1))
          .filter((idx) => idx >= 0)
        return {
          ...stage,
          memberKeys: keptIndices.map((idx) => stage.memberKeys[idx]),
          memberNames: keptIndices.map((idx) => stage.memberNames[idx]),
          status: index === 0 ? ('active' as const) : ('pending' as const),
          ...(index === 0 && input.messageId ? { dispatchedMessageId: input.messageId } : {})
        }
      })
      .filter((stage) => stage.memberKeys.length > 0)
    if (filteredStages.length >= 2) {
      const normalizedStages = filteredStages.map((stage, index) => ({
        ...stage,
        status: index === 0 ? ('active' as const) : ('pending' as const),
        ...(index === 0 && input.messageId ? { dispatchedMessageId: input.messageId } : {})
      }))
      return {
        audience: normalizedStages[0].memberKeys,
        mentionStages: {
          ...preLock.mentionStages,
          status: 'running',
          currentStageIndex: 0,
          stages: normalizedStages
        }
      }
    }
    return { audience: explicitAudience }
  }

  if (
    explicitAudience.length > 0 ||
    group.replyMode.kind !== 'smart' ||
    preLock?.kind !== 'smart-route'
  ) {
    return { audience: explicitAudience }
  }
  const activeMemberKeys = new Set<string>([
    ...activeLocal.map((bot) => `local:${bot.id}`),
    ...(group.remoteMembers ?? []).map(remoteMemberKey),
    ...(group.externalMembers ?? []).map((member) => externalMemberKey(member.externalAgentId))
  ])
  const filteredIds = preLock.resolution.audienceIds.filter((id) => activeAudience.has(id))
  const filteredSelected = preLock.resolution.smartRoute.selected?.filter((entry) =>
    activeMemberKeys.has(entry.memberKey)
  )
  const smartRoute: BotGroupSmartRoute =
    preLock.resolution.smartRoute.status === 'routed' && filteredIds.length === 0
      ? { ...preLock.resolution.smartRoute, status: 'no_reply', selected: [] }
      : {
          ...preLock.resolution.smartRoute,
          ...(filteredSelected ? { selected: filteredSelected } : {})
        }
  return { audience: filteredIds, smartRoute }
}
