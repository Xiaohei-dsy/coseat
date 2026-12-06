import React, { useMemo, useState } from 'react'
import { Clock, HelpCircle, Lock, MinusCircle, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  externalPlatformSupportsRealtime,
  formatExternalPlatformAppName
} from '../../../../shared/external-agents/external-agent-presets'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from './ExternalAgentAvatar'
import {
  ExternalCheckinSpeedCopyStep,
  type ExternalCheckinSpeedMode
} from './ExternalCheckinSpeedCopyStep'
import {
  externalPresenceDotClass,
  formatCheckinInterval,
  formatRelativeLastSeen,
  resolveExternalPresence
} from './external-agent-presence'

const CHECKIN_INTERVAL_PRESETS = [1, 5, 10, 60, 360] as const

function RadioIndicator({ selected, disabled }: { selected: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
        selected
          ? 'border-foreground bg-foreground'
          : disabled
            ? 'border-border/70 bg-transparent'
            : 'border-muted-foreground/45 bg-background'
      )}
    >
      {selected ? <span className="size-2 rounded-full bg-background" /> : null}
    </span>
  )
}

export function ExternalCheckinSpeedDialog({
  agent,
  gatewayBaseUrl,
  open,
  onOpenChange
}: {
  agent: ExternalAgentRecord
  gatewayBaseUrl: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const presence = resolveExternalPresence(agent)
  const supportsRealtime = externalPlatformSupportsRealtime(agent.platform)
  const appName = formatExternalPlatformAppName(agent.platform)

  const currentMode: ExternalCheckinSpeedMode = presence.isRealtimeReady
    ? 'realtime'
    : presence.kind === 'paused'
      ? 'paused'
      : 'scheduled'
  const currentMinutes =
    agent.checkinEveryMinutes && agent.checkinEveryMinutes > 0 ? agent.checkinEveryMinutes : null

  const [step, setStep] = useState<'select' | 'copy'>('select')
  const [selectedMode, setSelectedMode] = useState<ExternalCheckinSpeedMode>(currentMode)
  const [selectedMinutes, setSelectedMinutes] = useState<number>(currentMinutes ?? 10)

  const hasChanged =
    selectedMode !== currentMode ||
    (selectedMode === 'scheduled' && selectedMinutes !== currentMinutes)

  const currentBadgeLabel = useMemo(() => {
    if (presence.isRealtimeReady) {
      return t('imShell.external.speedBadgeRealtime', 'Always ready')
    }
    if (presence.kind === 'paused') {
      return t('imShell.external.speedBadgePaused', 'Paused')
    }
    if (currentMinutes) {
      return t('imShell.external.speedBadgeScheduled', 'Checks every {{interval}}', {
        interval: formatCheckinInterval(t, currentMinutes)
      })
    }
    return t('imShell.external.speedBadgeUnset', 'Schedule not set')
  }, [currentMinutes, presence.isRealtimeReady, presence.kind, t])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="form" showCloseButton>
        {step === 'select' ? (
          <div className="flex flex-col items-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-muted/70 p-2">
              <ExternalAgentAvatar
                platform={agent.platform}
                avatar={agent.avatar}
                iconSize={32}
                className="size-full border-0 shadow-none"
              />
            </div>

            <DialogTitle className="mt-3.5 text-center">
              {t('imShell.external.speedDialogTitle', 'Choose how fast {{name}} reads messages', {
                name: agent.name
              })}
            </DialogTitle>

            <DialogDescription asChild>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-medium',
                    presence.tone === 'warning'
                      ? 'bg-status-warning/15 text-foreground'
                      : presence.tone === 'success'
                        ? 'bg-status-success/15 text-foreground'
                        : 'bg-muted text-muted-foreground'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      externalPresenceDotClass(presence.tone)
                    )}
                  />
                  {currentBadgeLabel}
                </span>
                {agent.lastSeenAt ? (
                  <span className="text-2xs text-muted-foreground">
                    {t('imShell.external.speedLastVisited', 'Last checked {{time}}', {
                      time: formatRelativeLastSeen(t, agent.lastSeenAt)
                    })}
                  </span>
                ) : null}
              </div>
            </DialogDescription>

            <div
              role="radiogroup"
              aria-label={t('imShell.external.speedModeAria', 'Message reading speed')}
              className="mt-5 flex w-full flex-col gap-2.5"
            >
              <button
                type="button"
                role="radio"
                aria-checked={selectedMode === 'realtime'}
                disabled={!supportsRealtime}
                onClick={() => {
                  if (supportsRealtime) {
                    setSelectedMode('realtime')
                  }
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-[transform,border-color,background-color] duration-100 ease-out motion-reduce:transition-none motion-reduce:transform-none',
                  !supportsRealtime
                    ? 'cursor-not-allowed border-border/60 bg-muted/45 opacity-75'
                    : selectedMode === 'realtime'
                      ? 'border-[1.5px] border-foreground bg-background shadow-xs active:scale-[0.99]'
                      : 'border-border/80 bg-card hover:border-foreground/25 active:scale-[0.99]'
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Zap
                    className={cn(
                      'size-4 shrink-0',
                      supportsRealtime ? 'text-status-success' : 'text-status-success/55'
                    )}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <span className="truncate">
                        {t(
                          'imShell.external.speedOptionRealtime',
                          'Always on, reads messages immediately'
                        )}
                      </span>
                      {currentMode === 'realtime' ? (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
                          {t('imShell.external.speedCurrentTag', 'Current')}
                        </span>
                      ) : null}
                    </span>
                    {!supportsRealtime ? (
                      <span className="mt-0.5 flex items-center gap-1 text-2xs text-muted-foreground">
                        <Lock className="size-3 shrink-0" />
                        <span>
                          {t(
                            'imShell.external.speedRealtimeUnsupported',
                            '{{app}} does not support this yet',
                            { app: appName }
                          )}
                        </span>
                      </span>
                    ) : null}
                  </span>
                </span>
                <RadioIndicator
                  selected={selectedMode === 'realtime'}
                  disabled={!supportsRealtime}
                />
              </button>

              <div
                className={cn(
                  'rounded-2xl border transition-[border-color,background-color] duration-100',
                  selectedMode === 'scheduled'
                    ? 'border-[1.5px] border-foreground bg-background shadow-xs'
                    : 'border-border/80 bg-card hover:border-foreground/25'
                )}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedMode === 'scheduled'}
                  onClick={() => setSelectedMode('scheduled')}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Clock className="size-4 shrink-0 text-status-warning" />
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                      <span className="truncate">
                        {t('imShell.external.speedOptionScheduled', 'Check messages on a schedule')}
                      </span>
                      {currentMode === 'scheduled' ? (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
                          {t('imShell.external.speedCurrentTag', 'Current')}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <RadioIndicator selected={selectedMode === 'scheduled'} />
                </button>

                {selectedMode === 'scheduled' ? (
                  <div className="space-y-2.5 px-4 pt-0.5 pb-4 pl-11">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{t('imShell.external.speedIntervalLabel', 'Check interval')}</span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={t(
                              'imShell.external.speedIntervalHelpAria',
                              'About check intervals'
                            )}
                            className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <HelpCircle className="size-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" sideOffset={4} className="max-w-56">
                          {t(
                            'imShell.external.speedIntervalHelp',
                            'Shorter intervals reply faster; longer intervals save remote assistant check-ins.'
                          )}
                        </TooltipContent>
                      </Tooltip>
                    </div>

                    <div className="grid grid-cols-5 gap-1 rounded-xl bg-muted/75 p-1">
                      {CHECKIN_INTERVAL_PRESETS.map((minutes) => {
                        const active = selectedMinutes === minutes
                        return (
                          <button
                            key={minutes}
                            type="button"
                            onClick={() => setSelectedMinutes(minutes)}
                            className={cn(
                              'rounded-lg px-1 py-1.5 text-center text-2xs transition-[background-color,color,box-shadow,transform] duration-100 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none',
                              active
                                ? 'bg-background font-semibold text-foreground shadow-xs'
                                : 'font-medium text-muted-foreground hover:text-foreground'
                            )}
                          >
                            {formatCheckinInterval(t, minutes)}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                role="radio"
                aria-checked={selectedMode === 'paused'}
                onClick={() => setSelectedMode('paused')}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-[transform,border-color,background-color] duration-100 ease-out active:scale-[0.99] motion-reduce:transition-none motion-reduce:transform-none',
                  selectedMode === 'paused'
                    ? 'border-[1.5px] border-foreground bg-background shadow-xs'
                    : 'border-border/80 bg-card hover:border-foreground/25'
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <MinusCircle className="size-4 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                    <span className="truncate">
                      {t('imShell.external.speedOptionPaused', 'Pause checking messages')}
                    </span>
                    {currentMode === 'paused' ? (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
                        {t('imShell.external.speedCurrentTag', 'Current')}
                      </span>
                    ) : null}
                  </span>
                </span>
                <RadioIndicator selected={selectedMode === 'paused'} />
              </button>
            </div>

            <Button
              type="button"
              variant="default"
              size="pill"
              disabled={!hasChanged}
              onClick={() => setStep('copy')}
              className="mt-5 w-full"
            >
              {t('imShell.external.speedContinue', 'Continue')}
            </Button>
          </div>
        ) : (
          <ExternalCheckinSpeedCopyStep
            agent={agent}
            mode={selectedMode}
            intervalMinutes={selectedMinutes}
            gatewayBaseUrl={gatewayBaseUrl}
            onBack={() => setStep('select')}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
