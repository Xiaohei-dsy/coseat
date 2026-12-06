import React from 'react'
import { NativeChatBotCreatedRow } from '@/components/native-chat/NativeChatBotCreatedRow'
import { useTranslate } from '@/i18n/use-translate'
import { formatExternalPlatformName } from '../../../../shared/external-agents/external-agent-presets'
import type {
  BotGroupExternalMember,
  ExternalAgentRecord
} from '../../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from './ExternalAgentAvatar'
import { formatExternalCompactStatus } from './external-agent-presence'
import { useExternalBots } from './use-external-bots'

export function externalStatusLabel(
  t: ReturnType<typeof useTranslate>,
  agent: ExternalAgentRecord | null | undefined,
  fallbackCadence?: number | null
): string {
  return formatExternalCompactStatus(t, agent, fallbackCadence)
}

/** Header of a 1:1 external chat, styled like a local assistant's direct chat. */
export function ExternalDirectStageHeader({
  member,
  externalAgents
}: {
  member: BotGroupExternalMember
  externalAgents: readonly ExternalAgentRecord[]
}): React.JSX.Element {
  const t = useTranslate()
  const live = externalAgents.find((agent) => agent.id === member.externalAgentId) ?? null
  const platform = live?.platform ?? member.platform
  return (
    <>
      <ExternalAgentAvatar
        platform={platform}
        avatar={live?.avatar ?? member.avatar}
        iconSize={16}
        className="size-8"
      />
      <div className="min-w-0">
        <h1 className="truncate text-sm font-semibold leading-tight tracking-[-0.015em] text-foreground">
          {live?.name ?? member.name}
        </h1>
        <p className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
          {formatExternalPlatformName(platform)} ·{' '}
          {externalStatusLabel(t, live, member.checkinEveryMinutes)}
        </p>
      </div>
    </>
  )
}

export function ExternalDirectEmptyState({
  member
}: {
  member: BotGroupExternalMember
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <ExternalAgentAvatar
        platform={member.platform}
        avatar={member.avatar}
        iconSize={24}
        className="mx-auto mb-3 size-12"
      />
      <h2 className="text-sm font-medium text-chat-foreground">{member.name}</h2>
      <p className="mt-2 text-sm text-chat-foreground-faint">
        {t(
          'imShell.external.directEmptyHint',
          'Send a message directly to {{name}} — no @mention needed.',
          { name: member.name }
        )}
      </p>
    </>
  )
}

export function GroupEmptyState({ name }: { name?: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <h2 className="text-sm font-medium text-chat-foreground">{name}</h2>
      <p className="mt-2 text-sm text-chat-foreground-faint">
        {t(
          'bots.groups.startAConversationWithThisGroupMentionBots',
          'Start a conversation with this group. Mention bots with @Name or @everyone.'
        )}
      </p>
    </>
  )
}

export function ExternalDirectCreatedDivider({
  member
}: {
  member: BotGroupExternalMember
}): React.JSX.Element {
  const { agents } = useExternalBots()
  const live = agents.find((agent) => agent.id === member.externalAgentId)
  return (
    <NativeChatBotCreatedRow
      messageId={`external-created:${member.externalAgentId}`}
      timestamp={live?.createdAt ?? null}
    />
  )
}
