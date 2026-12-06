import React from 'react'
import { AlertTriangle, PanelRight, Users, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  CoseatSocialConversation,
  CoseatSocialTopic
} from '../../../../shared/external-agents/coseat-social-types'
import { ImUserAvatar } from '../ImUserAvatar'
import { CloudGroupNewTopicButton } from './CloudGroupTopicControls'

export function CloudConversationHeader({
  conversation,
  connected,
  inspectorOpen,
  reserveWindowControls,
  onCreateTopic,
  onToggleInspector
}: {
  conversation: CoseatSocialConversation
  connected: boolean
  inspectorOpen: boolean
  reserveWindowControls: boolean
  onCreateTopic: (conversationId: string, title: string) => Promise<CoseatSocialTopic>
  onToggleInspector: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const headerTitle =
    conversation.kind === 'dm'
      ? (conversation.peer?.displayName ?? conversation.name)
      : conversation.name
  const headerSub =
    conversation.kind === 'dm'
      ? conversation.peer?.online
        ? t('imShell.social.online', 'Online')
        : t('imShell.social.offline', 'Offline')
      : t('imShell.social.collabSummary', '{{members}} people · {{assistants}} assistants', {
          members: conversation.members.length,
          assistants: conversation.assistants.length
        })

  return (
    <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-(--im-hairline) bg-(--im-stage-surface) px-5 select-none">
      <div className="right-sidebar-header-no-drag flex min-w-0 items-center gap-3 overflow-hidden">
        {conversation.kind === 'dm' ? (
          <div className="relative shrink-0">
            <ImUserAvatar
              displayName={headerTitle}
              avatarUrl={conversation.peer?.avatarUrl ?? null}
              size="sm"
            />
            <span
              className={cn(
                'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
                conversation.peer?.online ? 'bg-status-success' : 'bg-muted-foreground/40'
              )}
            />
          </div>
        ) : (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/60 text-foreground">
            <Users className="size-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold leading-tight tracking-[-0.015em] text-foreground">
              {headerTitle}
            </h1>
            {conversation.kind === 'collab_group' ? (
              <span className="shrink-0 rounded-full border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-2xs font-medium leading-none text-primary dark:bg-primary/15">
                {t('imShell.social.cloudBadge', 'Cloud')}
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs leading-tight text-muted-foreground">
            <span className="truncate">{headerSub}</span>
            {!connected ? (
              <span className="inline-flex items-center gap-1 text-status-warning">
                <WifiOff className="size-3" />
                {t('imShell.social.reconnecting', 'Offline cache')}
              </span>
            ) : null}
          </div>
        </div>

        {conversation.kind === 'collab_group' && (conversation.topics?.length ?? 0) === 0 ? (
          <div className="right-sidebar-header-no-drag flex shrink-0 items-center">
            <CloudGroupNewTopicButton
              conversation={conversation}
              onCreateTopic={onCreateTopic}
              align="start"
            />
          </div>
        ) : null}
      </div>

      <div className="right-sidebar-header-no-drag flex shrink-0 items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={inspectorOpen ? 'secondary' : 'ghost-muted'}
              size="icon-round"
              aria-pressed={inspectorOpen}
              data-active={inspectorOpen ? 'true' : undefined}
              aria-label={t('imShell.inspector.toggle', 'Toggle details')}
              onClick={onToggleInspector}
            >
              <PanelRight aria-hidden="true" className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {t('imShell.inspector.toggle', 'Toggle details')}
          </TooltipContent>
        </Tooltip>
        {reserveWindowControls ? (
          <div className="window-controls-titlebar-spacer shrink-0" aria-hidden="true" />
        ) : null}
      </div>
    </header>
  )
}

export function CloudFrozenGroupBanner({
  conversation
}: {
  conversation: CoseatSocialConversation
}): React.JSX.Element | null {
  const t = useTranslate()
  if (conversation.status === 'active') {
    return null
  }
  return (
    <div className="flex items-center gap-2 border-b border-destructive/20 bg-destructive/10 px-4 py-2 text-xs text-destructive">
      <AlertTriangle className="size-4 shrink-0" />
      <span>
        {conversation.status === 'disbanded'
          ? t('imShell.social.groupDisbandedBanner', 'This group has been disbanded (read-only).')
          : t(
              'imShell.social.groupSuspendedBanner',
              'This group is currently suspended (read-only).'
            )}
        {conversation.moderationReason ? ` — ${conversation.moderationReason}` : ''}
      </span>
    </div>
  )
}
