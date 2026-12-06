import React from 'react'
import { Ban, Flag, UserMinus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { CoseatSocialPeer } from '../../../../shared/external-agents/coseat-social-types'
import { ImUserAvatar } from '../ImUserAvatar'
import type { ReportAbuseTarget } from './ReportAbuseDialog'

export function CloudDmInspectorBody({
  conversationId,
  peer,
  onCreateGroupWithFriend,
  onRemoveFriend,
  onBlockUser,
  onReportTarget
}: {
  conversationId: string
  peer: CoseatSocialPeer
  onCreateGroupWithFriend: (friendUserId: string) => void
  onRemoveFriend: (userId: string) => Promise<void>
  onBlockUser: (userId: string) => Promise<void>
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <ImUserAvatar displayName={peer.displayName} avatarUrl={peer.avatarUrl} size="md" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">{peer.displayName}</div>
          <div className="truncate font-mono text-2xs text-muted-foreground">ID: {peer.handle}</div>
          {peer.statusText ? (
            <div className="mt-0.5 truncate text-2xs text-muted-foreground">{peer.statusText}</div>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full justify-start"
          onClick={() => onCreateGroupWithFriend(peer.id)}
        >
          <Users className="size-3.5" />
          {t('imShell.social.startCollabGroup', 'Create Collaborative Group')}
        </Button>
        <Button
          type="button"
          variant="ghost-destructive"
          size="sm"
          className="w-full justify-start"
          onClick={() =>
            void onRemoveFriend(peer.id).then(() =>
              toast.success(t('imShell.social.friendRemoved', 'Friend removed'))
            )
          }
        >
          <UserMinus className="size-3.5" />
          {t('imShell.social.removeFriend', 'Remove Friend')}
        </Button>
        <Button
          type="button"
          variant="ghost-destructive"
          size="sm"
          className="w-full justify-start"
          onClick={() =>
            void onBlockUser(peer.id).then(() =>
              toast.success(t('imShell.social.userBlocked', 'User blocked'))
            )
          }
        >
          <Ban className="size-3.5" />
          {t('imShell.social.blockUser', 'Block User')}
        </Button>
        <Button
          type="button"
          variant="ghost-destructive"
          size="sm"
          className="w-full justify-start"
          onClick={() =>
            onReportTarget({
              targetType: 'user',
              targetId: peer.id,
              conversationId,
              label: `${peer.displayName} (@${peer.handle})`
            })
          }
        >
          <Flag className="size-3.5" />
          {t('imShell.social.reportUser', 'Report User')}
        </Button>
      </div>
    </div>
  )
}
