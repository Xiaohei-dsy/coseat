import React, { useState } from 'react'
import { ChevronDown, ChevronRight, UserPlus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { CoseatSocialPeer } from '../../../../shared/external-agents/coseat-social-types'
import { ImUserAvatar } from '../ImUserAvatar'

export function ImFriendsContactSection({
  friends,
  pendingFriendRequestCount,
  activeFriendUserId,
  onOpenAddFriend,
  onOpenFriendRequests,
  onOpenFriendDm,
  onNewCloudGroup
}: {
  friends: readonly CoseatSocialPeer[]
  pendingFriendRequestCount: number
  activeFriendUserId: string | null
  onOpenAddFriend: () => void
  onOpenFriendRequests?: () => void
  onOpenFriendDm?: (userId: string) => void
  onNewCloudGroup?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [collapsed, setCollapsed] = useState(false)

  return (
    <section data-contact-group="builtin:friends" className="rounded-xl">
      <div className="flex items-center gap-1 rounded-lg px-1.5 py-1 hover:bg-muted/60">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md text-left transition-[transform,color] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate text-xs font-medium text-foreground">
            {t('imShell.contacts.friendsGroup', 'Friends')}
          </span>
          <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
            {friends.length}
          </span>
        </button>

        {pendingFriendRequestCount > 0 && onOpenFriendRequests ? (
          <button
            type="button"
            onClick={onOpenFriendRequests}
            className="inline-flex h-5 shrink-0 items-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground"
          >
            +{pendingFriendRequestCount}
          </button>
        ) : null}

        <button
          type="button"
          aria-label={t('imShell.social.tabAddFriend', 'Add Friend')}
          onClick={onOpenAddFriend}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <UserPlus aria-hidden="true" className="size-3.5" />
        </button>
      </div>

      {!collapsed ? (
        <div className="mt-1 space-y-1.5">
          <div className="flex items-center gap-1.5 px-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="flex-1 justify-center"
              onClick={onOpenAddFriend}
            >
              <UserPlus aria-hidden="true" className="size-3" />
              {t('imShell.social.tabAddFriend', 'Add Friend')}
            </Button>
            {onNewCloudGroup && friends.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="flex-1 justify-center"
                onClick={onNewCloudGroup}
              >
                <Users aria-hidden="true" className="size-3" />
                {t('imShell.social.newCollabShort', 'Collab Group')}
              </Button>
            ) : null}
          </div>
          {friends.length === 0 ? (
            <div className="px-3 py-1.5 text-2xs text-muted-foreground/75">
              {t(
                'imShell.social.emptyFriendsHint',
                'Add a friend to start 1:1 chat or collab groups'
              )}
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5 pl-1">
              {friends.map((friend) => {
                const isActive = activeFriendUserId === friend.id
                return (
                  <li key={friend.id}>
                    <button
                      type="button"
                      data-current={isActive ? 'true' : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => onOpenFriendDm?.(friend.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-[transform,background-color] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                        isActive ? 'bg-accent/90 ring-1 ring-border/70' : 'hover:bg-muted/65'
                      )}
                    >
                      <div className="relative shrink-0">
                        <ImUserAvatar
                          displayName={friend.displayName}
                          avatarUrl={friend.avatarUrl}
                          size="sm"
                          className="size-9 rounded-full border border-border/80 bg-background text-xs shadow-xs"
                        />
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background',
                            friend.online ? 'bg-status-success' : 'bg-muted-foreground/50'
                          )}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium leading-snug text-foreground">
                          {friend.displayName}
                        </div>
                        <div className="truncate text-2xs text-muted-foreground">
                          @{friend.handle} ·{' '}
                          {friend.online
                            ? t('imShell.social.online', 'Online')
                            : t('imShell.social.offline', 'Offline')}
                        </div>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  )
}
