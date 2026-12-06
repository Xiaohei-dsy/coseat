import React from 'react'
import { AlertTriangle, Sparkles, Square } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  BotGroupMentionStages,
  BotGroupSmartRoute
} from '../../../../shared/external-agents/smart-router-types'
import {
  canOpenLocalSmartRouterSettings,
  openSmartRouterSettings
} from '../external-bots/smart-router-setup-guide'

export function ImSmartRouteStatusLine({
  route
}: {
  route: BotGroupSmartRoute
}): React.JSX.Element {
  const t = useTranslate()

  if (route.status === 'routed' && route.selected && route.selected.length > 0) {
    const names = route.selected.map((member) => member.name).join('、')
    return (
      <div className="flex items-center justify-end gap-1.5 text-2xs text-muted-foreground">
        <Sparkles className="size-3 shrink-0 text-primary/80" />
        <span className="truncate">
          {t('imShell.smartRouter.routedTo', 'Smart routed to {{names}}', { names })}
        </span>
      </div>
    )
  }

  if (route.status === 'no_reply') {
    return (
      <div className="flex items-center justify-end gap-1.5 text-2xs text-muted-foreground">
        <Sparkles className="size-3 shrink-0 text-muted-foreground/80" />
        <span>{t('imShell.smartRouter.noReplyNeeded', 'Smart route: no reply needed')}</span>
      </div>
    )
  }

  if (route.status === 'unconfigured') {
    return (
      <div className="flex items-center justify-end gap-1.5 text-2xs text-status-warning-text">
        <AlertTriangle className="size-3 shrink-0" />
        <span>
          {t('imShell.smartRouter.unconfiguredNotice', 'Sign in to Coseat to use Smart Routing')}
        </span>
        {canOpenLocalSmartRouterSettings() ? (
          <button
            type="button"
            onClick={openSmartRouterSettings}
            className="shrink-0 cursor-pointer rounded font-medium underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('imShell.smartRouter.goConfigure', 'Sign in')}
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex items-center justify-end gap-1.5 text-2xs text-status-warning-text">
      <AlertTriangle className="size-3 shrink-0" />
      <span className="truncate">
        {t('imShell.smartRouter.errorNotice', 'Smart route unavailable ({{error}})', {
          error: route.error ?? 'error'
        })}
      </span>
    </div>
  )
}

export function ImMentionStagesStatusLine({
  mentionStages
}: {
  mentionStages: BotGroupMentionStages
}): React.JSX.Element | null {
  const t = useTranslate()
  if (mentionStages.stages.length < 2) {
    return null
  }

  const separator = t('imShell.smartRouter.stageMemberJoiner', ', ')
  const replyingLabel = t('imShell.smartRouter.stageReplying', 'replying…')
  const prefix =
    mentionStages.status === 'stopped'
      ? t('imShell.smartRouter.stageRelayStoppedPrefix', 'Sequential relay (stopped): ')
      : t('imShell.smartRouter.stageRelayPrefix', 'Sequential relay: ')

  const segments = mentionStages.stages.map((stage) => {
    const names = stage.memberNames.join(separator)
    if (stage.status === 'done') {
      return `${names} ✓`
    }
    if (stage.status === 'active' && mentionStages.status === 'running') {
      return `${names} ${replyingLabel}`
    }
    return names
  })

  return (
    <div
      className={
        mentionStages.status === 'stopped'
          ? 'flex items-center justify-end gap-1.5 text-2xs text-muted-foreground/80'
          : 'flex items-center justify-end gap-1.5 text-2xs text-muted-foreground'
      }
    >
      {mentionStages.status === 'stopped' ? (
        <Square className="size-2.5 shrink-0 text-muted-foreground/80" />
      ) : (
        <Sparkles className="size-3 shrink-0 text-primary/80" />
      )}
      <span className="truncate">
        {prefix}
        {segments.join(' → ')}
      </span>
    </div>
  )
}
