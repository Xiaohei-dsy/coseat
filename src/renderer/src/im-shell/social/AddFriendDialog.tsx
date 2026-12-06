import React, { useRef, useState } from 'react'
import { QrCode, Search, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type {
  CoseatFriendRequest,
  CoseatSocialPeer,
  CoseatUserLookupResult
} from '../../../../shared/external-agents/coseat-social-types'
import { ImUserAvatar } from '../ImUserAvatar'
import { BlockedUsersTab, FriendRequestsTab } from './FriendRequestsAndBlockedTabs'
import { decodeQrFromImageFile } from './qr-image-decoder'

type AddFriendTab = 'search' | 'requests' | 'blocked'

export function AddFriendDialog({
  open,
  initialTab = 'search',
  signedIn,
  meId,
  friendRequests,
  blockedUsers,
  onOpenChange,
  onSignIn,
  onLookupUser,
  onSendFriendRequest,
  onRespondFriendRequest,
  onUnblockUser,
  onOpenDmWithUser
}: {
  open: boolean
  initialTab?: AddFriendTab
  signedIn: boolean
  meId: string | null
  friendRequests: readonly CoseatFriendRequest[]
  blockedUsers: readonly CoseatSocialPeer[]
  onOpenChange: (open: boolean) => void
  onSignIn: () => void
  onLookupUser: (query: string) => Promise<CoseatUserLookupResult>
  onSendFriendRequest: (targetUserId: string, message?: string) => Promise<void>
  onRespondFriendRequest: (requestId: string, action: 'accept' | 'reject') => Promise<unknown>
  onUnblockUser: (targetUserId: string) => Promise<void>
  onOpenDmWithUser: (userId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [selectedTab, setTab] = useState<AddFriendTab | null>(null)
  const tab = selectedTab ?? initialTab
  const [query, setQuery] = useState('')
  const [greeting, setGreeting] = useState('')
  const [searching, setSearching] = useState(false)
  const [lookupResult, setLookupResult] = useState<CoseatUserLookupResult | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null)
  const [dragOverQr, setDragOverQr] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTab(null)
      setLookupError(null)
    }
    onOpenChange(nextOpen)
  }

  const incomingPending = friendRequests.filter(
    (r) => r.status === 'pending' && r.recipientId === meId
  )
  const outgoingPending = friendRequests.filter(
    (r) => r.status === 'pending' && r.requesterId === meId
  )

  const runLookup = async (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      return
    }
    setSearching(true)
    setLookupError(null)
    setLookupResult(null)
    try {
      setLookupResult(await onLookupUser(trimmed))
    } catch (error) {
      setLookupError(
        error instanceof Error ? error.message : t('imShell.social.userNotFound', 'User not found.')
      )
    } finally {
      setSearching(false)
    }
  }

  const handleQrFile = async (file: File) => {
    setLookupError(null)
    const decoded = await decodeQrFromImageFile(file).catch(() => null)
    if (!decoded) {
      setLookupError(
        t('imShell.social.qrDecodeFailed', 'Could not read a valid Coseat QR code from that image.')
      )
      return
    }
    setQuery(decoded)
    await runLookup(decoded)
  }

  const handleSendRequest = async () => {
    if (!lookupResult) {
      return
    }
    setSending(true)
    try {
      await onSendFriendRequest(lookupResult.user.id, greeting.trim())
      toast.success(t('imShell.social.requestSent', 'Friend request sent'))
      setGreeting('')
      await runLookup(query)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to send request')
    } finally {
      setSending(false)
    }
  }

  const handleRespond = async (requestId: string, action: 'accept' | 'reject') => {
    setBusyRequestId(requestId)
    try {
      await onRespondFriendRequest(requestId, action)
      toast.success(
        action === 'accept'
          ? t('imShell.social.requestAccepted', 'Friend added')
          : t('imShell.social.requestRejected', 'Friend request declined')
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Action failed')
    } finally {
      setBusyRequestId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <span className="flex items-center gap-2">
              <UserPlus className="size-4 text-primary" />
              {t('imShell.social.friendsTitle', 'Friends & Requests')}
            </span>
          </DialogTitle>
          <DialogDescription>
            {t(
              'imShell.social.friendsDesc',
              'Add friends by email, Coseat ID, profile link, or QR card image.'
            )}
          </DialogDescription>
        </DialogHeader>

        {!signedIn ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t(
                'imShell.social.signInRequired',
                'Sign in to your Coseat Cloud account to add friends and join cloud collaborative groups. Pure local solo groups continue working offline.'
              )}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onOpenChange(false)
                onSignIn()
              }}
            >
              {t('imShell.account.signIn', 'Sign in to Coseat')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-1 text-xs">
              <button
                type="button"
                onClick={() => setTab('search')}
                className={`flex-1 rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                  tab === 'search'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('imShell.social.tabAddFriend', 'Add Friend')}
              </button>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={`flex-1 rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                  tab === 'requests'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('imShell.social.tabRequests', 'Requests')}
                {incomingPending.length > 0 ? (
                  <span className="ml-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                    {incomingPending.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setTab('blocked')}
                className={`flex-1 rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                  tab === 'blocked'
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('imShell.social.tabBlocked', 'Blocked')} ({blockedUsers.length})
              </button>
            </div>

            {tab === 'search' ? (
              <div className="space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void runLookup(query)
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t(
                      'imShell.social.lookupPlaceholder',
                      'Email, Coseat ID, or coseat.chat/u/...'
                    )}
                    className="h-9"
                  />
                  <Button type="submit" size="sm" disabled={searching || !query.trim()}>
                    <Search className="size-3.5" />
                    {t('common.search', 'Search')}
                  </Button>
                </form>

                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragOverQr(true)
                  }}
                  onDragLeave={() => setDragOverQr(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragOverQr(false)
                    const file = e.dataTransfer.files?.[0]
                    if (file) {
                      void handleQrFile(file)
                    }
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border border-dashed px-3 py-2.5 text-xs transition-colors ${
                    dragOverQr
                      ? 'border-primary bg-primary/8 text-foreground'
                      : 'border-border/80 bg-muted/25 text-muted-foreground'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <QrCode className="size-4 shrink-0" />
                    <span>
                      {t(
                        'imShell.social.qrDropHint',
                        'Drop a friend QR card image here or pick a file'
                      )}
                    </span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) {
                        void handleQrFile(file)
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {t('imShell.social.pickQrImage', 'Choose QR')}
                  </Button>
                </div>

                {lookupError ? (
                  <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {lookupError}
                  </p>
                ) : null}

                {lookupResult ? (
                  <div className="space-y-2.5 rounded-xl border border-border/80 bg-card p-3">
                    <div className="flex items-center gap-2.5">
                      <ImUserAvatar
                        displayName={lookupResult.user.displayName}
                        avatarUrl={lookupResult.user.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-foreground">
                          {lookupResult.user.displayName}
                        </div>
                        <div className="truncate font-mono text-2xs text-muted-foreground">
                          ID: {lookupResult.user.handle}
                        </div>
                      </div>
                    </div>

                    {lookupResult.relation.isSelf ? (
                      <p className="text-2xs text-muted-foreground">
                        {t('imShell.social.cannotAddSelf', 'This is your own account.')}
                      </p>
                    ) : lookupResult.relation.isFriend ? (
                      <Button
                        type="button"
                        size="xs"
                        className="w-full"
                        onClick={() => {
                          onOpenDmWithUser(lookupResult.user.id)
                          onOpenChange(false)
                        }}
                      >
                        {t('imShell.social.openDirectChat', 'Open 1:1 Chat')}
                      </Button>
                    ) : lookupResult.relation.blockedByMe ||
                      lookupResult.relation.blockedByTarget ? (
                      <p className="text-2xs text-destructive">
                        {t('imShell.social.blockedCannotAdd', 'Cannot add due to block settings.')}
                      </p>
                    ) : lookupResult.relation.incomingRequestId ? (
                      <Button
                        type="button"
                        size="xs"
                        className="w-full"
                        onClick={() =>
                          void handleRespond(lookupResult.relation.incomingRequestId!, 'accept')
                        }
                      >
                        {t('imShell.social.acceptExistingRequest', 'Accept Incoming Request')}
                      </Button>
                    ) : lookupResult.relation.hasOutgoingRequest ? (
                      <p className="text-2xs text-muted-foreground">
                        {t('imShell.social.requestPending', 'Friend request already sent.')}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <Input
                          value={greeting}
                          onChange={(e) => setGreeting(e.target.value)}
                          maxLength={120}
                          placeholder={t(
                            'imShell.social.greetingPlaceholder',
                            'Optional greeting (up to 120 chars)'
                          )}
                          className="h-8"
                        />
                        <Button
                          type="button"
                          size="xs"
                          className="w-full"
                          disabled={sending}
                          onClick={() => void handleSendRequest()}
                        >
                          <UserPlus className="size-3.5" />
                          {t('imShell.social.sendRequest', 'Send Friend Request')}
                        </Button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ) : tab === 'requests' ? (
              <FriendRequestsTab
                incomingPending={incomingPending}
                outgoingPending={outgoingPending}
                busyRequestId={busyRequestId}
                onRespond={handleRespond}
              />
            ) : (
              <BlockedUsersTab blockedUsers={blockedUsers} onUnblockUser={onUnblockUser} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
