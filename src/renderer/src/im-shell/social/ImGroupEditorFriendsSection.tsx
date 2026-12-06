import React from 'react'
import { Check, Cloud, Laptop, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { AssistantHubTab } from '../AssistantHubDialog'
import type { Bot } from '../../../../shared/bot-types'
import type {
  CoseatSocialAccessPolicy,
  CoseatSocialConversation,
  CoseatSocialPeer
} from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { ImUserAvatar } from '../ImUserAvatar'

export type UnifiedCloudGroupCreateFn = (input: {
  name: string
  memberUserIds: string[]
  assistants?: {
    sourceKind: 'local' | 'external'
    localSourceId: string
    displayName: string
    avatarUrl?: string | null
    agentType?: string
    policy?: CoseatSocialAccessPolicy
  }[]
}) => Promise<CoseatSocialConversation>

export function buildUnifiedCloudGroupAssistants(
  localBots: readonly Bot[],
  selectedLocalIds: readonly string[],
  externalAgents: readonly ExternalAgentRecord[],
  selectedExternalIds: readonly string[]
) {
  return [
    ...localBots
      .filter((b) => selectedLocalIds.includes(b.id))
      .map((b) => ({
        sourceKind: 'local' as const,
        localSourceId: b.id,
        displayName: b.name,
        avatarUrl: b.avatar ?? null,
        agentType: b.agent,
        policy: 'owner_only' as const
      })),
    ...externalAgents
      .filter((a) => selectedExternalIds.includes(a.id))
      .map((a) => ({
        sourceKind: 'external' as const,
        localSourceId: a.id,
        displayName: a.name,
        avatarUrl: a.avatar,
        agentType: a.platform,
        policy: 'owner_only' as const
      }))
  ]
}

export function ImGroupEditorFriendsSection({
  friends,
  selectedFriendIds,
  onToggleFriend
}: {
  friends: readonly CoseatSocialPeer[]
  selectedFriendIds: readonly string[]
  onToggleFriend: (friendId: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (friends.length === 0) {
    return null
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-2xs font-medium text-muted-foreground">
        <span>
          {t(
            'imShell.social.inviteFriendsOptional',
            'Friends (optional · select to create Cloud Collab Group)'
          )}
        </span>
        {selectedFriendIds.length > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-medium text-primary">
            <Cloud className="size-2.5" />
            {t('imShell.social.cloudGroupMode', 'Cloud Group')}
          </span>
        ) : null}
      </div>

      <div className="scrollbar-sleek flex max-h-36 flex-col gap-1 overflow-y-auto">
        {friends.map((friend) => {
          const active = selectedFriendIds.includes(friend.id)
          return (
            <button
              key={friend.id}
              type="button"
              onClick={() => onToggleFriend(friend.id)}
              className={cn(
                'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.99] motion-reduce:transform-none',
                active
                  ? 'border-primary/40 bg-primary/8'
                  : 'border-border/70 bg-background hover:bg-muted/40'
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <ImUserAvatar
                  displayName={friend.displayName}
                  avatarUrl={friend.avatarUrl}
                  size="sm"
                  className="size-6 rounded-full"
                />
                <span className="truncate text-xs font-medium text-foreground">
                  {friend.displayName}
                </span>
                <span className="truncate font-mono text-2xs text-muted-foreground">
                  @{friend.handle}
                </span>
              </span>
              {active ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
            </button>
          )
        })}
      </div>

      {selectedFriendIds.length > 0 ? (
        <div className="flex items-start gap-1.5 rounded-xl border border-primary/20 bg-primary/5 px-2.5 py-2 text-2xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            {t(
              'imShell.social.unifiedCloudHint',
              'Friends selected — creating a Cloud Collaborative Group. Your assistants default to Owner-only and never expose local folders.'
            )}
          </span>
        </div>
      ) : null}
    </div>
  )
}

export function ImGroupEditorEmptyRoster({
  onOpenAssistantHub
}: {
  onOpenAssistantHub: (tab: AssistantHubTab) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="space-y-2.5 rounded-2xl border border-dashed border-border/80 bg-muted/30 p-5 text-center">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t(
          'imShell.groupEditor.emptyRoster',
          'No assistants yet. Create a local coding assistant or connect a cloud assistant first.'
        )}
      </p>
      <div className="flex items-center justify-center gap-2">
        <Button type="button" size="xs" onClick={() => onOpenAssistantHub('local')}>
          <Laptop className="size-3.5" />
          {t('imShell.groupEditor.addLocalAction', 'Create local assistant')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => onOpenAssistantHub('external')}
        >
          <Cloud className="size-3.5" />
          {t('imShell.groupEditor.addExternalAction', 'Connect cloud assistant')}
        </Button>
      </div>
    </div>
  )
}
