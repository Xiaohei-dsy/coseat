import React from 'react'
import { BotAvatar, CarriedBotAvatar } from '@/components/bots/BotAvatar'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import { ExternalAgentAvatar } from '../external-bots/ExternalAgentAvatar'

export function CloudAssistantAvatar({
  sourceKind,
  localSourceId,
  displayName,
  avatarUrl,
  agentType,
  bots,
  className,
  iconSize = 12
}: {
  sourceKind: 'local' | 'external'
  localSourceId?: string | null
  displayName: string
  avatarUrl?: string | null
  agentType?: string | null
  bots?: readonly Bot[]
  className?: string
  iconSize?: number
}): React.JSX.Element {
  if (sourceKind === 'external') {
    return (
      <ExternalAgentAvatar
        platform={agentType ?? ''}
        avatar={avatarUrl ?? null}
        iconSize={iconSize}
        className={cn('size-5 shrink-0', className)}
      />
    )
  }

  const matchedBot =
    localSourceId && bots ? bots.find((entry) => entry.id === localSourceId) : undefined
  if (matchedBot) {
    return (
      <BotAvatar
        bot={matchedBot}
        className={cn('size-5 shrink-0 rounded-full text-[10px]', className)}
      />
    )
  }

  return (
    <CarriedBotAvatar
      name={displayName}
      avatar={avatarUrl ?? null}
      className={cn('size-5 shrink-0 rounded-full text-[10px]', className)}
    />
  )
}
