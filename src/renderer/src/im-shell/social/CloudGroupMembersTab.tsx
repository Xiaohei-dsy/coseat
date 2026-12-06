import React, { useMemo, useState } from 'react'
import { Flag, LogOut, Pencil, Plus, Trash2, UserMinus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import type {
  CoseatCollabAssistantPolicyRecord,
  CoseatSocialAccessPolicy,
  CoseatSocialConversation,
  CoseatSocialDelegationPolicy,
  CoseatSocialPeer
} from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { ImUserAvatar } from '../ImUserAvatar'
import { CloudGroupAssistantsSection } from './CloudGroupAssistantsSection'
import type { ReportAbuseTarget } from './ReportAbuseDialog'

export function CloudGroupMembersTab({
  conversation,
  meId,
  friends,
  bots,
  externalAgents,
  assistantPolicies,
  onRenameGroup,
  onInviteMembers,
  onRemoveMember,
  onDisbandGroup,
  onAddAssistant,
  onUpdateAssistantPolicy,
  onRemoveAssistant,
  onReportTarget
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  friends: readonly CoseatSocialPeer[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  assistantPolicies: readonly CoseatCollabAssistantPolicyRecord[]
  onRenameGroup: (conversationId: string, name: string) => Promise<unknown>
  onInviteMembers: (conversationId: string, memberUserIds: string[]) => Promise<unknown>
  onRemoveMember: (conversationId: string, userId: string) => Promise<void>
  onDisbandGroup: (conversationId: string) => Promise<void>
  onAddAssistant: (
    conversationId: string,
    assistant: {
      sourceKind: 'local' | 'external'
      localSourceId: string
      displayName: string
      avatarUrl?: string | null
      agentType?: string
      policy?: CoseatSocialAccessPolicy
    }
  ) => Promise<void>
  onUpdateAssistantPolicy: (input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    roleSummary?: string
    remoteDirectEnabled?: boolean
  }) => Promise<void>
  onRemoveAssistant: (conversationId: string, assistantId: string) => Promise<void>
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [renaming, setRenaming] = useState(false)
  const [nameInput, setNameInput] = useState(conversation.name)
  const [inviteOpen, setInviteOpen] = useState(false)

  const isOwner = Boolean(meId && conversation.ownerUserId === meId)
  const memberIds = useMemo(
    () => new Set(conversation.members.map((m) => m.userId)),
    [conversation.members]
  )
  const invitableFriends = useMemo(
    () => friends.filter((f) => !memberIds.has(f.id)),
    [friends, memberIds]
  )
  const policyByAssistantId = useMemo(
    () =>
      new Map(
        assistantPolicies
          .filter((p) => p.conversationId === conversation.id)
          .map((p) => [p.assistantId, p])
      ),
    [assistantPolicies, conversation.id]
  )

  const handleSaveRename = async () => {
    const trimmed = nameInput.trim()
    if (!trimmed || trimmed === conversation.name) {
      setRenaming(false)
      return
    }
    try {
      await onRenameGroup(conversation.id, trimmed)
      setRenaming(false)
      toast.success(t('imShell.social.groupRenamed', 'Group name updated'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Rename failed')
    }
  }

  return (
    <div className="scrollbar-sleek min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-2xs font-medium text-muted-foreground">
          <span>{t('imShell.social.groupNameLabel', 'Group Name')}</span>
          {isOwner && !renaming && conversation.status === 'active' ? (
            <button
              type="button"
              onClick={() => {
                setNameInput(conversation.name)
                setRenaming(true)
              }}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <Pencil className="size-3" />
              {t('common.edit', 'Edit')}
            </button>
          ) : null}
        </div>
        {renaming ? (
          <div className="flex gap-1.5">
            <Input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={64}
            />
            <Button type="button" size="xs" onClick={() => void handleSaveRename()}>
              {t('common.save', 'Save')}
            </Button>
          </div>
        ) : (
          <div className="font-semibold text-foreground">{conversation.name}</div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-2xs font-medium text-muted-foreground">
            {t('imShell.social.membersHeading', 'Members')} ({conversation.members.length})
          </span>
          {conversation.status === 'active' ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              onClick={() => setInviteOpen((prev) => !prev)}
            >
              <UserPlus className="size-3" />
              {t('imShell.social.invite', 'Invite')}
            </Button>
          ) : null}
        </div>

        {inviteOpen ? (
          <div className="space-y-1 rounded-xl border border-border bg-card p-2">
            {invitableFriends.length === 0 ? (
              <div className="text-2xs text-muted-foreground">
                {t(
                  'imShell.social.noMoreFriendsToInvite',
                  'All your friends are already in this group.'
                )}
              </div>
            ) : (
              invitableFriends.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="truncate">{f.displayName}</span>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      void onInviteMembers(conversation.id, [f.id]).then(() => {
                        toast.success(t('imShell.social.invited', 'Invited'))
                        setInviteOpen(false)
                      })
                    }
                  >
                    <Plus className="size-3" />
                  </Button>
                </div>
              ))
            )}
          </div>
        ) : null}

        <div className="space-y-1.5">
          {conversation.members.map((m) => (
            <div
              key={m.userId}
              className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-muted/50"
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="relative shrink-0">
                  <ImUserAvatar
                    displayName={m.user?.displayName ?? 'Member'}
                    avatarUrl={m.user?.avatarUrl ?? null}
                    size="sm"
                    className="size-7 rounded-full"
                  />
                  <span
                    className={cn(
                      'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
                      m.user?.online ? 'bg-status-success' : 'bg-muted-foreground/40'
                    )}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate font-medium text-foreground">
                    <span className="truncate">{m.user?.displayName ?? 'Member'}</span>
                    {m.role === 'owner' ? (
                      <span className="shrink-0 rounded bg-primary/10 px-1 py-0.5 text-[10px] text-primary">
                        {t('imShell.social.ownerBadge', 'Owner')}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {m.user?.online
                      ? t('imShell.social.online', 'Online')
                      : t('imShell.social.offline', 'Offline')}
                  </div>
                </div>
              </div>
              {isOwner && m.userId !== meId && conversation.status === 'active' ? (
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  aria-label={t('imShell.social.kickMember', 'Remove member')}
                  onClick={() => void onRemoveMember(conversation.id, m.userId)}
                >
                  <UserMinus className="size-3 text-destructive" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <CloudGroupAssistantsSection
        conversation={conversation}
        meId={meId}
        isOwner={isOwner}
        bots={bots}
        externalAgents={externalAgents}
        policyByAssistantId={policyByAssistantId}
        onAddAssistant={onAddAssistant}
        onUpdateAssistantPolicy={onUpdateAssistantPolicy}
        onRemoveAssistant={onRemoveAssistant}
      />

      <div className="space-y-1.5 border-t border-(--im-hairline) pt-3">
        <Button
          type="button"
          variant="ghost-destructive"
          size="sm"
          className="w-full justify-start"
          onClick={() =>
            onReportTarget({
              targetType: 'group',
              targetId: conversation.id,
              conversationId: conversation.id,
              label: conversation.name
            })
          }
        >
          <Flag className="size-3.5" />
          {t('imShell.social.reportGroup', 'Report Group')}
        </Button>

        {isOwner ? (
          conversation.status !== 'disbanded' ? (
            <Button
              type="button"
              variant="ghost-destructive"
              size="sm"
              className="w-full justify-start"
              onClick={() => {
                if (
                  window.confirm(
                    t(
                      'imShell.social.confirmDisband',
                      'Disband this collaborative group? Members will no longer be able to send messages.'
                    )
                  )
                ) {
                  void onDisbandGroup(conversation.id)
                }
              }}
            >
              <Trash2 className="size-3.5" />
              {t('imShell.social.disbandGroup', 'Disband Group')}
            </Button>
          ) : null
        ) : (
          <Button
            type="button"
            variant="ghost-destructive"
            size="sm"
            className="w-full justify-start"
            onClick={() => {
              if (meId) {
                void onRemoveMember(conversation.id, meId)
              }
            }}
          >
            <LogOut className="size-3.5" />
            {t('imShell.social.leaveGroup', 'Leave Group')}
          </Button>
        )}
      </div>
    </div>
  )
}
