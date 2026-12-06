import React, { useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { findExternalAgentPreset } from '../../../../shared/external-agents/external-agent-presets'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { formatExternalCardStatusLine, resolveExternalPresence } from './external-agent-presence'
import { ExternalCheckinSpeedDialog } from './ExternalCheckinSpeedDialog'
import { testExternalWake, updateExternalWake } from './use-external-bots'

export function agentShowsSpeedCard(agent: ExternalAgentRecord): boolean {
  const presence = resolveExternalPresence(agent)
  if (presence.kind === 'polling' || presence.kind === 'paused') {
    return true
  }
  const preset = findExternalAgentPreset(agent.platform)
  return !presence.isRealtimeReady && preset?.defaultTransport === 'polling'
}

function agentUsesWebhook(agent: ExternalAgentRecord): boolean {
  if (agent.wake.enabled || agent.wake.url || agent.wake.disabledReason) {
    return true
  }
  const preset = findExternalAgentPreset(agent.platform)
  if (!preset) {
    return true
  }
  return preset.id === 'custom' || preset.defaultTransport === 'webhook'
}

export function ExternalBotWakeConfig({
  agent,
  gatewayBaseUrl,
  onRefresh
}: {
  agent: ExternalAgentRecord
  gatewayBaseUrl: string | null
  onRemoved?: () => void
  onRefresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const showWebhook = agentUsesWebhook(agent)
  const showSpeedCard = agentShowsSpeedCard(agent)
  const presence = resolveExternalPresence(agent)
  const [speedDialogOpen, setSpeedDialogOpen] = useState(false)
  const [expanded, setExpanded] = useState(Boolean(agent.wake.disabledReason))
  const [url, setUrl] = useState(agent.wake.url ?? '')
  const [secret, setSecret] = useState('')
  const [saving, setSaving] = useState(false)
  const [lastResult, setLastResult] = useState<{ ok: boolean; detail: string } | null>(null)

  const handleSaveAndTest = async () => {
    setSaving(true)
    setLastResult(null)
    try {
      const trimmedUrl = url.trim()
      await updateExternalWake({
        agentId: agent.id,
        url: trimmedUrl || null,
        secret: secret.trim() ? secret.trim() : undefined,
        enabled: Boolean(trimmedUrl)
      })
      if (trimmedUrl) {
        const result = await testExternalWake(agent.id)
        setLastResult({
          ok: result.ok,
          detail: result.ok
            ? t('imShell.external.wakeTestOk', 'Webhook verified and ready')
            : (result.error ?? t('imShell.external.wakeTestFailed', 'Webhook test failed'))
        })
      } else {
        setLastResult({
          ok: true,
          detail: t('imShell.external.wakeCleared', 'Webhook wake-up disabled')
        })
      }
      setSecret('')
      onRefresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setLastResult({ ok: false, detail: message })
      toast.error(message)
    }
    setSaving(false)
  }

  const statusInfo = formatExternalCardStatusLine(t, agent)

  return (
    <div
      className={cn(
        'right-sidebar-header-no-drag space-y-2.5 rounded-2xl border p-3',
        showSpeedCard && presence.kind === 'polling'
          ? 'border-status-warning/25 bg-status-warning/10'
          : 'border-border/75 bg-muted/45'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
          <span
            aria-hidden="true"
            className={cn('size-2 shrink-0 rounded-full', statusInfo.dotClass)}
          />
          <span className="truncate">{statusInfo.label}</span>
        </div>
        {agent.wake.enabled && agent.wake.url ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-2xs font-medium text-status-success">
            <CheckCircle2 className="size-3" />
            {t('imShell.external.wakeActive', 'Active')}
          </span>
        ) : null}
      </div>

      {showSpeedCard ? (
        <>
          <Button
            type="button"
            variant="default"
            size="pill"
            className="w-full"
            onClick={() => setSpeedDialogOpen(true)}
          >
            <Zap className="size-3.5" />
            {presence.kind === 'paused'
              ? t('imShell.external.speedAdjustAction', 'Adjust check-in speed')
              : t('imShell.external.makeItFaster', 'Make it faster')}
          </Button>
          {speedDialogOpen ? (
            <ExternalCheckinSpeedDialog
              key={`${agent.id}:${agent.checkinEveryMinutes ?? 'unset'}:${agent.sseConnected}:${agent.wake.enabled}`}
              agent={agent}
              gatewayBaseUrl={gatewayBaseUrl}
              open={speedDialogOpen}
              onOpenChange={setSpeedDialogOpen}
            />
          ) : null}
        </>
      ) : null}

      {agent.wake.disabledReason ? (
        <div className="flex items-start gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-2xs text-destructive">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" />
          <span>{agent.wake.disabledReason}</span>
        </div>
      ) : null}

      {showWebhook ? (
        <>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-xl border border-border/70 bg-background/80 px-2.5 py-1.5 text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>
              {agent.platform === 'grok'
                ? t('imShell.external.grokWakeTitle', 'Grok Webhook wake-up')
                : t('imShell.external.webhookOptionalTitle', 'Webhook wake-up & disconnect')}
            </span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>

          {expanded ? (
            <div className="space-y-2 pt-0.5">
              <div className="space-y-1.5">
                <Input
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder={t(
                    'imShell.external.wakeUrlPlaceholder',
                    'Webhook POST URL (https://...)'
                  )}
                  density="compact"
                  surface="background"
                />
                <Input
                  type="password"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                  placeholder={
                    agent.wake.hasSecret
                      ? t('imShell.external.wakeSecretSaved', 'Webhook key saved (enter to update)')
                      : t(
                          'imShell.external.wakeSecretPlaceholder',
                          'Webhook secret / Bearer key (optional)'
                        )
                  }
                  density="compact"
                  surface="background"
                />
              </div>

              {lastResult ? (
                <p
                  className={
                    lastResult.ok ? 'text-2xs text-status-success' : 'text-2xs text-destructive'
                  }
                >
                  {lastResult.detail}
                </p>
              ) : null}

              <Button
                type="button"
                variant="default"
                size="pill"
                className="w-full"
                disabled={saving}
                onClick={() => void handleSaveAndTest()}
              >
                <Zap className="size-3.5" />
                {t('imShell.external.saveAndTestWake', 'Save & Test')}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
