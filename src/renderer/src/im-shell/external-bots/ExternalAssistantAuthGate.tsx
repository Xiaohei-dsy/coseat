import React, { useState } from 'react'
import { Cloud, Globe, Loader2, LogIn, ShieldCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { signInCloudAccount } from './coseat-cloud-account-client'

export function ExternalAssistantAuthGate({
  variant = 'hub',
  onSwitchToLocal,
  onSignedIn
}: {
  variant?: 'hub' | 'settings'
  onSwitchToLocal?: () => void
  onSignedIn?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [signingIn, setSigningIn] = useState(false)

  const handleSignIn = async () => {
    setSigningIn(true)
    try {
      const next = await signInCloudAccount()
      if (next.signedIn) {
        toast.success(t('imShell.cloudAccount.signedInToast', 'Signed in to Coseat'))
        onSignedIn?.()
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setSigningIn(false)
    }
  }

  if (variant === 'settings') {
    return (
      <div
        data-slot="external-assistant-settings-auth-gate"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-muted/35 px-4 py-3.5"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Cloud aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-semibold text-foreground">
              {t('imShell.externalGate.title', 'Sign in to connect external assistants')}
            </div>
            <p className="text-2xs leading-relaxed text-muted-foreground">
              {t(
                'imShell.externalGate.settingsDesc',
                'Sign in to Coseat for free to pair remote, cloud, or workflow assistants and enable the official remote relay.'
              )}
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="xs"
          className="shrink-0"
          disabled={signingIn}
          onClick={() => void handleSignIn()}
        >
          {signingIn ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <LogIn className="size-3.5" />
          )}
          {signingIn
            ? t('imShell.cloudAccount.signingIn', 'Waiting for browser…')
            : t('imShell.cloudAccount.signInAction', 'Sign in with Coseat')}
        </Button>
      </div>
    )
  }

  return (
    <div
      data-slot="external-assistant-auth-gate"
      className="space-y-4 rounded-2xl border border-border/75 bg-muted/25 p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Cloud aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold tracking-[-0.015em] text-foreground">
            {t('imShell.externalGate.title', 'Sign in to connect external assistants')}
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              'imShell.externalGate.description',
              'Pairing cloud, self-hosted, or remote CLI assistants requires a free Coseat account. Local coding assistants remain unlimited without signing in.'
            )}
          </p>
        </div>
      </div>

      <ul className="space-y-2 rounded-xl border border-border/70 bg-background/75 px-3.5 py-3 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <Globe aria-hidden="true" className="size-3.5 shrink-0 text-foreground/75" />
          <span>
            {t(
              'imShell.externalGate.perkRelay',
              'Dedicated encrypted remote relay for cloud, self-hosted, and remote CLI assistants'
            )}
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-foreground/75" />
          <span>
            {t(
              'imShell.externalGate.perkUnlimited',
              'Also unlocks unlimited local groups, free daily Smart Routing, and cloud collaboration'
            )}
          </span>
        </li>
        <li className="flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-status-success" />
          <span>
            {t(
              'imShell.guestGate.localPrivacyNote',
              'Your pure local solo group history stays on this machine and will not be uploaded when you sign in.'
            )}
          </span>
        </li>
      </ul>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onSwitchToLocal ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={signingIn}
            onClick={onSwitchToLocal}
          >
            {t('imShell.externalGate.useLocalInstead', 'Browse local assistants')}
          </Button>
        ) : null}
        <Button type="button" size="sm" disabled={signingIn} onClick={() => void handleSignIn()}>
          {signingIn ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <LogIn className="size-3.5" />
          )}
          {signingIn
            ? t('imShell.cloudAccount.signingIn', 'Waiting for browser…')
            : t('imShell.cloudAccount.signInAction', 'Sign in with Coseat')}
        </Button>
      </div>
    </div>
  )
}
