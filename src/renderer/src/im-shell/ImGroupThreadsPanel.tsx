import React, { useMemo } from 'react'
import { Loader2, MessageSquarePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatShortTimeAgo } from '../../../shared/time-format/short-time-ago'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { GroupThreadStatusIcon, useGroupThreadRoomStatus } from './messages/ImGroupThreadControls'
import {
  formatGroupThreadTitle,
  listGroupThreadRooms,
  resolveEffectiveGroupThreadId,
  useGroupThreadActions,
  type ImGroupThreadRoom
} from './messages/group-thread-resolution'
import { useImShellStore } from './store/use-im-shell-store'

function GroupThreadPanelRow({
  room,
  isSelected,
  unreadCount,
  onSelect
}: {
  room: ImGroupThreadRoom
  isSelected: boolean
  unreadCount: number
  onSelect: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const status = useGroupThreadRoomStatus(room.members)
  const timeLabel = room.createdAt ? formatShortTimeAgo(room.createdAt) : ''
  const subtitle = room.isMain
    ? t('imShell.groupThreads.mainRoomSubtitle', 'Default main room')
    : t('imShell.groupThreads.childThreadSubtitle', 'Thread')

  return (
    <button
      type="button"
      data-group-thread-id={room.roomId}
      data-active={isSelected ? 'true' : undefined}
      onClick={onSelect}
      className={cn(
        'group flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-[transform,background-color,border-color] duration-100 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none',
        isSelected
          ? 'border-primary/45 bg-accent/65 shadow-2xs'
          : 'border-border/70 bg-card/70 hover:border-border hover:bg-accent/35'
      )}
    >
      <span className="mt-0.5 shrink-0">
        <GroupThreadStatusIcon isMain={room.isMain} status={status} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-foreground">
            {formatGroupThreadTitle(room, t)}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {unreadCount > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
            {timeLabel ? (
              <span className="text-2xs tabular-nums text-muted-foreground">{timeLabel}</span>
            ) : null}
          </div>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
          <span className="shrink-0">{subtitle}</span>
          {status === 'working' ? (
            <span className="truncate text-primary">
              · {t('imShell.groupThreads.stateWorking', 'Working')}
            </span>
          ) : status === 'permission' ? (
            <span className="truncate text-agent-question">
              · {t('imShell.groupThreads.stateNeedsYou', 'Needs you')}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  )
}

export function ImGroupThreadsPanel({ group }: { group: BotGroup }): React.JSX.Element {
  const t = useTranslate()
  const selectedThreadId = useImShellStore((state) => state.activeGroupThreadById[group.id])
  const setActiveGroupThread = useImShellStore((state) => state.setActiveGroupThread)
  const { creating, createThread } = useGroupThreadActions(group)

  const rooms = useMemo(() => listGroupThreadRooms(group), [group])
  const effectiveThreadId = resolveEffectiveGroupThreadId(group, selectedThreadId)

  return (
    <div
      data-slot="im-group-threads-panel"
      className="scrollbar-sleek overscroll-contain flex flex-1 flex-col gap-3.5 overflow-y-auto p-3"
    >
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={creating}
        data-slot="im-group-threads-panel-new"
        onClick={() => void createThread()}
        className="h-8 w-full justify-center"
      >
        {creating ? (
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
        ) : (
          <MessageSquarePlus className="size-3.5" />
        )}
        <span className="truncate">{t('imShell.groupThreads.newThread', 'New thread')}</span>
      </Button>

      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.groupThreads.panelHeading', 'Threads ({{count}})', {
              count: rooms.length
            })}
          </span>
        </div>

        <div className="space-y-1.5">
          {rooms.map((room) => (
            <GroupThreadPanelRow
              key={room.roomId}
              room={room}
              isSelected={room.threadId === effectiveThreadId}
              unreadCount={group.unreadByThread?.[room.threadId ?? ''] ?? 0}
              onSelect={() => setActiveGroupThread(group.id, room.threadId)}
            />
          ))}
        </div>

        {rooms.length === 1 ? (
          <p className="px-1 pt-1 text-2xs leading-relaxed text-muted-foreground">
            {t(
              'imShell.groupThreads.emptyHint',
              'Start a new thread for a fresh context while sharing members, reply mode, and workspace.'
            )}
          </p>
        ) : null}
      </section>
    </div>
  )
}
