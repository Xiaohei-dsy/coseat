import React, { useMemo } from 'react'
import { Loader2, MessageSquare, MessagesSquare, Plus } from 'lucide-react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import { useNow } from '@/lib/window-activity/use-now'
import { useAppStore } from '@/store'
import type { BotGroup, BotGroupMember } from '../../../../shared/bots/bot-group'
import { botGroupStatus } from '../../../../shared/bots/bot-group-status'
import {
  GroupTopicStrip,
  type GroupTopicTabItem,
  type GroupTopicTabStatus
} from '../GroupTopicStrip'
import { useImShellStore } from '../store/use-im-shell-store'
import {
  formatGroupThreadTitle,
  listGroupThreadRooms,
  resolveEffectiveGroupThreadId,
  useGroupThreadActions
} from './group-thread-resolution'

export type GroupThreadRoomStatus = ReturnType<typeof botGroupStatus>

export function GroupThreadStatusIcon({
  isMain,
  status,
  className
}: {
  isMain: boolean
  status: GroupThreadRoomStatus
  className?: string
}): React.JSX.Element {
  if (status === 'working') {
    return (
      <span
        aria-hidden
        className={cn('flex size-3.5 shrink-0 items-center justify-center', className)}
      >
        <AgentWorkingSpinner className="size-3" />
      </span>
    )
  }
  if (status === 'permission') {
    return (
      <span
        aria-hidden
        className={cn('flex size-3.5 shrink-0 items-center justify-center', className)}
      >
        <span className="block size-2 rounded-full bg-agent-question" />
      </span>
    )
  }
  const Icon = isMain ? MessagesSquare : MessageSquare
  return <Icon aria-hidden className={cn('size-3.5 shrink-0 text-muted-foreground', className)} />
}

export function useGroupThreadRoomStatus(
  members: readonly BotGroupMember[]
): GroupThreadRoomStatus {
  const now = useNow(60_000)
  const room = useMemo(() => ({ members: [...members] }), [members])
  return useAppStore((state) => botGroupStatus(room, state.agentStatusByPaneKey, now))
}

function toTabStatus(status: GroupThreadRoomStatus): GroupTopicTabStatus {
  if (status === 'working') {
    return 'working'
  }
  if (status === 'permission') {
    return 'attention'
  }
  return 'idle'
}

export function ImGroupNewThreadButton({ group }: { group: BotGroup }): React.JSX.Element {
  const t = useTranslate()
  const { creating, createThread } = useGroupThreadActions(group)

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          disabled={creating}
          data-slot="im-group-new-thread"
          aria-label={t('imShell.groupThreads.newThread', 'New thread')}
          onClick={() => void createThread()}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-border/80 bg-card/85 px-2 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color,border-color] duration-100 ease-out hover:border-border hover:bg-accent/60 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 motion-reduce:transition-none motion-reduce:transform-none"
        >
          {creating ? (
            <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
          ) : (
            <Plus className="size-3" />
          )}
          <span className="hidden sm:inline">
            {t('imShell.groupThreads.newShort', 'New thread')}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {t('imShell.groupThreads.newThreadTooltip', 'New thread (starts fresh)')}
      </TooltipContent>
    </Tooltip>
  )
}

export function ImGroupThreadControls({ group }: { group: BotGroup }): React.JSX.Element | null {
  if ((group.threads?.length ?? 0) > 0) {
    return null
  }
  return (
    <div className="right-sidebar-header-no-drag flex min-w-0 items-center gap-1">
      <ImGroupNewThreadButton group={group} />
    </div>
  )
}

export function ImGroupTopicStrip({ group }: { group: BotGroup }): React.JSX.Element | null {
  const t = useTranslate()
  const now = useNow(60_000)
  const agentStatusByPaneKey = useAppStore((state) => state.agentStatusByPaneKey)
  const selectedThreadId = useImShellStore((state) => state.activeGroupThreadById[group.id])
  const setActiveGroupThread = useImShellStore((state) => state.setActiveGroupThread)

  const rooms = useMemo(() => listGroupThreadRooms(group), [group])
  const effectiveThreadId = resolveEffectiveGroupThreadId(group, selectedThreadId)

  const items = useMemo<GroupTopicTabItem[]>(() => {
    const unreadByThread = group.unreadByThread ?? {}
    return rooms.map((room) => {
      const rawStatus = botGroupStatus({ members: [...room.members] }, agentStatusByPaneKey, now)
      const threadKey = room.threadId ?? ''
      return {
        id: room.threadId,
        title: formatGroupThreadTitle(room, t),
        isMain: room.isMain,
        unreadCount: unreadByThread[threadKey] ?? 0,
        status: toTabStatus(rawStatus),
        subtitle: room.isMain
          ? t('imShell.groupThreads.mainRoomSubtitle', 'Default main room')
          : room.createdAt
            ? formatShortTimeAgo(room.createdAt)
            : undefined
      }
    })
  }, [agentStatusByPaneKey, group.unreadByThread, now, rooms, t])

  return (
    <GroupTopicStrip
      items={items}
      activeId={effectiveThreadId}
      onSelect={(threadId) => setActiveGroupThread(group.id, threadId)}
      dataSlot="im-group-topic-strip"
      newTopicAction={<ImGroupNewThreadButton group={group} />}
    />
  )
}
