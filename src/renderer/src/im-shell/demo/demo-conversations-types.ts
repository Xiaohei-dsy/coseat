import type { BotGroupExternalMember } from '../../../../shared/external-agents/external-agent-types'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'
import type { BotGroupMentionStages } from '../../../../shared/external-agents/smart-router-types'

export const DEMO_CONVERSATION_IDS = [
  'ecommerce-team',
  'stock-research',
  'engineering-squad'
] as const

export type DemoConversationId = (typeof DEMO_CONVERSATION_IDS)[number]

export function isDemoConversationId(value: unknown): value is DemoConversationId {
  return typeof value === 'string' && DEMO_CONVERSATION_IDS.some((id) => id === value)
}

export type DemoMemberOrigin = 'local' | 'external'

export type DemoMember = {
  id: string
  name: string
  platform: string
  origin: DemoMemberOrigin
  roleTitle: string
  responsibilities: string
}

export type DemoChartKind = 'ecommerce-trends' | 'stock-6m-performance' | 'engineering-latency'

export type DemoMessageMedia =
  | {
      kind: 'image'
      src: string
      alt: string
      caption?: string
      aspect?: 'square' | 'landscape'
    }
  | {
      kind: 'chart'
      chartKind: DemoChartKind
      caption?: string
    }

export type DemoSharedFileRef = {
  path: string
  label: string
  sizeLabel: string
  updatedBy: string
  summary: string
}

export type DemoMessage = {
  id: string
  sender: { kind: 'owner' } | { kind: 'assistant'; memberId: string }
  timeLabel: string
  text: string
  smartRoutedNames?: readonly string[]
  mentionStages?: BotGroupMentionStages
  media?: readonly DemoMessageMedia[]
  fileRefs?: readonly string[]
  reactions?: readonly BotGroupReactionSummary[]
}

export type DemoConversationSpec = {
  id: DemoConversationId
  title: string
  subtitle: string
  preview: string
  latestTimeLabel: string
  summary: string
  members: readonly DemoMember[]
  messages: readonly DemoMessage[]
  sharedFiles: readonly DemoSharedFileRef[]
}

export function demoMembersToGroupExternalMembers(
  members: readonly DemoMember[]
): BotGroupExternalMember[] {
  return members.map((member) => ({
    externalAgentId: `demo:${member.id}`,
    name: member.name,
    platform: member.platform,
    avatar: null,
    joinedAfter: 0
  }))
}
