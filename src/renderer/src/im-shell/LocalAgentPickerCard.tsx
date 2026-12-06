import React, { useState } from 'react'
import { Download, ExternalLink, RotateCcw, X } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import {
  managedRuntimeInstallView,
  type ManagedRuntimeInstallAction
} from '@/components/managed-runtime/managed-runtime-install-view'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Progress } from '@/components/ui/progress'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { cn } from '@/lib/class-names'
import {
  cancelManagedRuntimeInstall,
  installManagedRuntime
} from '@/runtime/hosts/installation/managed-runtime-install-status'
import { useManagedRuntimeInstall } from '@/runtime/hosts/installation/use-managed-runtime-install'
import type { BotAgent } from '../../../shared/bot-types'
import type { RuntimeClientTarget } from '../../../shared/remote-runtime/host-catalog/runtime-client-target'

const LOCAL_TARGET: RuntimeClientTarget = { kind: 'local' }

export function LocalAgentPickerCard({
  agent,
  open,
  installed,
  isDefault,
  label,
  alias,
  homepageUrl,
  onPickAgent
}: {
  agent: BotAgent
  open: boolean
  installed: boolean
  isDefault: boolean
  label: string
  alias?: string
  homepageUrl?: string
  onPickAgent: (agent: BotAgent) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [pending, setPending] = useState<'install' | 'cancel' | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  const observation = useManagedRuntimeInstall(LOCAL_TARGET, agent, open && !installed)
  const activeObservation = observation.kind === 'active' ? observation : null
  const view = activeObservation
    ? managedRuntimeInstallView(activeObservation.snapshot, label, pending === 'cancel', t)
    : null
  const knownState =
    activeObservation?.snapshot.kind === 'known' ? activeObservation.snapshot.state : null

  const isRunning = view?.action?.kind === 'cancel'
  const managedReady =
    !isRunning &&
    knownState !== null &&
    (knownState.installedVersion !== null || knownState.source === 'managed')
  const effectiveInstalled = installed || managedReady

  const directAction: ManagedRuntimeInstallAction | null =
    !effectiveInstalled && activeObservation && view ? view.action : null
  const isRetry =
    directAction?.kind === 'install' &&
    knownState?.operation?.kind === 'install' &&
    (knownState.operation.phase === 'failed' || knownState.operation.phase === 'cancelled')
  const isCancelled =
    !effectiveInstalled &&
    !isRunning &&
    knownState?.operation?.kind === 'install' &&
    knownState.operation.phase === 'cancelled'
  const alert = !effectiveInstalled ? (refusal ?? view?.error ?? null) : null

  const handleDirectAction = (action: ManagedRuntimeInstallAction): void => {
    if (!activeObservation) {
      return
    }
    setPending(action.kind)
    setRefusal(null)
    const call =
      action.kind === 'cancel'
        ? cancelManagedRuntimeInstall(activeObservation.subject, action.operationId)
        : installManagedRuntime(activeObservation.subject)
    void call
      .catch((cause: unknown) => {
        setRefusal(
          cause instanceof Error
            ? cause.message
            : action.kind === 'cancel'
              ? t(
                  'components.managed-runtime.cancelFailed',
                  "Couldn't cancel the installation. Try again."
                )
              : t('components.managed-runtime.failed', 'Installation failed. Try again.')
        )
      })
      .finally(() => setPending(null))
  }

  const directInstallTitle =
    directAction?.kind === 'install'
      ? view?.note
        ? t('imShell.hub.directInstallTitleWithSize', 'Install {{agent}} directly ({{size}})', {
            agent: label,
            size: view.note.replace(/[.。]$/u, '')
          })
        : t('imShell.hub.directInstallTitle', 'Install {{agent}} directly', { agent: label })
      : t('components.managed-runtime.cancelShort', 'Cancel')

  return (
    <div
      className={cn(
        'flex flex-col rounded-xl border transition-[border-color,background-color] duration-100 ease-out hover:border-foreground/30 hover:bg-accent/60 motion-reduce:transition-none',
        effectiveInstalled ? 'border-border/90 bg-card' : 'border-border/60 bg-background/70'
      )}
    >
      <div className="flex items-center gap-1.5 pr-2">
        <button
          type="button"
          onClick={() => onPickAgent(agent)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 pr-1 pl-3 text-left transition-transform duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40">
            <AgentIcon agent={agent} size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-xs font-medium text-foreground">{label}</span>
              {alias ? (
                <span className="shrink-0 rounded bg-muted/80 px-1 py-0.5 text-2xs font-medium text-muted-foreground">
                  {alias}
                </span>
              ) : null}
              {isDefault ? (
                <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-2xs font-medium text-muted-foreground">
                  {t('imShell.hub.defaultTag', 'Default')}
                </span>
              ) : null}
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-2xs text-muted-foreground tabular-nums">
              {isRunning ? (
                <LoadingSpinner className="size-2.5 shrink-0" />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    effectiveInstalled ? 'bg-status-success' : 'bg-muted-foreground/40'
                  )}
                />
              )}
              <span className="truncate">
                {effectiveInstalled
                  ? t('imShell.hub.agentInstalled', 'Ready')
                  : isRunning && view?.status
                    ? view.status
                    : t('imShell.hub.agentAvailable', 'Install on setup')}
              </span>
            </span>
          </span>
        </button>

        {!effectiveInstalled && directAction ? (
          <button
            type="button"
            disabled={pending !== null}
            onClick={() => handleDirectAction(directAction)}
            title={directInstallTitle}
            aria-label={directInstallTitle}
            className={cn(
              'inline-flex min-h-6 shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-2xs font-medium transition-[transform,color,background-color,border-color] duration-100 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:transform-none',
              directAction.kind === 'cancel'
                ? 'border-border/70 bg-muted/40 text-muted-foreground hover:border-foreground/25 hover:bg-background hover:text-foreground'
                : 'border-primary/25 bg-primary/10 text-foreground hover:border-primary/40 hover:bg-primary/15'
            )}
          >
            {directAction.kind === 'cancel' ? (
              <X className="size-2.5 shrink-0" />
            ) : isRetry ? (
              <RotateCcw className="size-2.5 shrink-0" />
            ) : (
              <Download className="size-2.5 shrink-0" />
            )}
            <span>
              {pending === 'cancel'
                ? t('components.managed-runtime.cancelling', 'Cancelling…')
                : directAction.label}
            </span>
          </button>
        ) : !effectiveInstalled && homepageUrl ? (
          <a
            href={homepageUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={openAppHttpLinkFromAnchor}
            title={t('imShell.hub.installLinkTitle', 'Open {{agent}} install docs', {
              agent: label
            })}
            aria-label={t('imShell.hub.installLinkTitle', 'Open {{agent}} install docs', {
              agent: label
            })}
            className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-2xs font-medium text-muted-foreground transition-[transform,color,background-color,border-color] duration-100 ease-out hover:border-foreground/25 hover:bg-background hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
          >
            <span>{t('imShell.hub.installLink', 'Install docs')}</span>
            <ExternalLink className="size-2.5 shrink-0" />
          </a>
        ) : null}
      </div>

      {isRunning && view && view.progress !== null ? (
        <div className="px-3 pb-2">
          <Progress
            value={view.progress}
            className="h-1 w-full"
            aria-label={t('components.managed-runtime.progress', '{{agent}} download', {
              agent: label
            })}
          />
        </div>
      ) : null}

      {alert ? (
        <p role="alert" title={alert} className="truncate px-3 pb-2 text-2xs text-destructive">
          {alert}
        </p>
      ) : isCancelled && view?.status ? (
        <p className="truncate px-3 pb-2 text-2xs text-muted-foreground">{view.status}</p>
      ) : null}
    </div>
  )
}
