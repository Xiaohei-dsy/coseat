import React, { useState } from 'react'
import { Cloud, Loader2, LogIn, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { signInCloudAccount } from './external-bots/coseat-cloud-account-client'
import { GUEST_MAX_LOCAL_GROUPS } from './guest-access-policy'

export function ImGuestSignInGateDialog({
  open,
  currentGroupCount,
  onOpenChange,
  onSignedIn
}: {
  open: boolean
  currentGroupCount: number
  onOpenChange: (open: boolean) => void
  onSignedIn: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [signingIn, setSigningIn] = useState(false)

  const handleSignIn = async () => {
    setSigningIn(true)
    try {
      const next = await signInCloudAccount()
      if (next.signedIn) {
        toast.success(t('imShell.cloudAccount.signedInToast', 'Signed in to Coseat'))
        onSignedIn()
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setSigningIn(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton data-im-portal="true">
        <DialogHeader>
          <DialogTitle>
            <span className="flex items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Users aria-hidden="true" className="size-3.5" />
              </span>
              {t('imShell.guestGate.groupTitle', 'Sign in to create more groups')}
            </span>
          </DialogTitle>
          <DialogDescription>
            {t(
              'imShell.guestGate.groupDesc',
              'Guest mode includes up to {{limit}} local groups (you currently have {{count}}). Sign in to Coseat for free to unlock unlimited groups.',
              { limit: GUEST_MAX_LOCAL_GROUPS, count: currentGroupCount }
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <ul className="space-y-2 rounded-xl border border-border/75 bg-muted/35 px-3.5 py-3 text-xs text-muted-foreground">
            <li className="flex items-center gap-2">
              <Users aria-hidden="true" className="size-3.5 shrink-0 text-foreground/75" />
              <span>
                {t(
                  'imShell.guestGate.perkUnlimitedGroups',
                  'Unlimited local multi-assistant groups and cloud collaborative groups'
                )}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Cloud aria-hidden="true" className="size-3.5 shrink-0 text-foreground/75" />
              <span>
                {t(
                  'imShell.guestGate.perkExternalAssistants',
                  'Pair remote, cloud, and workflow external assistants'
                )}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-foreground/75" />
              <span>
                {t('imShell.profile.perkSmartRouting', 'Free daily built-in Smart Routing quota')}
              </span>
            </li>
          </ul>

          <div className="flex items-start gap-2 rounded-xl border border-border/60 bg-background/70 px-3 py-2 text-2xs leading-relaxed text-muted-foreground">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 text-status-success"
            />
            <span>
              {t(
                'imShell.guestGate.localPrivacyNote',
                'Your pure local solo group history stays on this machine and will not be uploaded when you sign in.'
              )}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={signingIn}
            onClick={() => onOpenChange(false)}
          >
            {t('imShell.guestGate.later', 'Not now')}
          </Button>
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
