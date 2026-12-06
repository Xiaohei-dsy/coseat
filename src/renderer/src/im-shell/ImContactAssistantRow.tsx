import React from 'react'
import { Check, FolderPlus } from 'lucide-react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { botAgentLabel } from '@/components/bots/bot-presentation'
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
import { formatExternalPlatformName } from '../../../shared/external-agents/external-agent-presets'
import type { ExternalAgentRecord } from '../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from './external-bots/ExternalAgentAvatar'
import {
  externalPresenceDotClass,
  formatExternalCompactStatus,
  resolveExternalPresence
} from './external-bots/external-agent-presence'
import {
  BUILTIN_LOCAL_CONTACT_GROUP_ID,
  type BUILTIN_REMOTE_CONTACT_GROUP_ID,
  type ImContactGroup
} from './store/use-im-shell-store'

export const ASSISTANT_DRAG_MIME = 'application/x-orca-im-assistant'

export type ImContactAssistant =
  | {
      kind: 'bot'
      key: string
      bot: Bot
      defaultGroupId: typeof BUILTIN_LOCAL_CONTACT_GROUP_ID | typeof BUILTIN_REMOTE_CONTACT_GROUP_ID
    }
  | {
      kind: 'external'
      key: string
      agent: ExternalAgentRecord
      defaultGroupId: typeof BUILTIN_REMOTE_CONTACT_GROUP_ID
    }

export function assistantContactKeyForBot(bot: { hostId: string; id: string }): string {
  return `bot:${bot.hostId}:${bot.id}`
}

export function assistantContactKeyForExternal(agentId: string): string {
  return `external:${agentId}`
}

export function ImContactAssistantRow({
  entry,
  currentGroupId,
  contactGroups,
  isActive,
  isDragging,
  onDragStart,
  onDragEnd,
  onMoveAssistant,
  onCreateGroup,
  onOpenProfile
}: {
  entry: ImContactAssistant
  currentGroupId: string
  contactGroups: readonly ImContactGroup[]
  isActive: boolean
  isDragging: boolean
  onDragStart: (key: string) => void
  onDragEnd: () => void
  onMoveAssistant: (assistantKey: string, targetGroupId: string | null) => void
  onCreateGroup: () => void
  onOpenProfile: (assistant: ImContactAssistant) => void
}): React.JSX.Element {
  const t = useTranslate()

  const handleDragStart = (event: React.DragEvent) => {
    event.dataTransfer.setData(ASSISTANT_DRAG_MIME, entry.key)
    event.dataTransfer.effectAllowed = 'move'
    onDragStart(entry.key)
  }

  const rowButton =
    entry.kind === 'bot' ? (
      <button
        type="button"
        draggable
        data-contact-assistant={entry.key}
        data-current={isActive ? 'true' : undefined}
        aria-current={isActive ? 'page' : undefined}
        onDragStart={handleDragStart}
        onDragEnd={onDragEnd}
        onClick={() => onOpenProfile(entry)}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-[transform,background-color,opacity] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
          isActive ? 'bg-accent/90 ring-1 ring-border/70' : 'hover:bg-muted/65',
          isDragging && 'opacity-45'
        )}
      >
        <div className="relative shrink-0">
          <BotAvatar
            bot={entry.bot}
            className="size-9 rounded-full border border-border/80 bg-background text-xs shadow-xs"
          />
          <span
            aria-hidden="true"
            className={cn(
              'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
              entry.bot.paused ? 'bg-muted-foreground/50' : 'bg-status-success'
            )}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium leading-snug text-foreground">
            {entry.bot.name}
          </div>
          <div className="truncate text-2xs text-muted-foreground">
            {botAgentLabel(entry.bot.agent)} ·{' '}
            {entry.bot.paused
              ? t('imShell.status.paused', 'Paused')
              : t('imShell.status.ready', 'Ready')}
          </div>
        </div>
      </button>
    ) : (
      (() => {
        const presence = resolveExternalPresence(entry.agent)
        const statusText = formatExternalCompactStatus(t, entry.agent)
        return (
          <button
            type="button"
            draggable
            data-contact-assistant={entry.key}
            data-current={isActive ? 'true' : undefined}
            aria-current={isActive ? 'page' : undefined}
            onDragStart={handleDragStart}
            onDragEnd={onDragEnd}
            onClick={() => onOpenProfile(entry)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-[transform,background-color,opacity] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
              isActive ? 'bg-accent/90 ring-1 ring-border/70' : 'hover:bg-muted/65',
              isDragging && 'opacity-45'
            )}
          >
            <div className="relative shrink-0">
              <ExternalAgentAvatar
                platform={entry.agent.platform}
                avatar={entry.agent.avatar}
                iconSize={18}
                className="size-9"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
                  externalPresenceDotClass(presence.tone)
                )}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium leading-snug text-foreground">
                {entry.agent.name}
              </div>
              <div className="truncate text-2xs text-muted-foreground">
                {formatExternalPlatformName(entry.agent.platform)} · {statusText}
              </div>
            </div>
          </button>
        )
      })()
    )

  return (
    <li>
      <ContextMenu>
        <ContextMenuTrigger asChild>{rowButton}</ContextMenuTrigger>
        <ContextMenuContent density="compact">
          <ContextMenuLabel>{t('imShell.contacts.moveToGroup', 'Move to group')}</ContextMenuLabel>
          <ContextMenuItem onSelect={() => onMoveAssistant(entry.key, entry.defaultGroupId)}>
            <Check
              className={cn(
                'size-3.5',
                currentGroupId === entry.defaultGroupId ? 'opacity-100' : 'opacity-0'
              )}
            />
            {entry.defaultGroupId === BUILTIN_LOCAL_CONTACT_GROUP_ID
              ? t('imShell.contacts.localGroup', 'Local Assistants')
              : t('imShell.contacts.remoteGroup', 'Remote Assistants')}
          </ContextMenuItem>
          {contactGroups.map((group) => (
            <ContextMenuItem key={group.id} onSelect={() => onMoveAssistant(entry.key, group.id)}>
              <Check
                className={cn(
                  'size-3.5',
                  currentGroupId === group.id ? 'opacity-100' : 'opacity-0'
                )}
              />
              <span className="truncate">{group.name}</span>
            </ContextMenuItem>
          ))}
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={onCreateGroup}>
            <FolderPlus className="size-3.5" />
            {t('imShell.contacts.newGroup', 'New contact group')}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </li>
  )
}
