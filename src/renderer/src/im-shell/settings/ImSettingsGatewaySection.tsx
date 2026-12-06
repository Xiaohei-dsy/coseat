import React, { useEffect, useMemo, useRef } from 'react'
import { Loader2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ExternalAgentRecord,
  ExternalGatewayStatus
} from '../../../../shared/external-agents/external-agent-types'
import { ExternalAssistantAuthGate } from '../external-bots/ExternalAssistantAuthGate'
import { ExternalEdgeRelaySection } from '../external-bots/ExternalEdgeRelaySection'
import { resolveExternalPresence } from '../external-bots/external-agent-presence'
import { useCloudAccountStatus } from '../external-bots/use-cloud-account-status'
import { ensureExternalRelay } from '../external-bots/use-external-bots'
import { useImShellStore } from '../store/use-im-shell-store'
import { ImSettingsCard, ImSettingsRow } from './ImSettingsCard'

export function ImSettingsGatewaySection({
  gatewayStatus,
  externalAgents,
  onRefreshExternal
}: {
  gatewayStatus: ExternalGatewayStatus | null
  externalAgents: readonly ExternalAgentRecord[]
  onRefreshExternal: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const openAssistantHub = useImShellStore((state) => state.openAssistantHub)
  const { signedIn, loading: accountLoading } = useCloudAccountStatus()
  const warmedManagedRef = useRef(false)

  useEffect(() => {
    if (
      !signedIn ||
      warmedManagedRef.current ||
      !gatewayStatus ||
      !gatewayStatus.managedRelayAvailable ||
      gatewayStatus.tunnelState !== 'disabled' ||
      gatewayStatus.tunnelLastError
    ) {
      return
    }
    warmedManagedRef.current = true
    void ensureExternalRelay()
      .then(() => onRefreshExternal())
      .catch(() => undefined)
  }, [gatewayStatus, onRefreshExternal, signedIn])

  const onlineRemoteCount = useMemo(() => {
    let count = 0
    for (const agent of externalAgents) {
      const presence = resolveExternalPresence(agent)
      if (presence.isRealtimeReady || presence.kind === 'polling') {
        count += 1
      }
    }
    return count
  }, [externalAgents])

  return (
    <div className="space-y-5">
      <ImSettingsCard
        title={t('imShell.settings.gatewayRelayTitle', 'External Assistant Gateway')}
        description={t(
          'imShell.settings.gatewayRelayDesc',
          'Connect external cloud, self-hosted, or remote CLI assistants into your group chats.'
        )}
        headerAction={
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => openAssistantHub('external')}
          >
            <UserPlus className="size-3.5" />
            {t('imShell.settings.pairRemoteAssistant', 'Pair remote assistant')}
          </Button>
        }
      >
        <div className="p-4">
          {accountLoading ? (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              {t('imShell.settings.loading', 'Loading settings…')}
            </div>
          ) : !signedIn ? (
            <ExternalAssistantAuthGate variant="settings" onSignedIn={onRefreshExternal} />
          ) : (
            <ExternalEdgeRelaySection gatewayStatus={gatewayStatus} onRefresh={onRefreshExternal} />
          )}
        </div>
      </ImSettingsCard>

      <ImSettingsCard
        title={t('imShell.settings.remoteFleetTitle', 'Connected Remote Assistants')}
        description={t(
          'imShell.settings.remoteFleetDesc',
          'Overview of paired external assistants reachable via SSE, webhook, or scheduled check-ins.'
        )}
      >
        <ImSettingsRow
          label={t('imShell.settings.remoteFleetTotal', 'Paired remote assistants')}
          description={t('imShell.settings.remoteFleetOnlineDesc', '{{online}} active or polling', {
            online: onlineRemoteCount
          })}
          control={
            <span className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-semibold tabular-nums text-foreground">
              {externalAgents.length}
            </span>
          }
        />
        <ImSettingsRow
          label={t('imShell.settings.localGatewayUrl', 'Local loopback gateway')}
          description={t(
            'imShell.settings.localGatewayUrlDesc',
            'Always available on this machine for local bridge scripts and testing.'
          )}
          control={
            <span className="max-w-[240px] truncate rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 font-mono text-2xs text-muted-foreground">
              {gatewayStatus?.localBaseUrl ??
                t('imShell.external.startingGateway', 'Starting local gateway…')}
            </span>
          }
        />
      </ImSettingsCard>
    </div>
  )
}
