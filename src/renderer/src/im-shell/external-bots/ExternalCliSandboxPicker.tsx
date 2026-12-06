import React from 'react'
import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  remoteCliSandboxCapability,
  type ExternalCliSandboxMode
} from '../../../../shared/external-agents/external-agent-types'

type SandboxOption = {
  id: ExternalCliSandboxMode
  title: string
  badge: string
  desc: string
  tone: 'success' | 'neutral' | 'danger'
}

export function ExternalCliSandboxPicker({
  platform,
  value,
  onChange
}: {
  platform: string
  value: ExternalCliSandboxMode
  onChange: (next: ExternalCliSandboxMode) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const capability = remoteCliSandboxCapability(platform)

  if (capability === 'none') {
    return null
  }

  if (capability === 'advisory') {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-status-warning-border bg-status-warning-background px-3 py-2 text-2xs text-foreground">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-warning" />
        <div className="min-w-0 space-y-0.5 leading-relaxed">
          <div className="font-medium">
            {t('imShell.external.sandboxAdvisoryTitle', 'Remote host isolation notice')}
          </div>
          <p className="text-muted-foreground">
            {t(
              'imShell.external.sandboxAdvisoryDesc',
              'This CLI does not expose a unified sandbox flag. The setup command isolates the working directory to ~/.coseat-bridge/workspace; review local CLI permissions (e.g. opencode.json) on the remote machine.'
            )}
          </p>
        </div>
      </div>
    )
  }

  const options: readonly SandboxOption[] = [
    {
      id: 'read-only',
      title: t('imShell.external.sandboxReadOnlyTitle', 'Chat & group workspace only'),
      badge: t('imShell.external.sandboxRecommendedBadge', 'Recommended'),
      desc: t(
        'imShell.external.sandboxReadOnlyDesc',
        'Remote machine stays read-only; chat and group shared/project workspace tools work normally.'
      ),
      tone: 'success'
    },
    {
      id: 'workspace-write',
      title: t('imShell.external.sandboxWorkspaceWriteTitle', 'Isolated folder writable'),
      badge: t('imShell.external.sandboxScopedBadge', 'Scoped'),
      desc: t(
        'imShell.external.sandboxWorkspaceWriteDesc',
        'Can write only inside ~/.coseat-bridge/workspace; other directories and system processes stay protected.'
      ),
      tone: 'neutral'
    },
    {
      id: 'danger-full-access',
      title: t('imShell.external.sandboxFullAccessTitle', 'Full local host access'),
      badge: t('imShell.external.sandboxHighRiskBadge', 'High risk'),
      desc: t(
        'imShell.external.sandboxFullAccessDesc',
        'Allows arbitrary local shell commands and system file access on the remote host.'
      ),
      tone: 'danger'
    }
  ]

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 text-2xs font-medium text-foreground">
          <ShieldCheck className="size-3.5 text-muted-foreground" />
          {t('imShell.external.sandboxModeLabel', 'Remote host security mode')}
        </span>
        <span className="text-2xs text-muted-foreground">
          {t(
            'imShell.external.sandboxModeHint',
            'Controls access on the remote computer (group workspace tools still work)'
          )}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={t('imShell.external.sandboxModeLabel', 'Remote host security mode')}
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-3"
      >
        {options.map((option) => {
          const selected = value === option.id
          const badgeClass =
            option.tone === 'success'
              ? 'border-status-success-border bg-status-success-background text-status-success'
              : option.tone === 'danger'
                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                : 'border-border/80 bg-muted/60 text-muted-foreground'

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.id)}
              className={cn(
                'flex flex-col items-start gap-1 rounded-xl border px-2.5 py-2 text-left transition-[transform,border-color,background-color] duration-100 ease-out active:scale-[0.985] motion-reduce:transform-none motion-reduce:transition-none',
                selected
                  ? option.tone === 'danger'
                    ? 'border-destructive/60 bg-destructive/10 shadow-xs'
                    : 'border-foreground/40 bg-accent/70 shadow-xs'
                  : 'border-border/80 bg-background hover:bg-muted/40'
              )}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="text-2xs font-semibold text-foreground">{option.title}</span>
                <span
                  className={cn(
                    'shrink-0 rounded-full border px-1.5 py-0.5 text-2xs font-medium leading-none',
                    badgeClass
                  )}
                >
                  {option.badge}
                </span>
              </div>
              <span className="text-2xs leading-snug text-muted-foreground">{option.desc}</span>
            </button>
          )
        })}
      </div>

      {value === 'danger-full-access' ? (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-2xs text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span className="leading-relaxed">
            {t(
              'imShell.external.sandboxFullAccessWarning',
              'Only use on your own devices. Do not choose this when pairing a friend or colleague computer, as it allows arbitrary local commands.'
            )}
          </span>
        </div>
      ) : null}
    </div>
  )
}
