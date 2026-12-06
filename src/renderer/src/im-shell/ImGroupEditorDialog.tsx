import React, { useMemo, useState } from 'react'
import { Check, Plus, Server } from 'lucide-react'
import { toast } from 'sonner'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { botAgentLabel, botErrorText } from '@/components/bots/bot-presentation'
import {
  mixable,
  remoteRoster,
  withUnlistedMembers
} from '@/components/bots/bot-group-members-dialog-roster'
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
import { botRefKey, ownBotHost } from '@/lib/bot-hosts'
import { refreshBotGroups } from '@/lib/bot-group-list'
import { cn } from '@/lib/class-names'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { formatExternalPlatformName } from '../../../shared/external-agents/external-agent-presets'
import {
  externalMemberKey,
  type ExternalAgentRecord
} from '../../../shared/external-agents/external-agent-types'
import type {
  CoseatSocialConversation,
  CoseatSocialPeer
} from '../../../shared/external-agents/coseat-social-types'
import type { AssistantHubTab } from './AssistantHubDialog'
import { ExternalAgentAvatar } from './external-bots/ExternalAgentAvatar'
import { ImGroupLinkedProjectField } from './group-workspace/ImGroupLinkedProjectField'
import {
  buildUnifiedCloudGroupAssistants,
  ImGroupEditorEmptyRoster,
  ImGroupEditorFriendsSection,
  type UnifiedCloudGroupCreateFn
} from './social/ImGroupEditorFriendsSection'

export type ImNewGroupInitialMembers = {
  localBotIds?: readonly string[]
  remoteBotKeys?: readonly string[]
  externalIds?: readonly string[]
}

const EMPTY_IDS: readonly string[] = []
const EMPTY_FRIENDS: readonly CoseatSocialPeer[] = []

function toggleListEntry(list: readonly string[], value: string): string[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]
}

export function ImGroupEditorDialog({
  open,
  group,
  bots,
  externalAgents,
  friends = EMPTY_FRIENDS,
  initialLocalBotIds = EMPTY_IDS,
  initialRemoteBotKeys = EMPTY_IDS,
  initialExternalIds = EMPTY_IDS,
  onOpenChange,
  onSaved,
  onCreateCloudGroup,
  onCloudGroupCreated,
  onOpenAssistantHub
}: {
  open: boolean
  group?: BotGroup
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  friends?: readonly CoseatSocialPeer[]
  initialLocalBotIds?: readonly string[]
  initialRemoteBotKeys?: readonly string[]
  initialExternalIds?: readonly string[]
  onOpenChange: (open: boolean) => void
  onSaved: (group: BotGroup) => void
  onCreateCloudGroup?: UnifiedCloudGroupCreateFn
  onCloudGroupCreated?: (conv: CoseatSocialConversation) => void
  onOpenAssistantHub: (tab: AssistantHubTab) => void
}): React.JSX.Element {
  const t = useTranslate()
  const isEdit = group !== undefined
  const allBots = useMemo(() => withUnlistedMembers(bots, group), [bots, group])
  const localBots = useMemo(
    () => allBots.filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID),
    [allBots]
  )
  const remoteBots = useMemo(
    () => allBots.filter((bot) => bot.hostId !== LOCAL_EXECUTION_HOST_ID && mixable(bot.hostId)),
    [allBots]
  )

  const [name, setName] = useState(group?.name ?? '')
  const [selectedLocal, setSelectedLocal] = useState<string[]>(() =>
    group ? group.members.map((member) => member.botId) : [...initialLocalBotIds]
  )
  const [selectedRemote, setSelectedRemote] = useState<string[]>(() =>
    group
      ? (group.remoteMembers ?? []).map((member) =>
          botRefKey({ hostId: `runtime:${member.environmentId}`, id: member.botId })
        )
      : [...initialRemoteBotKeys]
  )
  const [selectedExternal, setSelectedExternal] = useState<string[]>(() =>
    group
      ? (group.externalMembers ?? []).map((member) => member.externalAgentId)
      : [...initialExternalIds]
  )
  const [selectedFriends, setSelectedFriends] = useState<string[]>([])
  const [linkedProjectPath, setLinkedProjectPath] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const isCloudMode = !isEdit && selectedFriends.length > 0 && Boolean(onCreateCloudGroup)
  const remoteNeedsLocal = !isCloudMode && selectedRemote.length > 0 && selectedLocal.length === 0
  const totalSelected = selectedLocal.length + selectedRemote.length + selectedExternal.length
  const totalAvailable =
    localBots.length + remoteBots.length + externalAgents.length + (isEdit ? 0 : friends.length)
  const canSave =
    name.trim().length > 0 &&
    (isCloudMode ? true : totalSelected > 0 && !remoteNeedsLocal) &&
    !saving

  const handleSave = async () => {
    if (!canSave) {
      return
    }
    setSaving(true)
    try {
      const trimmedName = name.trim()
      const remotePayload = remoteRoster(selectedRemote, allBots, group)
      if (group) {
        const priorReply = group.replyMode
        const defaultRemoved =
          priorReply.kind === 'bot' &&
          !selectedLocal.includes(priorReply.botId) &&
          !selectedExternal.some((id) => externalMemberKey(id) === priorReply.botId)
        const nextReplyMode = defaultRemoved
          ? selectedLocal[0]
            ? ({ kind: 'bot', botId: selectedLocal[0] } as const)
            : ({ kind: 'mentions' } as const)
          : undefined
        const { group: updated } = await callRuntimeRpc<{ group: BotGroup }>(
          ownBotHost().target,
          'bots.groups.update',
          {
            groupId: group.id,
            revision: group.revision,
            name: trimmedName,
            botIds: selectedLocal,
            remoteBots: remotePayload,
            externalAgentIds: selectedExternal,
            ...(nextReplyMode ? { replyMode: nextReplyMode } : {})
          }
        )
        refreshBotGroups()
        onOpenChange(false)
        onSaved(updated)
      } else if (isCloudMode && onCreateCloudGroup) {
        const created = await onCreateCloudGroup({
          name: trimmedName,
          memberUserIds: selectedFriends,
          assistants: buildUnifiedCloudGroupAssistants(
            localBots,
            selectedLocal,
            externalAgents,
            selectedExternal
          )
        })
        onOpenChange(false)
        onCloudGroupCreated?.(created)
      } else {
        const { group: created } = await callRuntimeRpc<{ group: BotGroup }>(
          ownBotHost().target,
          'bots.groups.create',
          {
            name: trimmedName,
            botIds: selectedLocal,
            ...(remotePayload.length > 0 ? { remoteBots: remotePayload } : {}),
            ...(selectedExternal.length > 0 ? { externalAgentIds: selectedExternal } : {})
          }
        )
        if (linkedProjectPath) {
          try {
            await callRuntimeRpc(ownBotHost().target, 'bots.groups.workspace.setLinkedProject', {
              groupId: created.id,
              linkedProjectPath
            })
          } catch (linkError) {
            toast.error(
              t(
                'imShell.groupWorkspace.linkAfterCreateFailed',
                'Group created, but linking the project directory failed: {{reason}}',
                { reason: botErrorText(linkError) }
              )
            )
          }
        }
        refreshBotGroups()
        onOpenChange(false)
        onSaved(created)
      }
    } catch (error) {
      toast.error(botErrorText(error))
    }
    setSaving(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="form" scrollable showCloseButton>
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('imShell.groupEditor.editTitle', 'Manage group members')
              : t('imShell.groupEditor.createTitle', 'New multi-assistant group')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'imShell.groupEditor.description',
              'Combine native local coding assistants, paired remote bots, and cloud/external assistants in one group.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('imShell.external.groupNamePlaceholder', 'Group name')}
            density="compact"
            surface="background"
          />

          {!isEdit && !isCloudMode ? (
            <ImGroupLinkedProjectField value={linkedProjectPath} onChange={setLinkedProjectPath} />
          ) : null}

          {!isEdit && onCreateCloudGroup ? (
            <ImGroupEditorFriendsSection
              friends={friends}
              selectedFriendIds={selectedFriends}
              onToggleFriend={(id) => setSelectedFriends((prev) => toggleListEntry(prev, id))}
            />
          ) : null}

          {totalAvailable === 0 ? (
            <ImGroupEditorEmptyRoster onOpenAssistantHub={onOpenAssistantHub} />
          ) : null}

          {localBots.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-2xs font-medium text-muted-foreground">
                {t('imShell.external.localRosterHeading', 'Local coding bots')}
              </div>
              <div className="flex flex-col gap-1">
                {localBots.map((bot) => {
                  const active = selectedLocal.includes(bot.id)
                  return (
                    <button
                      key={`${bot.hostId}:${bot.id}`}
                      type="button"
                      onClick={() => setSelectedLocal((prev) => toggleListEntry(prev, bot.id))}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.99] motion-reduce:transform-none',
                        active
                          ? 'border-foreground/35 bg-accent/70'
                          : 'border-border/70 bg-background hover:bg-muted/40'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <BotAvatar bot={bot} className="size-5 shrink-0 rounded-full text-2xs" />
                        <span className="truncate text-xs font-medium text-foreground">
                          {bot.name}
                        </span>
                        <span className="truncate text-2xs text-muted-foreground">
                          {botAgentLabel(bot.agent)}
                        </span>
                      </span>
                      {active ? <Check className="size-3.5 shrink-0 text-foreground" /> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {externalAgents.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-2xs font-medium text-muted-foreground">
                {t('imShell.external.externalRosterHeading', 'External assistants')}
              </div>
              <div className="flex flex-col gap-1">
                {externalAgents.map((agent) => {
                  const active = selectedExternal.includes(agent.id)
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => setSelectedExternal((prev) => toggleListEntry(prev, agent.id))}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.99] motion-reduce:transform-none',
                        active
                          ? 'border-foreground/35 bg-accent/70'
                          : 'border-border/70 bg-background hover:bg-muted/40'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ExternalAgentAvatar
                          platform={agent.platform}
                          avatar={agent.avatar}
                          iconSize={13}
                          className="size-5"
                        />
                        <span className="truncate text-xs font-medium text-foreground">
                          {agent.name}
                        </span>
                        <span className="truncate text-2xs text-muted-foreground">
                          {formatExternalPlatformName(agent.platform)}
                        </span>
                      </span>
                      {active ? <Check className="size-3.5 shrink-0 text-foreground" /> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {remoteBots.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-2xs font-medium text-muted-foreground">
                {t('imShell.groupEditor.remoteRosterHeading', 'Paired remote bots')}
              </div>
              <div className="flex flex-col gap-1">
                {remoteBots.map((bot) => {
                  const key = botRefKey(bot)
                  const active = selectedRemote.includes(key)
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedRemote((prev) => toggleListEntry(prev, key))}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.99] motion-reduce:transform-none',
                        active
                          ? 'border-foreground/35 bg-accent/70'
                          : 'border-border/70 bg-background hover:bg-muted/40'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <BotAvatar bot={bot} className="size-5 shrink-0 rounded-full text-2xs" />
                        <span className="truncate text-xs font-medium text-foreground">
                          {bot.name}
                        </span>
                        <Server className="size-3 shrink-0 text-muted-foreground" />
                      </span>
                      {active ? <Check className="size-3.5 shrink-0 text-foreground" /> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {remoteNeedsLocal ? (
            <p className="text-xs text-destructive">
              {t(
                'bots.groups.needsLocalBot',
                'This group needs at least one bot on this computer.'
              )}
            </p>
          ) : null}
        </div>

        <DialogFooter
          start={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenAssistantHub('local')}
            >
              <Plus className="size-3.5" />
              {t('imShell.groupEditor.addAssistantShortcut', 'Add assistant')}
            </Button>
          }
          showCloseButton
        >
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={!canSave}
            onClick={() => void handleSave()}
          >
            {isEdit
              ? t('imShell.groupEditor.saveChanges', 'Save changes')
              : isCloudMode
                ? t('imShell.social.confirmCreateGroup', 'Create Group')
                : t('imShell.actions.newGroup', 'New group')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
