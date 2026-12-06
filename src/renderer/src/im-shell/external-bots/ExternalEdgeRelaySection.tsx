import React, { useState } from 'react'
import { AlertCircle, RefreshCw, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ExternalGatewayStatus } from '../../../../shared/external-agents/external-agent-types'
import { configureExternalEdge } from './use-external-bots'

function relayStatusSummary(
  status: ExternalGatewayStatus | null,
  t: Translate
): { tone: 'success' | 'connecting' | 'error' | 'muted'; label: string; desc: string } {
  if (!status) {
    return {
      tone: 'connecting',
      label: t('imShell.external.startingGateway', 'Starting local gateway…'),
      desc: t(
        'imShell.external.relayConnectingDesc',
        'Preparing encrypted remote connection for cloud and cross-device assistants.'
      )
    }
  }
  if (!status.managedRelayAvailable) {
    return {
      tone: 'muted',
      label: t('imShell.external.relayUnavailableTitle', 'Remote relay disabled'),
      desc: t(
        'imShell.external.relayUnavailableDesc',
        'Only local CLI assistants on this computer are reachable in the current environment.'
      )
    }
  }
  if (status.tunnelState === 'connected') {
    return {
      tone: 'success',
      label: t('imShell.external.relayReadyTitle', 'Remote connection ready'),
      desc: t(
        'imShell.external.relayReadyDesc',
        'Cloud assistants and remote CLI machines can connect automatically without extra setup.'
      )
    }
  }
  if (status.tunnelState === 'connecting' || status.tunnelState === 'reconnecting') {
    return {
      tone: 'connecting',
      label: t('imShell.external.relayConnectingTitle', 'Connecting to remote service…'),
      desc: t(
        'imShell.external.relayConnectingDesc',
        'Preparing encrypted remote connection for cloud and cross-device assistants.'
      )
    }
  }
  if (status.tunnelLastError) {
    return {
      tone: 'error',
      label: t('imShell.external.relayFailedTitle', 'Remote connection unavailable'),
      desc: t(
        'imShell.external.relayFailedDesc',
        'Check your network connection and retry so remote assistants can reach this computer.'
      )
    }
  }
  return {
    tone: 'muted',
    label: t('imShell.external.relayStandbyTitle', 'Remote connection on standby'),
    desc: t(
      'imShell.external.relayStandbyDesc',
      'Connects automatically as soon as you pair or message a remote assistant.'
    )
  }
}

export function ExternalEdgeRelaySection({
  gatewayStatus,
  onRefresh
}: {
  gatewayStatus: ExternalGatewayStatus | null
  onRefresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const [confirmingReset, setConfirmingReset] = useState(false)

  const summary = relayStatusSummary(gatewayStatus, t)
  const managedAvailable = gatewayStatus?.managedRelayAvailable ?? true

  const handleReconnect = async () => {
    setBusy(true)
    try {
      await configureExternalEdge({ relayMode: 'managed' })
      onRefresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setBusy(false)
  }

  const handleResetIdentity = async () => {
    setBusy(true)
    try {
      await configureExternalEdge({ relayMode: 'managed', resetManagedIdentity: true })
      setConfirmingReset(false)
      toast.success(
        t(
          'imShell.external.relayResetDone',
          'Generated a new remote connection address and revoked the previous one'
        )
      )
      onRefresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setBusy(false)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3 rounded-xl border border-border/80 bg-muted/35 px-3.5 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              'mt-1.5 size-2 shrink-0 rounded-full',
              summary.tone === 'success' && 'bg-status-success',
              summary.tone === 'connecting' &&
                'bg-status-warning animate-pulse motion-reduce:animate-none',
              summary.tone === 'error' && 'bg-destructive',
              summary.tone === 'muted' && 'bg-muted-foreground/50'
            )}
          />
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-medium text-foreground">{summary.label}</div>
            <p className="text-2xs leading-relaxed text-muted-foreground">{summary.desc}</p>
          </div>
        </div>
        {managedAvailable ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="shrink-0"
            disabled={busy}
            onClick={() => void handleReconnect()}
          >
            <RefreshCw
              className={cn('size-3', busy && 'animate-spin motion-reduce:animate-none')}
            />
            {gatewayStatus?.tunnelState === 'connected'
              ? t('imShell.external.relayReconnect', 'Reconnect')
              : t('imShell.external.relayRetry', 'Retry')}
          </Button>
        ) : null}
      </div>

      {gatewayStatus?.tunnelLastError ? (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-3 py-2 text-2xs text-foreground">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
          <span className="min-w-0 flex-1 break-words leading-relaxed">
            {gatewayStatus.tunnelLastError}
          </span>
        </div>
      ) : null}

      {managedAvailable ? (
        confirmingReset ? (
          <div className="space-y-2 rounded-xl border border-status-warning/40 bg-status-warning/10 p-3 text-2xs text-foreground">
            <p className="leading-relaxed">
              {t(
                'imShell.external.relayResetConfirmDesc',
                'Resetting permanently revokes your previous remote connection address. Already-paired remote assistants will need to be paired again.'
              )}
            </p>
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={busy}
                onClick={() => setConfirmingReset(false)}
              >
                {t('imShell.external.cancelDisconnect', 'Cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="xs"
                disabled={busy}
                onClick={() => void handleResetIdentity()}
              >
                {t('imShell.external.relayResetConfirmButton', 'Confirm reset')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-2xs text-muted-foreground">
              {t(
                'imShell.external.relayResetHint',
                'If a pairing link was shared by mistake, reset your private connection address.'
              )}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="shrink-0"
              disabled={busy}
              onClick={() => setConfirmingReset(true)}
            >
              <RotateCcw className="size-3" />
              {t('imShell.external.relayResetButton', 'Reset address')}
            </Button>
          </div>
        )
      ) : null}
    </div>
  )
}
