import React, { useState } from 'react'
import {
  Check,
  ChevronRight,
  Cloud,
  Copy,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  QrCode,
  SmilePlus,
  Sparkles,
  Users,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import {
  MAX_COSEAT_STATUS_TEXT_LENGTH,
  type CoseatCloudAccountStatus
} from '../../../shared/external-agents/coseat-cloud-auth-types'
import { openSmartRouterSettings } from './external-bots/smart-router-setup-guide'
import {
  signInCloudAccount,
  signOutCloudAccount,
  updateCloudProfile
} from './external-bots/use-external-bots'
import { ImMyProfileEditView } from './ImMyProfileEditView'
import { ImMyProfileQrView } from './ImMyProfileQrView'
import { ImUserAvatar } from './ImUserAvatar'

type PopoverView = 'main' | 'edit' | 'qr'

export function ImMyProfilePopover({
  account,
  loading,
  onClose
}: {
  account: CoseatCloudAccountStatus | null
  loading: boolean
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()

  const signedIn = Boolean(account?.signedIn && account.user)
  const user = signedIn ? account!.user! : null
  const quota = signedIn ? (account?.quota ?? null) : null

  const [view, setView] = useState<PopoverView>('main')
  const [signingIn, setSigningIn] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [copiedId, setCopiedId] = useState(false)

  const [editingStatus, setEditingStatus] = useState(false)
  const [draftStatus, setDraftStatus] = useState('')
  const [savingStatus, setSavingStatus] = useState(false)

  const presetStatuses = [
    t('imShell.profile.statusWorking', 'Working'),
    t('imShell.profile.statusFocus', 'In focus'),
    t('imShell.profile.statusBusy', 'Busy'),
    t('imShell.profile.statusAway', 'Away')
  ]

  const handleSignIn = async () => {
    setSigningIn(true)
    try {
      await signInCloudAccount()
      toast.success(t('imShell.cloudAccount.signedInToast', 'Signed in to Coseat'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSigningIn(false)
  }

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await signOutCloudAccount()
      setView('main')
      setEditingStatus(false)
      toast.success(t('imShell.cloudAccount.signedOutToast', 'Signed out of Coseat'))
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSigningOut(false)
  }

  const handleCopyId = () => {
    const value = user?.handle.trim() || user?.id
    if (!value) {
      return
    }
    const write = async () => {
      if (typeof window !== 'undefined' && window.api?.ui?.writeClipboardText) {
        await window.api.ui.writeClipboardText(value)
        return
      }
      await navigator.clipboard.writeText(value)
    }
    void write()
      .then(() => {
        setCopiedId(true)
        toast.success(t('imShell.profile.idCopied', 'Coseat ID copied'))
        window.setTimeout(() => setCopiedId(false), 1800)
      })
      .catch(() => toast.error(t('imShell.external.copyFailed', 'Could not copy to clipboard')))
  }

  const commitStatus = async (nextStatus: string) => {
    const trimmed = nextStatus.trim().slice(0, MAX_COSEAT_STATUS_TEXT_LENGTH)
    if (trimmed === (user?.statusText ?? '')) {
      setEditingStatus(false)
      return
    }
    setSavingStatus(true)
    try {
      await updateCloudProfile({ statusText: trimmed })
      setDraftStatus(trimmed)
      setEditingStatus(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSavingStatus(false)
  }

  // Signed-out focused sign-in prompt card (no QR, no local profile editor, no space stats).
  if (!signedIn || !user) {
    return (
      <div className="p-4 space-y-3.5" data-slot="im-profile-signed-out">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground shadow-xs ring-1 ring-border/70">
            <Cloud aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-[-0.015em] text-foreground">
              {t('imShell.profile.signInTitle', 'Sign in to Coseat')}
            </div>
            <div className="text-2xs text-muted-foreground">
              {t('imShell.profile.signInSubtitle', 'Unlock your Coseat cloud identity')}
            </div>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs text-muted-foreground">
          <li className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-foreground/70" />
            <span>
              {t('imShell.profile.perkSmartRouting', 'Free daily built-in Smart Routing quota')}
            </span>
          </li>
          <li className="flex items-center gap-2">
            <QrCode aria-hidden="true" className="size-3.5 shrink-0 text-foreground/70" />
            <span>{t('imShell.profile.perkQrCard', 'Unique Coseat ID and QR profile card')}</span>
          </li>
          <li className="flex items-center gap-2">
            <Users aria-hidden="true" className="size-3.5 shrink-0 text-foreground/70" />
            <span>
              {t(
                'imShell.profile.perkSocialSoon',
                'Add friends, 1-on-1 chats & multi-user AI groups'
              )}
            </span>
          </li>
        </ul>

        {account?.lastError ? (
          <p className="rounded-lg bg-destructive/10 px-2.5 py-1.5 text-2xs leading-relaxed text-destructive">
            {account.lastError}
          </p>
        ) : null}

        <Button
          type="button"
          size="sm"
          className="w-full"
          disabled={signingIn || loading}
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

  if (view === 'qr') {
    return <ImMyProfileQrView user={user} onBack={() => setView('main')} />
  }

  if (view === 'edit') {
    return <ImMyProfileEditView user={user} onBack={() => setView('main')} />
  }

  const remainingRatio =
    quota && quota.limit > 0
      ? Math.max(0, Math.min(100, Math.round((quota.remaining / quota.limit) * 100)))
      : 0

  return (
    <div data-slot="im-profile-signed-in">
      {/* Section 1: Unified identity header + borderless status strip */}
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <ImUserAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} size="md" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold tracking-[-0.015em] text-foreground">
              {user.displayName}
            </div>
            {user.handle ? (
              <button
                type="button"
                onClick={handleCopyId}
                title={t('imShell.profile.copyIdHint', 'Copy Coseat ID')}
                className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded px-1 py-0.5 -ml-1 font-mono text-2xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate">ID: {user.handle}</span>
                {copiedId ? (
                  <Check aria-hidden="true" className="size-2.5 shrink-0 text-status-success" />
                ) : (
                  <Copy aria-hidden="true" className="size-2.5 shrink-0 opacity-70" />
                )}
              </button>
            ) : user.email ? (
              <div className="mt-0.5 truncate text-2xs text-muted-foreground">{user.email}</div>
            ) : null}
          </div>

          <Button
            type="button"
            variant="ghost-muted"
            size="icon-sm"
            aria-label={t('imShell.profile.qrTitle', 'My QR Card')}
            onClick={() => setView('qr')}
          >
            <QrCode className="size-4" />
          </Button>
        </div>

        {editingStatus ? (
          <div className="space-y-2 rounded-lg bg-muted/50 p-2">
            <div className="flex items-center gap-1.5">
              <Input
                name="im-profile-status"
                autoComplete="off"
                autoFocus
                disabled={savingStatus}
                aria-label={t('imShell.profile.addStatus', 'Set a status…')}
                value={draftStatus}
                onChange={(event) => setDraftStatus(event.target.value)}
                placeholder={t('imShell.profile.addStatus', 'Set a status…')}
                density="compact"
                maxLength={MAX_COSEAT_STATUS_TEXT_LENGTH}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void commitStatus(draftStatus)
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    setEditingStatus(false)
                  }
                }}
              />
              <Button
                type="button"
                size="xs"
                disabled={savingStatus}
                onClick={() => void commitStatus(draftStatus)}
              >
                {savingStatus ? (
                  <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
                ) : (
                  t('imShell.groups.save', 'Save')
                )}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1">
              {presetStatuses.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={savingStatus}
                  onClick={() => void commitStatus(preset)}
                  className="rounded-md bg-background/80 px-2 py-0.5 text-2xs text-foreground ring-1 ring-border/60 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {preset}
                </button>
              ))}
              {user.statusText ? (
                <button
                  type="button"
                  disabled={savingStatus}
                  onClick={() => void commitStatus('')}
                  className="inline-flex items-center gap-0.5 rounded-md bg-background/80 px-2 py-0.5 text-2xs text-muted-foreground ring-1 ring-border/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-2.5" />
                  {t('imShell.profile.clearStatus', 'Clear')}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftStatus(user.statusText)
              setEditingStatus(true)
            }}
            className="flex w-full items-center gap-2 rounded-lg bg-muted/45 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/75 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SmilePlus className="size-3.5 shrink-0 opacity-75" />
            <span className="truncate">
              {user.statusText || t('imShell.profile.addStatus', 'Set a status…')}
            </span>
          </button>
        )}
      </div>

      {/* Section 2: Slim borderless free smart-routing quota strip */}
      {quota ? (
        <div className="border-t border-border/60">
          <button
            type="button"
            onClick={() => {
              onClose()
              openSmartRouterSettings()
            }}
            className="group block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2 text-2xs">
              <span className="text-muted-foreground">
                {t('imShell.profile.smartRoutingQuotaLabel', 'Free Smart Routing')}
              </span>
              <span className="inline-flex items-center gap-1 font-medium tabular-nums text-foreground">
                {t('imShell.profile.smartRoutingQuotaValue', '{{remaining}} / {{limit}} left', {
                  remaining: quota.remaining,
                  limit: quota.limit
                })}
                <ChevronRight
                  aria-hidden="true"
                  className="size-3 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                />
              </span>
            </div>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-foreground/70 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${remainingRatio}%` }}
              />
            </div>
          </button>
        </div>
      ) : null}

      {/* Section 3: Native menu-style footer actions */}
      <div className="border-t border-border/60 p-1.5 space-y-0.5">
        <button
          type="button"
          onClick={() => setView('edit')}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil aria-hidden="true" className="size-3.5 text-muted-foreground" />
          <span>{t('imShell.profile.editTitle', 'Edit profile')}</span>
        </button>

        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {signingOut ? (
            <Loader2
              aria-hidden="true"
              className="size-3.5 animate-spin motion-reduce:animate-none"
            />
          ) : (
            <LogOut aria-hidden="true" className="size-3.5" />
          )}
          <span>{t('imShell.cloudAccount.signOut', 'Sign out')}</span>
        </button>
      </div>
    </div>
  )
}
