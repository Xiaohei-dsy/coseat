import React from 'react'
import { Ban, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  CoseatFriendRequest,
  CoseatSocialPeer
} from '../../../../shared/external-agents/coseat-social-types'
import { ImUserAvatar } from '../ImUserAvatar'

export function FriendRequestsTab({
  incomingPending,
  outgoingPending,
  busyRequestId,
  onRespond
}: {
  incomingPending: readonly CoseatFriendRequest[]
  outgoingPending: readonly CoseatFriendRequest[]
  busyRequestId: string | null
  onRespond: (requestId: string, action: 'accept' | 'reject') => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="scrollbar-sleek max-h-72 space-y-2 overflow-y-auto pr-1">
      {incomingPending.length === 0 && outgoingPending.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          {t('imShell.social.noPendingRequests', 'No pending friend requests.')}
        </p>
      ) : null}
      {incomingPending.map((req) => (
        <div
          key={req.id}
          className="flex items-center gap-2.5 rounded-xl border border-border/70 p-2.5"
        >
          <ImUserAvatar
            displayName={req.requester?.displayName ?? 'User'}
            avatarUrl={req.requester?.avatarUrl ?? null}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-foreground">
              {req.requester?.displayName ?? 'User'}
            </div>
            <div className="truncate text-2xs text-muted-foreground">
              {req.message || `@${req.requester?.handle ?? ''}`}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon-xs"
              variant="outline"
              disabled={busyRequestId === req.id}
              aria-label={t('imShell.social.reject', 'Decline')}
              onClick={() => void onRespond(req.id, 'reject')}
            >
              <X className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              disabled={busyRequestId === req.id}
              aria-label={t('imShell.social.accept', 'Accept')}
              onClick={() => void onRespond(req.id, 'accept')}
            >
              <Check className="size-3.5" />
            </Button>
          </div>
        </div>
      ))}
      {outgoingPending.map((req) => (
        <div
          key={req.id}
          className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-muted/25 p-2.5"
        >
          <ImUserAvatar
            displayName={req.recipient?.displayName ?? 'User'}
            avatarUrl={req.recipient?.avatarUrl ?? null}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-foreground">
              {req.recipient?.displayName ?? 'User'}
            </div>
            <div className="truncate text-2xs text-muted-foreground">
              {t('imShell.social.waitingAcceptance', 'Waiting for acceptance…')}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function BlockedUsersTab({
  blockedUsers,
  onUnblockUser
}: {
  blockedUsers: readonly CoseatSocialPeer[]
  onUnblockUser: (targetUserId: string) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="scrollbar-sleek max-h-72 space-y-2 overflow-y-auto pr-1">
      {blockedUsers.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          {t('imShell.social.noBlockedUsers', 'No blocked users.')}
        </p>
      ) : (
        blockedUsers.map((user) => (
          <div
            key={user.id}
            className="flex items-center gap-2.5 rounded-xl border border-border/70 p-2.5"
          >
            <Ban className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-foreground">{user.displayName}</div>
              <div className="truncate font-mono text-2xs text-muted-foreground">
                @{user.handle}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() =>
                void onUnblockUser(user.id).then(() =>
                  toast.success(t('imShell.social.unblocked', 'User unblocked'))
                )
              }
            >
              {t('imShell.social.unblock', 'Unblock')}
            </Button>
          </div>
        ))
      )}
    </div>
  )
}
