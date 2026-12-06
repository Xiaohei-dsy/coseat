import React, { useEffect, useMemo, useRef } from 'react'
import { Check, ChevronDown, MessageSquare, MessagesSquare } from 'lucide-react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { handleHorizontalTabListKeyDown } from './tablist-keyboard-navigation'

export type GroupTopicTabStatus = 'idle' | 'working' | 'attention'

export type GroupTopicTabItem = {
  id: string | null
  title: string
  isMain: boolean
  unreadCount: number
  hasMention?: boolean
  status?: GroupTopicTabStatus
  subtitle?: string
}

const MAIN_KEY = '__main__'

function toTabKey(id: string | null): string {
  return id ?? MAIN_KEY
}

function formatBadgeCount(count: number, hasMention?: boolean): string {
  const num = count > 99 ? '99+' : String(count)
  return hasMention ? `@${num}` : num
}

function TopicStatusGlyph({
  isMain,
  status,
  className
}: {
  isMain: boolean
  status?: GroupTopicTabStatus
  className?: string
}): React.JSX.Element {
  if (status === 'working') {
    return (
      <span
        aria-hidden="true"
        className={cn('flex size-3.5 shrink-0 items-center justify-center', className)}
      >
        <AgentWorkingSpinner className="size-3" />
      </span>
    )
  }
  if (status === 'attention') {
    return (
      <span
        aria-hidden="true"
        className={cn('flex size-3.5 shrink-0 items-center justify-center', className)}
      >
        <span className="block size-2 rounded-full bg-agent-question" />
      </span>
    )
  }
  const Icon = isMain ? MessagesSquare : MessageSquare
  return (
    <Icon aria-hidden="true" className={cn('size-3 shrink-0 text-muted-foreground', className)} />
  )
}

function TopicUnreadPill({
  unreadCount,
  hasMention
}: {
  unreadCount: number
  hasMention?: boolean
}): React.JSX.Element | null {
  if (unreadCount > 0) {
    return (
      <span
        data-slot="group-topic-unread-badge"
        className={cn(
          'inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums',
          hasMention
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-primary text-primary-foreground'
        )}
      >
        {formatBadgeCount(unreadCount, hasMention)}
      </span>
    )
  }
  if (hasMention) {
    return (
      <span
        aria-hidden="true"
        data-slot="group-topic-attention-dot"
        className="block size-2 shrink-0 rounded-full bg-destructive"
      />
    )
  }
  return null
}

export function GroupTopicStrip({
  items,
  activeId,
  onSelect,
  newTopicAction,
  ariaLabel,
  headingLabel,
  dataSlot = 'group-topic-strip'
}: {
  items: readonly GroupTopicTabItem[]
  activeId: string | null
  onSelect: (id: string | null) => void
  newTopicAction?: React.ReactNode
  ariaLabel?: string
  headingLabel?: string
  dataSlot?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map())

  const activeKey = toTabKey(activeId)
  const orderedKeys = useMemo(() => items.map((item) => toTabKey(item.id)), [items])
  const itemByKey = useMemo(() => new Map(items.map((item) => [toTabKey(item.id), item])), [items])

  useEffect(() => {
    const activeButton = tabRefs.current.get(activeKey)
    activeButton?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [activeKey, items.length])

  if (items.length <= 1) {
    return null
  }

  return (
    <div
      data-slot={dataSlot}
      className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-(--im-hairline) bg-(--im-stage-surface) px-4 select-none"
    >
      <div
        role="tablist"
        aria-label={ariaLabel ?? t('imShell.groupThreads.switchAria', 'Switch group thread')}
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const key = toTabKey(item.id)
          const active = key === activeKey
          return (
            <button
              key={key}
              ref={(node) => {
                if (node) {
                  tabRefs.current.set(key, node)
                } else {
                  tabRefs.current.delete(key)
                }
              }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              data-topic-id={item.id ?? 'main'}
              data-active={active ? 'true' : undefined}
              onClick={() => onSelect(item.id)}
              onKeyDown={(event) =>
                handleHorizontalTabListKeyDown(event, orderedKeys, activeKey, (nextKey) => {
                  const target = itemByKey.get(nextKey)
                  if (target) {
                    onSelect(target.id)
                  }
                })
              }
              className={cn(
                'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-[transform,background-color,border-color,color] duration-100 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                active
                  ? 'border-primary/45 bg-accent/80 font-semibold text-foreground shadow-2xs'
                  : 'border-border/75 bg-card/75 font-medium text-muted-foreground hover:border-border hover:bg-accent/45 hover:text-foreground'
              )}
            >
              <TopicStatusGlyph isMain={item.isMain} status={item.status} />
              <span className="max-w-[144px] truncate">{item.title}</span>
              <TopicUnreadPill unreadCount={item.unreadCount} hasMention={item.hasMention} />
            </button>
          )
        })}
      </div>

      <div className="flex shrink-0 items-center gap-1 border-l border-(--im-hairline) pl-2">
        {newTopicAction}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-slot={`${dataSlot}-overflow`}
              aria-label={t('imShell.groupThreads.allTopicsAria', 'All topics')}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-border/80 bg-card/85 text-muted-foreground shadow-2xs transition-[transform,background-color,border-color,color] duration-100 ease-out hover:border-border hover:bg-accent/60 hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
            >
              <ChevronDown className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-64">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>{headingLabel ?? t('imShell.groupThreads.heading', 'Threads')}</span>
              <span className="tabular-nums">{items.length}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div
              data-im-portal="true"
              className="scrollbar-sleek overscroll-contain max-h-72 overflow-y-auto"
            >
              {items.map((item) => {
                const key = toTabKey(item.id)
                const active = key === activeKey
                return (
                  <DropdownMenuItem key={key} onSelect={() => onSelect(item.id)}>
                    <TopicStatusGlyph
                      isMain={item.isMain}
                      status={item.status}
                      className="size-3.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-foreground">
                        {item.title}
                      </div>
                      {item.subtitle ? (
                        <div className="truncate text-2xs text-muted-foreground">
                          {item.subtitle}
                        </div>
                      ) : null}
                    </div>
                    <TopicUnreadPill unreadCount={item.unreadCount} hasMention={item.hasMention} />
                    {active ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
                  </DropdownMenuItem>
                )
              })}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
