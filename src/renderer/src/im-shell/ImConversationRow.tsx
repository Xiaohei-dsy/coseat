import React from 'react'
import { Check, FolderPlus, Pin, PinOff, Trash2 } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import type { ExternalAgentRecord } from '../../../shared/external-agents/external-agent-types'
import type { CoseatSocialConversation } from '../../../shared/external-agents/coseat-social-types'
import { ImConversationAvatar } from './ImConversationAvatar'
import type { DemoConversationId, DemoConversationSpec } from './demo/demo-conversations-types'
import {
  externalPresenceDotClass,
  resolveExternalPresence,
  type ExternalPresenceTone
} from './external-bots/external-agent-presence'
import type { ImChatGroup, ImConversationRef } from './store/use-im-shell-store'

export type ImSidebarConversationItem =
  | {
      kind: 'group'
      key: string
      group: BotGroup
      members: readonly Bot[]
      directExternal?: {
        agentId: string
        name: string
        platform: string
        avatar: string | null
        tone: ExternalPresenceTone
      }
      preview: string
      previewTopicTag?: string
      unreadCount: number
      activityAt: number
    }
  | {
      kind: 'bot'
      key: string
      bot: Bot
      preview: string
      unreadCount: number
      activityAt: number
    }
  | {
      kind: 'external'
      key: string
      agent: ExternalAgentRecord
      preview: string
      unreadCount: number
      activityAt: number
    }
  | {
      kind: 'demo'
      key: string
      demo: DemoConversationSpec
      preview: string
      unreadCount: 0
      activityAt: 0
    }
  | {
      kind: 'cloud'
      key: string
      conversation: CoseatSocialConversation
      preview: string
      previewTopicTag?: string
      unreadCount: number
      activityAt: number
    }

export function conversationPinKey(item: ImSidebarConversationItem): string {
  if (item.kind === 'external') {
    return `external:${item.agent.id}`
  }
  if (item.kind === 'group' && item.directExternal) {
    return `external:${item.directExternal.agentId}`
  }
  return item.key
}

function formatConversationTime(timestamp: number, locale: string): string {
  if (!timestamp) {
    return ''
  }
  const date = new Date(timestamp)
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  try {
    if (sameDay) {
      return new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(date)
    }
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric'
    }).format(date)
  } catch {
    return ''
  }
}

const EMPTY_CHAT_GROUPS: readonly ImChatGroup[] = []

export function ImConversationRow({
  item,
  isActive,
  isPinned = false,
  intlLocale,
  chatGroups = EMPTY_CHAT_GROUPS,
  onSelectConversation,
  onSelectExternal,
  onTogglePin,
  onToggleChatGroup,
  onCreateChatGroup,
  onDismissDemo
}: {
  item: ImSidebarConversationItem
  isActive: boolean
  isPinned?: boolean
  intlLocale: string
  chatGroups?: readonly ImChatGroup[]
  onSelectConversation: (conversation: ImConversationRef) => void
  onSelectExternal?: (agentId: string) => void
  onTogglePin?: () => void
  onToggleChatGroup?: (groupId: string) => void
  onCreateChatGroup?: () => void
  onDismissDemo?: (demoId: DemoConversationId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const isDemo = item.kind === 'demo'
  const timeLabel = isDemo
    ? item.demo.latestTimeLabel
    : formatConversationTime(item.activityAt, intlLocale)
  const pinKey = conversationPinKey(item)
  const title =
    item.kind === 'demo'
      ? item.demo.title
      : item.kind === 'cloud'
        ? item.conversation.kind === 'dm'
          ? (item.conversation.peer?.displayName ?? item.conversation.name)
          : item.conversation.name
        : item.kind === 'group'
          ? (item.directExternal?.name ?? item.group.name)
          : item.kind === 'bot'
            ? item.bot.name
            : item.agent.name

  const externalTone: ExternalPresenceTone | null =
    item.kind === 'external'
      ? resolveExternalPresence(item.agent).tone
      : item.kind === 'group' && item.directExternal
        ? item.directExternal.tone
        : null
  const hasExternalDot = externalTone !== null
  const hasCloudDmDot = item.kind === 'cloud' && item.conversation.kind === 'dm'
  const cloudDmOnline = hasCloudDmDot && Boolean(item.conversation.peer?.online)
  const hasLocalBotDot = item.kind === 'bot'
  const localBotReady = item.kind === 'bot' && !item.bot.paused
  const canPin = !isDemo && Boolean(onTogglePin)
  const pinActionLabel = isPinned
    ? t('imShell.sidebar.unpinConversation', 'Unpin conversation')
    : t('imShell.sidebar.pinConversation', 'Pin conversation')

  const rowBody = (
    <div className="group/row relative">
      <button
        type="button"
        data-current={isActive ? 'true' : undefined}
        data-pinned={isPinned ? 'true' : undefined}
        data-demo-id={isDemo ? item.demo.id : undefined}
        className={cn(
          'relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-[transform,background-color] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
          isActive
            ? 'bg-accent/90 text-foreground shadow-xs'
            : isPinned
              ? 'bg-muted/40 text-foreground hover:bg-muted/75'
              : 'text-foreground hover:bg-muted/60'
        )}
        onClick={() => {
          if (item.kind === 'demo') {
            onSelectConversation({ kind: 'demo', demoId: item.demo.id })
            return
          }
          if (item.kind === 'cloud') {
            onSelectConversation({ kind: 'cloud', conversationId: item.conversation.id })
            return
          }
          if (item.kind === 'external') {
            onSelectExternal?.(item.agent.id)
            return
          }
          onSelectConversation(
            item.kind === 'group'
              ? { kind: 'group', roomId: item.group.id }
              : { kind: 'bot', botId: item.bot.id, hostId: item.bot.hostId }
          )
        }}
      >
        {isActive ? (
          <span
            aria-hidden="true"
            className="absolute top-3 bottom-3 left-0.5 w-0.5 rounded-full bg-foreground"
          />
        ) : null}

        <div className="relative shrink-0">
          <ImConversationAvatar item={item} title={title} />
          {item.unreadCount > 0 ? (
            <span
              aria-label={t('imShell.sidebar.unread', 'Unread messages')}
              className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-chat-unread px-1 text-2xs font-semibold leading-none tabular-nums text-primary-foreground ring-2 ring-background"
            >
              {item.unreadCount > 99 ? '99+' : item.unreadCount}
            </span>
          ) : hasCloudDmDot ? (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
                cloudDmOnline ? 'bg-status-success' : 'bg-muted-foreground/40'
              )}
            />
          ) : hasExternalDot ? (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
                externalPresenceDotClass(externalTone)
              )}
            />
          ) : hasLocalBotDot ? (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
                localBotReady ? 'bg-status-success' : 'bg-muted-foreground/50'
              )}
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  'truncate text-sm leading-snug tracking-[-0.01em]',
                  item.unreadCount > 0 ? 'font-semibold text-foreground' : 'font-medium'
                )}
              >
                {title}
              </span>
              {isDemo ? (
                <span className="shrink-0 rounded-md border border-status-warning-border bg-status-warning-background px-1.5 py-0.5 text-2xs font-medium leading-none text-status-warning-text">
                  {t('imShell.demo.badge', 'Example')}
                </span>
              ) : isPinned ? (
                <Pin
                  aria-label={t('imShell.sidebar.pinnedBadge', 'Pinned')}
                  className="size-3 shrink-0 text-muted-foreground"
                />
              ) : null}
            </span>
            {timeLabel ? (
              <span
                className={cn(
                  'shrink-0 text-2xs tabular-nums text-muted-foreground transition-opacity duration-100 motion-reduce:transition-none',
                  canPin && 'can-hover:group-hover/row:opacity-0'
                )}
              >
                {timeLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {'previewTopicTag' in item && item.previewTopicTag ? (
              <span className="mr-1 font-medium text-primary">[{item.previewTopicTag}]</span>
            ) : null}
            {item.preview}
          </p>
        </div>
      </button>

      {canPin && onTogglePin ? (
        <button
          type="button"
          aria-label={pinActionLabel}
          title={pinActionLabel}
          onClick={(event) => {
            event.stopPropagation()
            onTogglePin()
          }}
          className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-65 transition-[opacity,background-color,color,transform] duration-100 hover:bg-background/90 hover:text-foreground active:scale-95 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring can-hover:opacity-0 can-hover:group-hover/row:opacity-100 motion-reduce:transition-none motion-reduce:transform-none"
        >
          {isPinned ? (
            <PinOff aria-hidden="true" className="size-3.5" />
          ) : (
            <Pin aria-hidden="true" className="size-3.5" />
          )}
        </button>
      ) : null}
    </div>
  )

  if (isDemo) {
    if (!onDismissDemo) {
      return <li>{rowBody}</li>
    }
    return (
      <li>
        <ContextMenu>
          <ContextMenuTrigger asChild>{rowBody}</ContextMenuTrigger>
          <ContextMenuContent density="compact">
            <ContextMenuItem onSelect={() => onDismissDemo(item.demo.id)}>
              <Trash2 className="size-3.5" />
              {t('imShell.demo.dismiss', 'Remove example')}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </li>
    )
  }

  if (!onTogglePin && !onToggleChatGroup) {
    return <li>{rowBody}</li>
  }

  return (
    <li>
      <ContextMenu>
        <ContextMenuTrigger asChild>{rowBody}</ContextMenuTrigger>
        <ContextMenuContent density="compact">
          {onTogglePin ? (
            <ContextMenuItem onSelect={onTogglePin}>
              {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
              {pinActionLabel}
            </ContextMenuItem>
          ) : null}

          {onToggleChatGroup ? (
            <>
              <ContextMenuSeparator />
              <ContextMenuLabel>
                {t('imShell.chatGroups.assignMenuLabel', 'Chat groups')}
              </ContextMenuLabel>
              {chatGroups.map((group) => {
                const included = group.conversationKeys.includes(pinKey)
                return (
                  <ContextMenuItem key={group.id} onSelect={() => onToggleChatGroup(group.id)}>
                    <Check className={cn('size-3.5', included ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{group.name}</span>
                  </ContextMenuItem>
                )
              })}
              {onCreateChatGroup ? (
                <ContextMenuItem onSelect={onCreateChatGroup}>
                  <FolderPlus className="size-3.5" />
                  {t('imShell.chatGroups.newGroup', 'New chat group')}
                </ContextMenuItem>
              ) : null}
            </>
          ) : null}
        </ContextMenuContent>
      </ContextMenu>
    </li>
  )
}
