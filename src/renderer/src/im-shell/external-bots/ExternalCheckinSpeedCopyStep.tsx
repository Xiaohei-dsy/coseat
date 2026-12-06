import React, { useMemo, useState } from 'react'
import { ArrowLeft, Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { formatExternalPlatformAppName } from '../../../../shared/external-agents/external-agent-presets'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from './ExternalAgentAvatar'
import { formatCheckinInterval } from './external-agent-presence'

export type ExternalCheckinSpeedMode = 'realtime' | 'scheduled' | 'paused'

async function writeTextToClipboard(text: string): Promise<void> {
  if (typeof window !== 'undefined' && window.api?.ui?.writeClipboardText) {
    await window.api.ui.writeClipboardText(text)
    return
  }
  await navigator.clipboard.writeText(text)
}

function normalizeGatewayBaseUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim()
  return trimmed ? trimmed.replace(/\/+$/, '') : null
}

function buildSpeedChangePrompt(input: {
  t: Translate
  mode: ExternalCheckinSpeedMode
  intervalMinutes: number
  platform: string
  gatewayBaseUrl: string | null
}): string {
  const root = normalizeGatewayBaseUrl(input.gatewayBaseUrl)
  const checkinEndpoint = root ? `${root}/api/v1/checkin` : '/api/v1/checkin'
  if (input.mode === 'paused') {
    return input.t(
      'imShell.external.speedPromptPaused',
      'Please pause your scheduled group chat check-in task so you stop polling for new messages. After pausing it, call PUT {{endpoint}} with your saved Bearer token and JSON body {"every": 0, "paused": true} so the desktop app shows your paused status.',
      { endpoint: checkinEndpoint }
    )
  }
  if (input.mode === 'realtime') {
    const installHint = root
      ? `${root}/install/${encodeURIComponent(input.platform)}.md`
      : `/install/${encodeURIComponent(input.platform)}.md`
    const wakeEndpoint = root ? `${root}/api/v1/wake` : '/api/v1/wake'
    return input.t(
      'imShell.external.speedPromptRealtime',
      'Please switch our group chat connection to real-time mode (webhook wake-up or SSE event stream). Follow {{installUrl}} and, if you configure a webhook, register it via PUT {{wakeEndpoint}} using your saved Bearer token.',
      { installUrl: installHint, wakeEndpoint }
    )
  }
  const intervalLabel = formatCheckinInterval(input.t, input.intervalMinutes)
  return input.t(
    'imShell.external.speedPromptScheduled',
    'Please update your scheduled group chat check-in interval to every {{interval}}. Once updated, call PUT {{endpoint}} with your saved Bearer token and JSON body {"every": {{minutes}}} so the desktop app reflects the new schedule.',
    {
      interval: intervalLabel,
      endpoint: checkinEndpoint,
      minutes: input.intervalMinutes
    }
  )
}

export function ExternalCheckinSpeedCopyStep({
  agent,
  mode,
  intervalMinutes,
  gatewayBaseUrl,
  onBack
}: {
  agent: ExternalAgentRecord
  mode: ExternalCheckinSpeedMode
  intervalMinutes: number
  gatewayBaseUrl: string | null
  onBack: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const appName = formatExternalPlatformAppName(agent.platform)
  const [copied, setCopied] = useState(false)
  const [showPromptText, setShowPromptText] = useState(false)

  const promptText = useMemo(
    () =>
      buildSpeedChangePrompt({
        t,
        mode,
        intervalMinutes,
        platform: agent.platform,
        gatewayBaseUrl
      }),
    [agent.platform, gatewayBaseUrl, intervalMinutes, mode, t]
  )

  const description = useMemo(() => {
    if (mode === 'paused') {
      return t(
        'imShell.external.speedCopyDescPaused',
        'This pauses {{name}} from checking messages. Send it in the {{app}} app, not here.',
        { name: agent.name, app: appName }
      )
    }
    if (mode === 'realtime') {
      return t(
        'imShell.external.speedCopyDescRealtime',
        'This switches {{name}} to real-time message delivery. Send it in the {{app}} app, not here.',
        { name: agent.name, app: appName }
      )
    }
    return t(
      'imShell.external.speedCopyDescScheduled',
      'This sets {{name}} to check messages every {{interval}}. Send it in the {{app}} app, not here.',
      {
        name: agent.name,
        interval: formatCheckinInterval(t, intervalMinutes),
        app: appName
      }
    )
  }, [agent.name, appName, intervalMinutes, mode, t])

  const handleCopy = async () => {
    try {
      await writeTextToClipboard(promptText)
      setCopied(true)
      toast.success(t('imShell.external.speedCopiedToast', 'Instruction copied'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setShowPromptText(true)
      toast.error(t('imShell.external.copyFailed', 'Could not copy to clipboard'))
    }
  }

  return (
    <div className="relative flex flex-col items-center pt-1">
      <Button
        type="button"
        variant="ghost-muted"
        size="icon-xs"
        aria-label={t('imShell.external.speedBack', 'Back')}
        onClick={onBack}
        className="absolute top-0 left-0"
      >
        <ArrowLeft className="size-4" />
      </Button>

      <div className="flex size-16 items-center justify-center rounded-full bg-muted/70 p-2">
        <ExternalAgentAvatar
          platform={agent.platform}
          avatar={agent.avatar}
          iconSize={32}
          className="size-full border-0 shadow-none"
        />
      </div>

      <DialogTitle className="mt-4 text-center">
        {t('imShell.external.speedCopyTitle', 'Copy this and send to {{name}}', {
          name: agent.name
        })}
      </DialogTitle>

      <DialogDescription className="mt-2 max-w-sm text-center">{description}</DialogDescription>

      <Button
        type="button"
        variant="default"
        size="pill"
        onClick={() => void handleCopy()}
        className="mt-6 w-full"
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied
          ? t('imShell.external.copied', 'Copied')
          : t('imShell.external.speedCopyAction', 'Copy')}
      </Button>

      <button
        type="button"
        onClick={() => setShowPromptText((prev) => !prev)}
        className="mt-3 text-2xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
      >
        {showPromptText
          ? t('imShell.external.hidePrompt', 'Hide prompt')
          : t('imShell.external.showPrompt', 'Show prompt')}
      </button>

      {showPromptText ? (
        <pre className="mt-2.5 w-full select-all whitespace-pre-wrap break-all rounded-xl border border-border/70 bg-muted/40 p-3 font-mono text-2xs leading-relaxed text-foreground">
          {promptText}
        </pre>
      ) : null}
    </div>
  )
}
