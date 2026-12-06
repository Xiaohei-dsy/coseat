import { createHash } from 'node:crypto'
import { join } from 'node:path'
import {
  BOT_GROUP_ROSTER_INLINE_CAP,
  BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH,
  soulSpecialty,
  truncateRosterSummary
} from '../../shared/bot-roster'
import type {
  BotGroup,
  BotGroupMessage,
  BotGroupMessageImage,
  BotGroupMessageReplyTo,
  BotGroupRemoteAsk,
  BotGroupTurn
} from '../../shared/bots/bot-group'
import type { Bot } from '../../shared/bot-types'
import type {
  BotGroupMentionStages,
  BotGroupSmartRoute
} from '../../shared/external-agents/smart-router-types'
import { resolveMessageCoordinationHint } from './group-mention-coordination'
import type Database from '../sqlite/sync-database'
import type { BotRunFields } from '../bots/bot-chat-session'
import type { BotGroupStore } from '../bots/bot-group-store'
import { botGroupTurnBody } from '../bots/bot-group-turn-body'
import { botHomeFolder, localBotHomeFilesystem } from '../bots/bot-home'
import {
  advanceGroupReadWatermark,
  getGroupRosterDigest,
  setGroupRosterDigest
} from './group-read-watermarks-store'
import { getExternalGroupGatewayHooks, type ExternalPostSlot } from './external-group-hooks'
import {
  decodeDeliveryDigests,
  encodeDeliveryDigests,
  resolveTurnWorkspaceInjection
} from './group-workspace-context'
import { setGroupWorkspaceDigest } from './group-workspace-store'

export type GroupRosterMember = {
  key: string
  name: string
  kind: 'local' | 'external' | 'remote'
  platform?: string
  role: string | null
}

export type ExternalGroupMemberSummary = {
  name: string
  kind: 'local' | 'external' | 'remote'
  platform?: string
  role: string | null
}

export async function collectGroupRosterMembers(
  runtime: { bots: { list: () => readonly Bot[] } },
  group: Pick<BotGroup, 'members' | 'externalMembers' | 'remoteMembers'>
): Promise<GroupRosterMember[]> {
  const localBots = runtime.bots.list()
  const extHooks = getExternalGroupGatewayHooks(runtime)
  const localEntries = await Promise.all(
    group.members.map(async (member): Promise<GroupRosterMember | null> => {
      const bot = localBots.find((entry) => entry.id === member.botId)
      if (!bot) {
        return null
      }
      const soul = await localBotHomeFilesystem
        .readText(join(botHomeFolder(bot), 'SOUL.md'))
        .catch(() => null)
      return {
        key: `local:${bot.id}`,
        name: bot.name,
        kind: 'local',
        platform: bot.agent,
        role: soulSpecialty(soul, BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH)
      }
    })
  )

  const externalEntries: GroupRosterMember[] = (group.externalMembers ?? []).map((member) => ({
    key: `external:${member.externalAgentId}`,
    name: member.name,
    kind: 'external',
    platform: member.platform,
    role: truncateRosterSummary(
      extHooks?.getExternalAgentRole(member.externalAgentId),
      BOT_GROUP_ROSTER_SUMMARY_MAX_LENGTH
    )
  }))

  const remoteEntries: GroupRosterMember[] = (group.remoteMembers ?? []).map((member) => ({
    key: `remote:${member.environmentId}:${member.botId}`,
    name: member.name,
    kind: 'remote',
    platform: member.agent,
    role: null
  }))

  return [
    ...localEntries.filter((entry): entry is GroupRosterMember => entry !== null),
    ...externalEntries,
    ...remoteEntries
  ]
}

export function formatGroupRosterBlock(
  members: readonly GroupRosterMember[],
  inlineCap = BOT_GROUP_ROSTER_INLINE_CAP
): { text: string; digest: string } {
  const canonical = members.map((member) => ({
    key: member.key,
    name: member.name,
    kind: member.kind,
    platform: member.platform ?? null,
    role: member.role ?? null
  }))
  const digest = createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16)
  if (members.length === 0) {
    return { text: '', digest }
  }
  const shown = members.slice(0, inlineCap)
  const lines = shown.map((member) => {
    const tag = member.platform ? `${member.kind}:${member.platform}` : member.kind
    const summary = member.role ?? '(no description set)'
    return `- @${member.name} [${tag}]: ${summary}`
  })
  const omitted = members.length - shown.length
  if (omitted > 0) {
    lines.push(
      `(...and ${omitted} more ${omitted === 1 ? 'member' : 'members'}; run \`coseat bot list\` for full roster)`
    )
  }
  return { text: lines.join('\n'), digest }
}

export async function resolveTurnRosterInjection(
  runtime: { bots: { list: () => readonly Bot[] } },
  db: Database,
  group: Pick<BotGroup, 'members' | 'externalMembers' | 'remoteMembers'>,
  sessionId: string
): Promise<{ text: string; digest: string } | null> {
  const rosterMembers = await collectGroupRosterMembers(runtime, group)
  const roster = formatGroupRosterBlock(rosterMembers)
  if (!roster.text || getGroupRosterDigest(db, sessionId) === roster.digest) {
    return null
  }
  return roster
}

export async function buildDeliverableGroupTurnBody(
  runtime: { bots: { list: () => readonly Bot[] } },
  db: Database,
  group: Pick<BotGroup, 'id' | 'name' | 'folder' | 'members' | 'externalMembers' | 'remoteMembers'>,
  input: {
    message: BotGroupMessage
    original: BotGroupMessage
    turn: Pick<BotGroupTurn, 'sessionId' | 'botName'>
    context: string
    run?: BotRunFields
  },
  options?: { botsRoot?: string }
) {
  const [roster, workspace] = await Promise.all([
    resolveTurnRosterInjection(runtime, db, group, input.turn.sessionId),
    resolveTurnWorkspaceInjection(db, group, input.turn.sessionId, options?.botsRoot)
  ])
  const coordinationHint = resolveMessageCoordinationHint(
    input.message,
    input.original,
    input.turn.botName
  )
  const body = botGroupTurnBody({
    message: input.message,
    original: input.original,
    botName: input.turn.botName,
    roomName: group.name,
    context: input.context,
    ...(roster ? { groupMembersBlock: roster.text } : {}),
    ...(workspace ? { groupWorkspaceBlock: workspace.text } : {}),
    ...(coordinationHint ? { coordinationHint } : {}),
    run: input.run
  })
  return { body, rosterDigest: encodeDeliveryDigests(roster?.digest, workspace?.digest) }
}

export function recordGroupTurnDelivered(
  db: Database,
  message: Pick<BotGroupMessage, 'groupId' | 'threadId' | 'sequence'>,
  turn: Pick<BotGroupTurn, 'sessionId' | 'botId'>,
  deliveryDigest?: string
): void {
  const { rosterDigest, workspaceDigest } = decodeDeliveryDigests(deliveryDigest)
  if (rosterDigest) {
    setGroupRosterDigest(db, turn.sessionId, message.groupId, rosterDigest)
  }
  if (workspaceDigest) {
    setGroupWorkspaceDigest(db, turn.sessionId, message.groupId, workspaceDigest)
  }
  advanceGroupReadWatermark(
    db,
    message.groupId,
    message.threadId,
    `local:${turn.botId}`,
    message.sequence
  )
}

export async function appendOwnerGroupPost(
  runtime: { bots: { list: () => readonly Bot[] } },
  store: BotGroupStore,
  extPost: ExternalPostSlot,
  input: {
    group: BotGroup
    threadId?: string
    messageId: string
    text: string
    images: BotGroupMessageImage[]
    replyTo?: BotGroupMessageReplyTo
    turns: BotGroupTurn[]
    contexts: Map<string, string>
    audience: readonly string[]
    history: readonly BotGroupMessage[]
    completed: ReadonlyMap<string, string>
    remoteAsks?: BotGroupRemoteAsk[]
    smartRoute?: BotGroupSmartRoute
    mentionStages?: BotGroupMentionStages
  }
): Promise<BotGroupMessage> {
  const compactMembers = await collectCompactExternalMembers(runtime, input.group)
  const stored = store.append(
    {
      id: input.messageId,
      groupId: input.group.id,
      ...(input.threadId ? { threadId: input.threadId } : {}),
      author: { kind: 'owner' },
      text: input.text,
      ...(input.images.length > 0 ? { images: input.images } : {}),
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      createdAt: Date.now(),
      turns: input.turns,
      ...(input.remoteAsks ? { remoteAsks: input.remoteAsks } : {}),
      ...(input.smartRoute ? { smartRoute: input.smartRoute } : {}),
      ...(input.mentionStages ? { mentionStages: input.mentionStages } : {}),
      ...extPost.prepareFields(
        input.group,
        input.audience,
        input.history,
        input.completed,
        compactMembers
      )
    },
    input.contexts
  )
  advanceGroupReadWatermark(store.db, input.group.id, input.threadId, 'owner', stored.sequence)
  return stored
}

export async function collectCompactExternalMembers(
  runtime: { bots: { list: () => readonly Bot[] } },
  group: Pick<BotGroup, 'members' | 'externalMembers' | 'remoteMembers'>
): Promise<ExternalGroupMemberSummary[]> {
  return buildCompactExternalMembersPayload(await collectGroupRosterMembers(runtime, group))
}

export {
  resolvePreLockSmartAudience as preLockSmart,
  resolveSmartDeliveryAudience as resolveAudience
} from './group-smart-routing'

export function buildCompactExternalMembersPayload(
  members: readonly GroupRosterMember[],
  inlineCap = BOT_GROUP_ROSTER_INLINE_CAP
): ExternalGroupMemberSummary[] {
  return members.slice(0, inlineCap).map((member) => ({
    name: member.name,
    kind: member.kind,
    ...(member.platform ? { platform: member.platform } : {}),
    role: member.role
  }))
}
