import React, { useMemo } from 'react'
import { Check } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

export type ImReadParticipant = {
  key: string
  name: string
  role: 'owner' | 'native' | 'external' | 'remote'
  badge?: string
  statusText?: string
  avatarNode: React.ReactNode
  /** Messages at or before this sequence predate this member joining the room. */
  joinedAfter?: number
}

export function computeMessageReadStatus({
  sequence,
  senderKey,
  participants,
  watermarks
}: {
  sequence: number
  senderKey: string
  participants: readonly ImReadParticipant[]
  watermarks: Readonly<Record<string, number>>
}): { read: ImReadParticipant[]; unread: ImReadParticipant[] } {
  const read: ImReadParticipant[] = []
  const unread: ImReadParticipant[] = []
  for (const participant of participants) {
    if (participant.key === senderKey) {
      continue
    }
    if ((participant.joinedAfter ?? 0) >= sequence) {
      continue
    }
    const lastRead = watermarks[participant.key] ?? 0
    if (lastRead >= sequence) {
      read.push(participant)
    } else {
      unread.push(participant)
    }
  }
  return { read, unread }
}

export function ImReadReceiptBadge({
  sequence,
  senderKey,
  participants,
  watermarks,
  className
}: {
  sequence: number
  senderKey: string
  participants: readonly ImReadParticipant[]
  watermarks: Readonly<Record<string, number>>
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const { read, unread } = useMemo(
    () => computeMessageReadStatus({ sequence, senderKey, participants, watermarks }),
    [participants, senderKey, sequence, watermarks]
  )

  if (read.length === 0 && unread.length === 0) {
    return null
  }

  const total = read.length + unread.length
  const allRead = unread.length === 0 && read.length > 0
  const ratio = total > 0 ? read.length / total : 0
  const piePath =
    ratio > 0 && ratio < 1
      ? (() => {
          const angle = ratio * Math.PI * 2
          const endX = 8 + 4.5 * Math.sin(angle)
          const endY = 8 - 4.5 * Math.cos(angle)
          const largeArc = ratio > 0.5 ? 1 : 0
          return `M 8 8 L 8 3.5 A 4.5 4.5 0 ${largeArc} 1 ${endX.toFixed(2)} ${endY.toFixed(2)} Z`
        })()
      : null
  const summaryLabel = t('imShell.readReceipt.summary', '{{read}} read · {{unread}} unread', {
    read: read.length,
    unread: unread.length
  })

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={summaryLabel}
              className={cn(
                'flex size-4 shrink-0 items-center justify-center rounded-full transition-[transform,color,opacity] duration-150 ease-out active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                allRead
                  ? 'text-status-success/75 hover:text-status-success'
                  : 'text-muted-foreground/75 hover:text-foreground',
                className
              )}
            >
              {allRead ? (
                <span className="flex size-4 items-center justify-center rounded-full border-[1.4px] border-current">
                  <Check className="size-2.5 stroke-[2.5]" />
                </span>
              ) : (
                <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                  <circle
                    cx="8"
                    cy="8"
                    r="6.75"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  {piePath ? <path d={piePath} fill="currentColor" /> : null}
                </svg>
              )}
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {summaryLabel}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        side="top"
        sideOffset={6}
        data-im-portal="true"
        className="w-[320px]"
      >
        <div className="grid grid-cols-2 divide-x divide-border/70">
          <div className="scrollbar-sleek overscroll-contain max-h-64 overflow-y-auto px-3 py-1">
            <div className="mb-2 flex items-baseline gap-1.5">
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {read.length}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                {t('imShell.readReceipt.readTitle', 'Read')}
              </span>
            </div>
            {read.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('imShell.readReceipt.noneRead', 'No one yet')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {read.map((member) => (
                  <li key={member.key} className="flex items-center gap-2 rounded-lg py-0.5">
                    <span className="shrink-0">{member.avatarNode}</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                      {member.name}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="scrollbar-sleek overscroll-contain max-h-64 overflow-y-auto px-3 py-1">
            <div className="mb-2 flex items-baseline gap-1.5">
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {unread.length}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                {t('imShell.readReceipt.unreadTitle', 'Unread')}
              </span>
            </div>
            {unread.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('imShell.readReceipt.allRead', 'Everyone read')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {unread.map((member) => (
                  <li key={member.key} className="flex items-center gap-2 rounded-lg py-0.5">
                    <span className="shrink-0">{member.avatarNode}</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                      {member.name}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
