import React, { useState } from 'react'
import { Plus, Shield, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { agentChatPermissionModes } from '../../../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { Bot } from '../../../../shared/bot-types'
import type {
  CoseatCollabAssistantPolicyRecord,
  CoseatSocialAccessPolicy,
  CoseatSocialConversation,
  CoseatSocialDelegationPolicy
} from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { CloudAssistantAvatar } from './CloudAssistantAvatar'
import { CloudAssistantPolicyControls } from './CloudAssistantPolicyControls'

export function CloudGroupAssistantsSection({
  conversation,
  meId,
  isOwner,
  bots,
  externalAgents,
  policyByAssistantId,
  onAddAssistant,
  onUpdateAssistantPolicy,
  onRemoveAssistant
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  isOwner: boolean
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  policyByAssistantId: ReadonlyMap<string, CoseatCollabAssistantPolicyRecord>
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
}): React.JSX.Element {
  const t = useTranslate()
  const [addAssistantOpen, setAddAssistantOpen] = useState(false)

  return (
    <div className="space-y-2 border-t border-(--im-hairline) pt-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
          <Shield className="size-3" />
          {t('imShell.social.assistantsHeading', 'AI Assistants & Guardrails')} (
          {conversation.assistants.length})
        </span>
        {conversation.status === 'active' ? (
          <Button
            type="button"
            variant="ghost-muted"
            size="xs"
            onClick={() => setAddAssistantOpen((prev) => !prev)}
          >
            <Plus className="size-3" />
            {t('imShell.social.addMyAssistant', 'Add')}
          </Button>
        ) : null}
      </div>

      {addAssistantOpen ? (
        <div className="space-y-1 rounded-xl border border-border bg-card p-2">
          {bots.map((bot) => (
            <button
              key={bot.id}
              type="button"
              onClick={() =>
                void onAddAssistant(conversation.id, {
                  sourceKind: 'local',
                  localSourceId: bot.id,
                  displayName: bot.name,
                  avatarUrl: bot.avatar ?? null,
                  agentType: bot.agent,
                  policy: 'owner_only'
                }).then(() => {
                  setAddAssistantOpen(false)
                  toast.success(t('imShell.social.assistantAdded', 'Assistant added'))
                })
              }
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left hover:bg-accent"
            >
              <span className="flex min-w-0 items-center gap-2 truncate">
                <CloudAssistantAvatar
                  sourceKind="local"
                  localSourceId={bot.id}
                  displayName={bot.name}
                  avatarUrl={bot.avatar ?? null}
                  agentType={bot.agent}
                  bots={bots}
                  className="size-5"
                />
                <span className="truncate">
                  {bot.name} <span className="text-2xs text-muted-foreground">({bot.agent})</span>
                </span>
              </span>
              <Plus className="size-3" />
            </button>
          ))}
          {externalAgents.map((agent) => (
            <button
              key={agent.id}
              type="button"
              onClick={() =>
                void onAddAssistant(conversation.id, {
                  sourceKind: 'external',
                  localSourceId: agent.id,
                  displayName: agent.name,
                  avatarUrl: agent.avatar,
                  agentType: agent.platform,
                  policy: 'owner_only'
                }).then(() => {
                  setAddAssistantOpen(false)
                  toast.success(t('imShell.social.assistantAdded', 'Assistant added'))
                })
              }
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left hover:bg-accent"
            >
              <span className="flex min-w-0 items-center gap-2 truncate">
                <CloudAssistantAvatar
                  sourceKind="external"
                  localSourceId={agent.id}
                  displayName={agent.name}
                  avatarUrl={agent.avatar ?? null}
                  agentType={agent.platform}
                  className="size-5"
                />
                <span className="truncate">
                  {agent.name}{' '}
                  <span className="text-2xs text-muted-foreground">({agent.platform})</span>
                </span>
              </span>
              <Plus className="size-3" />
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        {conversation.assistants.map((asst) => {
          const isMine = asst.ownerUserId === meId
          const ownerOnline = Boolean(
            conversation.members.find((m) => m.userId === asst.ownerUserId)?.user?.online
          )
          const cloudOnline = Boolean(asst.sourceKind === 'external' && asst.remoteDirectEnabled)
          const isOnline = cloudOnline || ownerOnline
          const localExternal =
            asst.sourceKind === 'external'
              ? externalAgents.find((a) => a.id === asst.localSourceId)
              : null
          const canEnableRemoteDirect = Boolean(
            isMine &&
            asst.sourceKind === 'external' &&
            (asst.hasRemoteWakeUrl || (localExternal?.wake.enabled && localExternal.wake.url))
          )
          const localPolicy = policyByAssistantId.get(asst.id)?.policy ?? asst.accessLabel
          const localDelegationPolicy: CoseatSocialDelegationPolicy =
            asst.delegationPolicy ??
            policyByAssistantId.get(asst.id)?.delegationPolicy ??
            'same_owner'
          const askSupported =
            asst.sourceKind === 'external' ||
            !asst.agentType ||
            Boolean(agentChatPermissionModes(asst.agentType)?.modes.includes('ask'))

          return (
            <div
              key={asst.id}
              className="space-y-1.5 rounded-xl border border-border bg-card p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="relative shrink-0">
                    <CloudAssistantAvatar
                      sourceKind={asst.sourceKind}
                      localSourceId={asst.localSourceId}
                      displayName={asst.displayName}
                      avatarUrl={asst.avatarUrl}
                      agentType={asst.agentType}
                      bots={bots}
                      className="size-6"
                      iconSize={14}
                    />
                    <span
                      className={`absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-1 ring-card ${
                        isOnline ? 'bg-status-success' : 'bg-muted-foreground/45'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-foreground">
                        {asst.displayName}
                      </span>
                      <span
                        className={`shrink-0 text-[10px] ${
                          isOnline ? 'text-status-success' : 'text-muted-foreground'
                        }`}
                      >
                        {cloudOnline
                          ? t('imShell.social.cloudOnline', 'Cloud Online')
                          : ownerOnline
                            ? t('imShell.social.online', 'Online')
                            : t('imShell.social.offline', 'Offline')}
                      </span>
                    </div>
                    <div className="truncate text-2xs text-muted-foreground">
                      {t('imShell.social.ownedBy', 'Owned by {{owner}}', {
                        owner: asst.ownerDisplayName
                      })}
                    </div>
                  </div>
                </div>
                {(isMine || isOwner) && conversation.status === 'active' ? (
                  <Button
                    type="button"
                    variant="ghost-muted"
                    size="icon-xs"
                    aria-label={t('imShell.social.removeAssistant', 'Remove assistant')}
                    onClick={() => void onRemoveAssistant(conversation.id, asst.id)}
                  >
                    <Trash2 className="size-3 text-muted-foreground hover:text-destructive" />
                  </Button>
                ) : null}
              </div>

              <CloudAssistantPolicyControls
                conversationId={conversation.id}
                assistant={asst}
                isMine={isMine}
                localPolicy={localPolicy}
                localDelegationPolicy={localDelegationPolicy}
                askSupported={askSupported}
                canEnableRemoteDirect={canEnableRemoteDirect}
                onUpdateAssistantPolicy={onUpdateAssistantPolicy}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
