import React, { useCallback, useState } from 'react'
import { SmilePlus } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'

export const IM_QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '🔥', '✅'] as const

const LOCAL_REACTIONS_STORAGE_KEY = 'orca.im.direct-reactions.v1'

function readLocalReactionsStore(): Record<string, string[]> {
  try {
    const raw = window.localStorage.getItem(LOCAL_REACTIONS_STORAGE_KEY)
    if (!raw) {
      return {}
    }
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') {
      return {}
    }
    const map: Record<string, string[]> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (Array.isArray(value)) {
        map[key] = value.filter((item): item is string => typeof item === 'string')
      }
    }
    return map
  } catch {
    return {}
  }
}

export function useLocalDirectMessageReactions(messageKey: string): {
  reactions: BotGroupReactionSummary[]
  toggle: (emoji: string) => void
} {
  const [emojis, setEmojis] = useState<string[]>(() => readLocalReactionsStore()[messageKey] ?? [])
  const toggle = useCallback(
    (emoji: string) => {
      const current = readLocalReactionsStore()[messageKey] ?? []
      const next = current.includes(emoji)
        ? current.filter((item) => item !== emoji)
        : [...current, emoji]
      try {
        const all = readLocalReactionsStore()
        if (next.length === 0) {
          delete all[messageKey]
        } else {
          all[messageKey] = next
        }
        window.localStorage.setItem(LOCAL_REACTIONS_STORAGE_KEY, JSON.stringify(all))
      } catch {
        // Ignore storage quota failures.
      }
      setEmojis(next)
    },
    [messageKey]
  )
  return {
    reactions: emojis.map((emoji) => ({ emoji, count: 1, reactedByMe: true })),
    toggle
  }
}

export function ImReactionPickerButton({
  onSelect
}: {
  onSelect: (emoji: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('imShell.reactions.add', 'Add reaction')}
          title={t('imShell.reactions.add', 'Add reaction')}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <SmilePlus className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" sideOffset={6} className="w-fit">
        <div className="flex items-center gap-1">
          {IM_QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSelect(emoji)
                setOpen(false)
              }}
              className="flex size-7 items-center justify-center rounded-md text-base transition-transform duration-100 hover:scale-115 hover:bg-accent active:scale-95 motion-reduce:transition-none motion-reduce:transform-none"
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function ImReactionChips({
  reactions,
  onToggle,
  align = 'start'
}: {
  reactions?: readonly BotGroupReactionSummary[]
  onToggle?: (emoji: string) => void
  align?: 'start' | 'end'
}): React.JSX.Element | null {
  if (!reactions || reactions.length === 0) {
    return null
  }
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-1 pt-0.5',
        align === 'end' ? 'justify-end' : 'justify-start'
      )}
    >
      {reactions.map((item) => (
        <button
          key={item.emoji}
          type="button"
          onClick={() => onToggle?.(item.emoji)}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-[transform,color,background-color,border-color] duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
            item.reactedByMe
              ? 'border-primary/40 bg-primary/12 text-foreground'
              : 'border-border/70 bg-muted/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground'
          )}
        >
          <span>{item.emoji}</span>
          <span className="tabular-nums text-2xs">{item.count}</span>
        </button>
      ))}
    </div>
  )
}
