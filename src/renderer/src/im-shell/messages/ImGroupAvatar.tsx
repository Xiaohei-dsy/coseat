import React, { useMemo } from 'react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroupExternalMember } from '../../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from '../external-bots/ExternalAgentAvatar'

type GroupAvatarEntry =
  | { key: string; kind: 'local'; bot: Bot }
  | { key: string; kind: 'external'; member: BotGroupExternalMember }

function hashSeed(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** Deterministically picks up to 4 avatars when a group has >4 members so the collage stays stable across renders. */
function pickUpToFourEntries(
  entries: readonly GroupAvatarEntry[],
  seed: string
): GroupAvatarEntry[] {
  if (entries.length <= 4) {
    return [...entries]
  }
  const ranked = entries.map((entry, index) => ({
    entry,
    score: hashSeed(`${seed}:${entry.key}:${index}`)
  }))
  ranked.sort((a, b) => a.score - b.score)
  return ranked.slice(0, 4).map((item) => item.entry)
}

function AvatarCell({ entry, size }: { entry: GroupAvatarEntry; size: number }): React.JSX.Element {
  const style = { width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.45)) }
  return entry.kind === 'local' ? (
    <BotAvatar bot={entry.bot} className="shrink-0 rounded-full" style={style} />
  ) : (
    <span className="block shrink-0" style={style}>
      <ExternalAgentAvatar
        platform={entry.member.platform}
        avatar={entry.member.avatar}
        iconSize={Math.max(9, Math.round(size * 0.62))}
        className="size-full"
      />
    </span>
  )
}

export function ImGroupAvatar({
  groupId,
  localMembers,
  externalMembers,
  slot = 40,
  className
}: {
  groupId: string
  localMembers: readonly Bot[]
  externalMembers?: readonly BotGroupExternalMember[]
  slot?: number
  className: string
}): React.JSX.Element {
  const picked = useMemo(() => {
    const entries: GroupAvatarEntry[] = [
      ...localMembers.map((bot) => ({ key: `local:${bot.id}`, kind: 'local' as const, bot })),
      ...(externalMembers ?? []).map((member) => ({
        key: `ext:${member.externalAgentId}`,
        kind: 'external' as const,
        member
      }))
    ]
    return pickUpToFourEntries(entries, groupId)
  }, [externalMembers, groupId, localMembers])

  if (picked.length === 1) {
    return (
      <span
        className={cn('flex shrink-0 items-center justify-center', className)}
        data-testid="im-group-avatar"
      >
        <AvatarCell entry={picked[0]!} size={slot} />
      </span>
    )
  }

  const cellSize = Math.max(12, Math.floor((slot - 10) / 2))

  if (picked.length === 2) {
    return (
      <span
        className={cn(
          'flex shrink-0 items-center justify-center gap-0.5 rounded-xl border border-border/60 bg-muted/75 p-1',
          className
        )}
        data-testid="im-group-avatar"
      >
        {picked.map((entry) => (
          <AvatarCell key={entry.key} entry={entry} size={cellSize} />
        ))}
      </span>
    )
  }

  if (picked.length === 3) {
    return (
      <span
        className={cn(
          'flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-border/60 bg-muted/75 p-1',
          className
        )}
        data-testid="im-group-avatar"
      >
        <div className="flex items-center justify-center">
          <AvatarCell entry={picked[0]!} size={cellSize} />
        </div>
        <div className="flex items-center justify-center gap-0.5">
          <AvatarCell entry={picked[1]!} size={cellSize} />
          <AvatarCell entry={picked[2]!} size={cellSize} />
        </div>
      </span>
    )
  }

  return (
    <span
      className={cn(
        'grid shrink-0 grid-cols-2 place-items-center gap-0.5 rounded-xl border border-border/60 bg-muted/75 p-1',
        className
      )}
      data-testid="im-group-avatar"
    >
      {picked.map((entry) => (
        <AvatarCell key={entry.key} entry={entry} size={cellSize} />
      ))}
    </span>
  )
}
