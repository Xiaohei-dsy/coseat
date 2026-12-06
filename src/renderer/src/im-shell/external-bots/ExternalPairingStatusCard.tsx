import React, { useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, Copy, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { formatExternalPlatformName } from '../../../../shared/external-agents/external-agent-presets'
import type {
  ExternalAgentRecord,
  ExternalPairingCode
} from '../../../../shared/external-agents/external-agent-types'

async function writeTextToClipboard(text: string): Promise<void> {
  if (typeof window !== 'undefined' && window.api?.ui?.writeClipboardText) {
    await window.api.ui.writeClipboardText(text)
    return
  }
  await navigator.clipboard.writeText(text)
}

export function ExternalPairingStatusCard({
  pairing,
  pairedAgent,
  onRetryRelay,
  onDone
}: {
  pairing: ExternalPairingCode
  pairedAgent: ExternalAgentRecord | null
  onRetryRelay?: () => void
  onDone: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const [promptVisible, setPromptVisible] = useState(true)

  const platformLabel = formatExternalPlatformName(pairing.platform)
  const isLoopbackOnly = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::|\/|$)/i.test(
    pairing.installUrl
  )

  const handleCopyPrompt = async () => {
    try {
      await writeTextToClipboard(pairing.setupPrompt)
      setCopied(true)
      toast.success(t('imShell.external.copiedPrompt', 'Setup prompt copied'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('imShell.external.copyFailed', 'Could not copy to clipboard'))
    }
  }

  if (pairedAgent) {
    return (
      <div className="space-y-3 rounded-2xl border border-status-success/40 bg-status-success/10 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="size-5 shrink-0 text-status-success" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">
                {t('imShell.external.pairedSuccessTitle', '{{name}} connected!', {
                  name: pairedAgent.name
                })}
              </div>
              <div className="truncate text-2xs text-muted-foreground">
                {t(
                  'imShell.external.pairedSuccessDesc',
                  'Now live in your left roster rail and ready to join group chats.'
                )}
              </div>
            </div>
          </div>
          <Button type="button" variant="default" size="sm" onClick={onDone}>
            {t('imShell.external.pairedDone', 'Done')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border/80 bg-muted/45 p-3.5">
      {isLoopbackOnly ? (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-status-warning/40 bg-status-warning/10 px-3 py-2 text-2xs text-foreground">
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-warning" />
            <span className="leading-relaxed">
              {t(
                'imShell.external.loopbackWarning',
                'Using local-only 127.0.0.1 URL — works for CLI assistants on this computer only. Check your network and retry for cloud or cross-device assistants.'
              )}
            </span>
          </div>
          {onRetryRelay ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="shrink-0"
              onClick={onRetryRelay}
            >
              <RefreshCw className="size-3" />
              {t('imShell.external.relayRetry', 'Retry')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-2xs font-medium text-muted-foreground">
            {t('imShell.external.pairingCodeLabel', 'One-time pairing code (valid 30 min)')}
          </div>
          <div className="font-mono text-lg font-semibold tracking-wider text-foreground">
            {pairing.code}
          </div>
        </div>
        <Button type="button" variant="default" size="sm" onClick={() => void handleCopyPrompt()}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied
            ? t('imShell.external.copied', 'Copied')
            : t('imShell.external.copySetupPrompt', 'Copy setup prompt')}
        </Button>
      </div>

      {promptVisible ? (
        <pre className="select-all whitespace-pre-wrap break-all rounded-xl border border-border/70 bg-background p-2.5 font-mono text-2xs leading-relaxed text-foreground">
          {pairing.setupPrompt}
        </pre>
      ) : null}

      <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/80 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground">
          <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
          <span className="truncate">
            {t('imShell.external.waitingForAgent', 'Waiting for {{platform}} to connect…', {
              platform: platformLabel
            })}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPromptVisible((prev) => !prev)}
          className="shrink-0 text-2xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          {promptVisible
            ? t('imShell.external.hidePrompt', 'Hide prompt')
            : t('imShell.external.showPrompt', 'Show prompt')}
        </button>
      </div>

      <p className="text-2xs leading-relaxed text-muted-foreground">
        {t(
          'imShell.external.waitingPairHint',
          'Paste the prompt into your assistant chat. If it asks for permission to run a command, choose Allow. This card updates automatically once paired.'
        )}
      </p>
    </div>
  )
}
