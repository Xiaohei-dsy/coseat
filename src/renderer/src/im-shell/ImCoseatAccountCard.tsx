import React, { useEffect, useState } from 'react'
import { Cloud, Loader2, LogIn, LogOut, RefreshCw, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { CoseatCloudAccountStatus } from '../../../shared/external-agents/coseat-cloud-auth-types'
import {
  getCachedCloudAccount,
  getCloudAccount,
  onCloudAccountChanged,
  prefetchCloudAccountIfStale,
  signInCloudAccount,
  signOutCloudAccount
} from './external-bots/use-external-bots'
import { ImSettingsCard } from './settings/ImSettingsCard'

export function ImCoseatAccountCard({
  variant = 'compact',
  onAccountChanged
}: {
  variant?: 'compact' | 'card'
  onAccountChanged?: (status: CoseatCloudAccountStatus) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [account, setAccount] = useState<CoseatCloudAccountStatus | null>(() =>
    getCachedCloudAccount()
  )
  const [loading, setLoading] = useState(() => getCachedCloudAccount() === null)
  const [signingIn, setSigningIn] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const unsubscribe = onCloudAccountChanged((next) => {
      setAccount(next)
      setLoading(false)
    })
    const staleMs = variant === 'card' ? 0 : 30_000
    void prefetchCloudAccountIfStale(staleMs)
      .catch(() => undefined)
      .then(() => {
        setLoading(false)
      })
    return unsubscribe
  }, [variant])

  const handleSignIn = async () => {
    setSigningIn(true)
    try {
      const next = await signInCloudAccount()
      setAccount(next)
      onAccountChanged?.(next)
      toast.success(t('imShell.cloudAccount.signedInToast', 'Signed in to Coseat'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSigningIn(false)
  }

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      const next = await signOutCloudAccount()
      setAccount(next)
      onAccountChanged?.(next)
      toast.success(t('imShell.cloudAccount.signedOutToast', 'Signed out of Coseat'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSigningOut(false)
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const next = await getCloudAccount(true)
      setAccount(next)
      onAccountChanged?.(next)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setRefreshing(false)
  }

  const signedIn = Boolean(account?.signedIn && account.user)
  const quota = account?.quota ?? null
  const quotaRatio =
    quota && quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0
  const busy = signingIn || signingOut || refreshing

  if (variant === 'compact') {
    return (
      <div className="space-y-2 rounded-xl border border-border/75 bg-muted/35 px-2.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-lg',
                signedIn ? 'bg-status-success/15 text-status-success' : 'bg-primary/15 text-primary'
              )}
            >
              <Cloud className="size-3.5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-foreground">
                {signedIn
                  ? account?.user?.displayName || account?.user?.email
                  : t('imShell.cloudAccount.title', 'Coseat Cloud')}
              </div>
              <div className="truncate text-2xs tabular-nums text-muted-foreground">
                {loading
                  ? t('imShell.settings.loading', 'Loading settings…')
                  : signedIn && quota
                    ? t(
                        'imShell.cloudAccount.quotaCompact',
                        'Free routing: {{remaining}}/{{limit}} left today',
                        { remaining: quota.remaining, limit: quota.limit }
                      )
                    : signedIn
                      ? account?.user?.email
                      : t(
                          'imShell.cloudAccount.signedOutHintCompact',
                          'Sign in for free built-in Smart Routing'
                        )}
              </div>
            </div>
          </div>

          {signedIn ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={busy}
              aria-label={t('imShell.cloudAccount.signOut', 'Sign out')}
              onClick={() => void handleSignOut()}
            >
              {signingOut ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <LogOut className="size-3.5" />
              )}
            </Button>
          ) : (
            <Button
              type="button"
              size="xs"
              disabled={busy || loading}
              onClick={() => void handleSignIn()}
            >
              {signingIn ? (
                <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
              ) : (
                <LogIn className="size-3" />
              )}
              {t('imShell.cloudAccount.signIn', 'Sign in')}
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <ImSettingsCard
      title={t('imShell.cloudAccount.cardTitle', 'Coseat Account (Free Hosted Smart Routing)')}
      description={t(
        'imShell.cloudAccount.cardDesc',
        'Sign in with GitHub or email to enable built-in Smart Routing with free daily quota.'
      )}
      headerAction={
        signedIn ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => void handleRefresh()}
            >
              <RefreshCw
                className={cn('size-3.5', refreshing && 'animate-spin motion-reduce:animate-none')}
              />
              {t('imShell.cloudAccount.refresh', 'Refresh')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => void handleSignOut()}
            >
              {signingOut ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <LogOut className="size-3.5" />
              )}
              {t('imShell.cloudAccount.signOut', 'Sign out')}
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="xs"
            disabled={busy || loading}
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
        )
      }
    >
      <div className="space-y-3 p-4">
        {signedIn && account?.user ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/75 bg-muted/35 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-status-success"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {account.user.displayName}
                  </div>
                  <div className="truncate text-2xs text-muted-foreground">
                    {account.user.email}
                  </div>
                </div>
              </div>
              {quota ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-2xs font-medium tabular-nums text-primary">
                  <Sparkles className="size-3" />
                  {t(
                    'imShell.cloudAccount.quotaRemainingBadge',
                    '{{remaining}} / {{limit}} left today',
                    { remaining: quota.remaining, limit: quota.limit }
                  )}
                </span>
              ) : null}
            </div>

            {quota ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${quotaRatio}%` }}
                />
              </div>
            ) : null}

            {account.announcementText ? (
              <p className="rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1.5 text-2xs text-muted-foreground">
                {account.announcementText}
              </p>
            ) : null}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/75 bg-muted/35 px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-xs font-medium text-foreground">
                {t('imShell.cloudAccount.notSignedInTitle', 'Not signed in')}
              </div>
              <div className="text-2xs text-muted-foreground">
                {account?.lastError ||
                  t(
                    'imShell.cloudAccount.notSignedInDesc',
                    'Sign in via browser to enable built-in Smart Routing immediately.'
                  )}
              </div>
            </div>
          </div>
        )}
      </div>
    </ImSettingsCard>
  )
}
