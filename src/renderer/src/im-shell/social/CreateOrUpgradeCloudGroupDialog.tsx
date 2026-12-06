import React, { useState } from 'react'
import { Check, ShieldCheck, Sparkles, Users } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type {
  CoseatSocialAccessPolicy,
  CoseatSocialConversation,
  CoseatSocialPeer
} from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { ImUserAvatar } from '../ImUserAvatar'

const EMPTY_FRIEND_IDS: readonly string[] = []

type CreateOrUpgradeCloudGroupDialogProps = {
  open: boolean
  upgradeFromLocalGroup?: BotGroup | null
  initialFriendIds?: readonly string[]
  friends: readonly CoseatSocialPeer[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  onOpenChange: (open: boolean) => void
  onCreateGroup: (input: {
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
    upgradeFromLocalGroupId?: string
  }) => Promise<CoseatSocialConversation>
  onCreated: (conversation: CoseatSocialConversation) => void
}

export function CreateOrUpgradeCloudGroupDialog(
  props: CreateOrUpgradeCloudGroupDialogProps
): React.JSX.Element {
  const formKey = `${props.upgradeFromLocalGroup?.id ?? 'new'}:${(props.initialFriendIds ?? EMPTY_FRIEND_IDS).join(',')}`
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open ? <CreateOrUpgradeCloudGroupForm key={formKey} {...props} /> : null}
    </Dialog>
  )
}

function CreateOrUpgradeCloudGroupForm({
  upgradeFromLocalGroup = null,
  initialFriendIds = EMPTY_FRIEND_IDS,
  friends,
  bots,
  externalAgents,
  onOpenChange,
  onCreateGroup,
  onCreated
}: CreateOrUpgradeCloudGroupDialogProps): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState(() => upgradeFromLocalGroup?.name ?? '')
  const [selectedFriends, setSelectedFriends] = useState<Set<string>>(
    () => new Set(initialFriendIds)
  )
  const [selectedLocalBotIds, setSelectedLocalBotIds] = useState<Set<string>>(
    () => new Set(upgradeFromLocalGroup?.members.map((m) => m.botId) ?? [])
  )
  const [selectedExternalIds, setSelectedExternalIds] = useState<Set<string>>(
    () => new Set((upgradeFromLocalGroup?.externalMembers ?? []).map((m) => m.externalAgentId))
  )
  const [submitting, setSubmitting] = useState(false)

  const toggleInSet = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) => {
    setter((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      return
    }
    if (selectedFriends.size === 0) {
      toast.error(
        t('imShell.social.selectAtLeastOneFriend', 'Select at least one friend to invite.')
      )
      return
    }
    setSubmitting(true)
    try {
      const assistants: {
        sourceKind: 'local' | 'external'
        localSourceId: string
        displayName: string
        avatarUrl?: string | null
        agentType?: string
        policy?: CoseatSocialAccessPolicy
      }[] = []
      for (const bot of bots) {
        if (selectedLocalBotIds.has(bot.id)) {
          assistants.push({
            sourceKind: 'local',
            localSourceId: bot.id,
            displayName: bot.name,
            avatarUrl: bot.avatar ?? null,
            agentType: bot.agent,
            policy: 'owner_only'
          })
        }
      }
      for (const ext of externalAgents) {
        if (selectedExternalIds.has(ext.id)) {
          assistants.push({
            sourceKind: 'external',
            localSourceId: ext.id,
            displayName: ext.name,
            avatarUrl: ext.avatar,
            agentType: ext.platform,
            policy: 'owner_only'
          })
        }
      }

      const conversation = await onCreateGroup({
        name: trimmedName,
        memberUserIds: [...selectedFriends],
        assistants,
        ...(upgradeFromLocalGroup ? { upgradeFromLocalGroupId: upgradeFromLocalGroup.id } : {})
      })
      toast.success(
        upgradeFromLocalGroup
          ? t('imShell.social.groupUpgraded', 'Upgraded to cloud collaborative group')
          : t('imShell.social.groupCreated', 'Collaborative group created')
      )
      onCreated(conversation)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create group')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-lg">
      <form onSubmit={(e) => void handleSubmit(e)}>
        <DialogHeader>
          <DialogTitle>
            <span className="flex items-center gap-2">
              {upgradeFromLocalGroup ? (
                <Sparkles className="size-4 text-primary" />
              ) : (
                <Users className="size-4 text-primary" />
              )}
              {upgradeFromLocalGroup
                ? t('imShell.social.upgradeGroupTitle', 'Upgrade to Cloud Collaborative Group')
                : t('imShell.social.newCollabGroupTitle', 'New Cloud Collaborative Group')}
            </span>
          </DialogTitle>
          <DialogDescription>
            {upgradeFromLocalGroup
              ? t(
                  'imShell.social.upgradeGroupDesc',
                  'Invite friends into this workspace without uploading local history.'
                )
              : t(
                  'imShell.social.newCollabGroupDesc',
                  'Collaborate in real time with friends and your AI assistants.'
                )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-3">
          {upgradeFromLocalGroup ? (
            <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/6 px-3 py-2.5 text-2xs leading-relaxed text-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              <div>
                {t(
                  'imShell.social.upgradePrivacyNotice',
                  'Past local messages stay strictly on this computer above a divider and are never uploaded. Assistants start a fresh isolated session so old local context cannot leak to friends.'
                )}
              </div>
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              {t('imShell.social.groupNameLabel', 'Group Name')}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
              placeholder={t('imShell.social.groupNamePlaceholder', 'e.g. Product Launch Squad')}
              className="h-9"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-foreground">
              {t('imShell.social.inviteFriendsLabel', 'Invite Friends')} ({selectedFriends.size})
            </div>
            {friends.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-2xs text-muted-foreground">
                {t(
                  'imShell.social.noFriendsYet',
                  'Add a friend first before creating a cloud group.'
                )}
              </p>
            ) : (
              <div className="scrollbar-sleek max-h-36 space-y-1 overflow-y-auto rounded-xl border border-border/70 p-1.5">
                {friends.map((friend) => {
                  const checked = selectedFriends.has(friend.id)
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() => toggleInSet(setSelectedFriends, friend.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                        checked ? 'bg-primary/10 text-foreground' : 'hover:bg-muted/60'
                      }`}
                    >
                      <ImUserAvatar
                        displayName={friend.displayName}
                        avatarUrl={friend.avatarUrl}
                        size="sm"
                        className="size-7 rounded-lg"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {friend.displayName}
                      </span>
                      <span className="font-mono text-2xs text-muted-foreground">
                        @{friend.handle}
                      </span>
                      {checked ? <Check className="size-3.5 text-primary" /> : null}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {bots.length > 0 || externalAgents.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <span>
                  {t(
                    'imShell.social.bringAssistantsLabel',
                    'Bring My Assistants (default: Owner only)'
                  )}
                </span>
              </div>
              <div className="scrollbar-sleek max-h-32 space-y-1 overflow-y-auto rounded-xl border border-border/70 p-1.5">
                {bots.map((bot) => {
                  const checked = selectedLocalBotIds.has(bot.id)
                  return (
                    <button
                      key={bot.id}
                      type="button"
                      onClick={() => toggleInSet(setSelectedLocalBotIds, bot.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        checked ? 'bg-primary/10 text-foreground' : 'hover:bg-muted/60'
                      }`}
                    >
                      <span className="truncate">
                        {bot.name}{' '}
                        <span className="text-2xs text-muted-foreground">({bot.agent})</span>
                      </span>
                      {checked ? <Check className="size-3.5 text-primary" /> : null}
                    </button>
                  )
                })}
                {externalAgents.map((agent) => {
                  const checked = selectedExternalIds.has(agent.id)
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => toggleInSet(setSelectedExternalIds, agent.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        checked ? 'bg-primary/10 text-foreground' : 'hover:bg-muted/60'
                      }`}
                    >
                      <span className="truncate">
                        {agent.name}{' '}
                        <span className="text-2xs text-muted-foreground">({agent.platform})</span>
                      </span>
                      {checked ? <Check className="size-3.5 text-primary" /> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={submitting || !name.trim() || selectedFriends.size === 0}
          >
            {submitting
              ? t('imShell.social.creating', 'Creating…')
              : upgradeFromLocalGroup
                ? t('imShell.social.confirmUpgrade', 'Upgrade & Invite')
                : t('imShell.social.confirmCreateGroup', 'Create Group')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
