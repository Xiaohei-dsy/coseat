import { randomUUID } from 'node:crypto'
import type {
  CoseatSocialAccessPolicy,
  CoseatSocialConversation,
  CoseatSocialDelegationPolicy,
  CoseatSocialGroupAssistant,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import { runtimeBotGroups } from '../bots/bot-group-runtime'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { ensureCollabAssistantSandboxDir } from './coseat-collab-sandbox'
import {
  buildCollabAssistantAttachPayload,
  deriveDelegationPolicyFromAccessPolicy,
  resolveCollabExternalWake
} from './coseat-social-assistant-metadata'
import type { CoseatSocialHttpClient } from './coseat-social-http-client'
import type { CoseatSocialStore } from './coseat-social-store'

export class CoseatSocialGroupActions {
  constructor(
    private readonly runtime: OrcaRuntimeService,
    private readonly store: CoseatSocialStore,
    private readonly http: CoseatSocialHttpClient,
    private readonly userDataRoot: string,
    private readonly syncAll: () => Promise<unknown>,
    private readonly bumpAndNotify: () => void,
    private readonly onLocalMessageSent: (
      conv: CoseatSocialConversation,
      msg: CoseatSocialMessage
    ) => void
  ) {}

  async createCollabGroup(input: {
    name: string
    memberUserIds: string[]
    assistants?: {
      sourceKind: 'local' | 'external'
      localSourceId: string
      displayName: string
      avatarUrl?: string | null
      agentType?: string
      roleSummary?: string
      policy?: CoseatSocialAccessPolicy
      delegationPolicy?: CoseatSocialDelegationPolicy
      remoteDirectEnabled?: boolean
    }[]
    upgradeFromLocalGroupId?: string
    lastLocalSequence?: number
  }): Promise<CoseatSocialConversation> {
    const resolvedAssistants = await Promise.all(
      (input.assistants ?? []).map((a) => buildCollabAssistantAttachPayload(this.runtime, a))
    )
    const res = await this.http.json<{ conversation: CoseatSocialConversation }>(
      '/v1/social/conversations',
      {
        method: 'POST',
        body: JSON.stringify({
          name: input.name,
          memberUserIds: input.memberUserIds,
          assistants: resolvedAssistants
        })
      }
    )
    const conv = res.conversation
    this.store.upsertConversation(conv)
    for (const asst of conv.assistants) {
      const req = (input.assistants ?? []).find(
        (i) => i.sourceKind === asst.sourceKind && i.localSourceId === asst.localSourceId
      )
      const policy = req?.policy ?? 'owner_only'
      this.store.upsertAssistantPolicy({
        conversationId: conv.id,
        assistantId: asst.id,
        policy,
        delegationPolicy: req?.delegationPolicy ?? deriveDelegationPolicyFromAccessPolicy(policy),
        sandboxDir:
          asst.sourceKind === 'local'
            ? ensureCollabAssistantSandboxDir(this.userDataRoot, conv.id, asst.id)
            : null
      })
    }
    if (input.upgradeFromLocalGroupId) {
      let lastLocalSequence = input.lastLocalSequence ?? 0
      if (!lastLocalSequence) {
        try {
          lastLocalSequence =
            runtimeBotGroups(this.runtime)
              .store.roomMessages(input.upgradeFromLocalGroupId, undefined, 1)
              .at(-1)?.sequence ?? 0
        } catch {
          // Local group may have no messages yet
        }
      }
      this.store.saveLocalGroupUpgrade({
        localGroupId: input.upgradeFromLocalGroupId,
        cloudConversationId: conv.id,
        lastLocalSequence,
        upgradedAt: Date.now()
      })
    }
    this.bumpAndNotify()
    return this.store.getConversation(conv.id) ?? conv
  }

  async renameCollabGroup(conversationId: string, name: string): Promise<CoseatSocialConversation> {
    const res = await this.http.json<{ conversation: CoseatSocialConversation }>(
      `/v1/social/conversations/${conversationId}`,
      { method: 'PATCH', body: JSON.stringify({ name }) }
    )
    this.store.upsertConversation(res.conversation)
    this.bumpAndNotify()
    return res.conversation
  }

  async inviteMembers(conversationId: string, memberUserIds: string[]) {
    const res = await this.http.json<{ conversation: CoseatSocialConversation }>(
      `/v1/social/conversations/${conversationId}/members`,
      { method: 'POST', body: JSON.stringify({ memberUserIds }) }
    )
    this.store.upsertConversation(res.conversation)
    this.bumpAndNotify()
    return res.conversation
  }

  async removeMember(conversationId: string, userId: string): Promise<void> {
    await this.http.json(`/v1/social/conversations/${conversationId}/members/${userId}`, {
      method: 'DELETE'
    })
    await this.syncAll()
  }

  async disbandGroup(conversationId: string): Promise<void> {
    await this.http.json(`/v1/social/conversations/${conversationId}/disband`, { method: 'POST' })
    this.store.updateConversationStatus(conversationId, 'disbanded', 'Disbanded by group owner')
    this.bumpAndNotify()
  }

  async addGroupAssistant(input: {
    conversationId: string
    sourceKind: 'local' | 'external'
    localSourceId: string
    displayName: string
    avatarUrl?: string | null
    agentType?: string
    roleSummary?: string
    policy?: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    remoteDirectEnabled?: boolean
  }): Promise<CoseatSocialGroupAssistant> {
    const policy = input.policy ?? 'owner_only'
    const delegationPolicy =
      input.delegationPolicy ?? deriveDelegationPolicyFromAccessPolicy(policy)
    const payload = await buildCollabAssistantAttachPayload(this.runtime, {
      ...input,
      policy,
      delegationPolicy
    })
    const res = await this.http.json<{ assistant: CoseatSocialGroupAssistant }>(
      `/v1/social/conversations/${input.conversationId}/assistants`,
      { method: 'POST', body: JSON.stringify(payload) }
    )
    const sandboxDir =
      input.sourceKind === 'local'
        ? ensureCollabAssistantSandboxDir(this.userDataRoot, input.conversationId, res.assistant.id)
        : null
    this.store.upsertAssistantPolicy({
      conversationId: input.conversationId,
      assistantId: res.assistant.id,
      policy,
      delegationPolicy,
      sandboxDir
    })
    await this.syncAll()
    return res.assistant
  }

  async updateAssistantPolicy(input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    roleSummary?: string
    customWorkspacePath?: string | null
    remoteDirectEnabled?: boolean
  }): Promise<void> {
    const sandboxDir = ensureCollabAssistantSandboxDir(
      this.userDataRoot,
      input.conversationId,
      input.assistantId
    )
    const effectiveDelegationPolicy =
      input.delegationPolicy ?? deriveDelegationPolicyFromAccessPolicy(input.policy)
    this.store.upsertAssistantPolicy({
      conversationId: input.conversationId,
      assistantId: input.assistantId,
      policy: input.policy,
      delegationPolicy: effectiveDelegationPolicy,
      sandboxDir,
      ...(input.customWorkspacePath !== undefined
        ? { customWorkspacePath: input.customWorkspacePath }
        : {})
    })
    const conv = this.store.getConversation(input.conversationId)
    const asst = conv?.assistants.find((a) => a.id === input.assistantId)
    const wake = asst
      ? resolveCollabExternalWake(this.runtime, asst.sourceKind, asst.localSourceId)
      : null
    await this.http
      .json(`/v1/social/conversations/${input.conversationId}/assistants/${input.assistantId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          accessLabel: input.policy,
          delegationPolicy: effectiveDelegationPolicy,
          ...(input.roleSummary !== undefined
            ? { roleSummary: input.roleSummary.trim().slice(0, 500) }
            : {}),
          ...(asst?.sourceKind === 'external' && wake?.remoteWakeUrl
            ? {
                remoteWakeUrl: wake.remoteWakeUrl,
                remoteWakeToken: wake.remoteWakeToken
              }
            : {}),
          ...(input.remoteDirectEnabled !== undefined
            ? { remoteDirectEnabled: input.remoteDirectEnabled }
            : {})
        })
      })
      .catch(() => undefined)
    await this.syncAll()
  }

  async removeGroupAssistant(conversationId: string, assistantId: string): Promise<void> {
    await this.http.json(`/v1/social/conversations/${conversationId}/assistants/${assistantId}`, {
      method: 'DELETE'
    })
    await this.syncAll()
  }

  async sendMessage(input: {
    conversationId: string
    topicId?: string | null
    clientMessageId?: string
    contentMd?: string
    replyToMessageId?: string | null
    mentions?: string[]
    attachmentIds?: string[]
  }): Promise<CoseatSocialMessage> {
    const res = await this.http.json<{ message: CoseatSocialMessage }>(
      `/v1/social/conversations/${input.conversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          topicId: input.topicId ?? null,
          clientMessageId: input.clientMessageId ?? randomUUID(),
          senderType: 'user',
          contentMd: input.contentMd ?? '',
          replyToMessageId: input.replyToMessageId ?? null,
          mentions: input.mentions ?? [],
          attachmentIds: input.attachmentIds ?? []
        })
      }
    )
    this.store.upsertMessages([res.message])
    this.store.updateTopicReadCursor(
      input.conversationId,
      res.message.topicId ?? null,
      res.message.seq
    )
    this.bumpAndNotify()
    const conv = this.store.getConversation(input.conversationId)
    if (conv) {
      this.onLocalMessageSent(conv, res.message)
    }
    return res.message
  }
}
