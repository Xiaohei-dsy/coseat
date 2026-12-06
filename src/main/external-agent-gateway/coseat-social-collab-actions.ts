import type {
  CoseatCollabLocalProjectLink,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialReactionSummary,
  CoseatSocialTopic
} from '../../shared/external-agents/coseat-social-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  deriveDelegationPolicyFromAccessPolicy,
  resolveCollabAssistantRoleSummary
} from './coseat-social-assistant-metadata'
import type { CoseatSocialHttpClient } from './coseat-social-http-client'
import type { CoseatSocialStore } from './coseat-social-store'

export class CoseatSocialCollabActions {
  private readonly backfilledAssistants = new Set<string>()
  private readonly reconciledDelegationPolicies = new Set<string>()
  private readonly syncedRoleSummaries = new Map<string, string>()

  constructor(
    private readonly runtime: OrcaRuntimeService,
    private readonly store: CoseatSocialStore,
    private readonly http: CoseatSocialHttpClient,
    private readonly bumpAndNotify: () => void
  ) {}

  async cancelDelegation(
    conversationId: string,
    delegationId: string
  ): Promise<CoseatSocialDelegation[]> {
    const res = await this.http.json<{ cancelled?: CoseatSocialDelegation[] }>(
      `/v1/social/conversations/${conversationId}/delegations/${delegationId}/cancel`,
      { method: 'POST' }
    )
    const cancelled = res.cancelled ?? []
    cancelled.forEach((item) => this.store.upsertDelegation(item))
    this.bumpAndNotify()
    return cancelled
  }

  async createTopic(conversationId: string, title: string): Promise<CoseatSocialTopic> {
    const res = await this.http.json<{ topic: CoseatSocialTopic }>(
      `/v1/social/conversations/${conversationId}/topics`,
      { method: 'POST', body: JSON.stringify({ title }) }
    )
    this.store.upsertConversationTopic(conversationId, res.topic)
    this.bumpAndNotify()
    return res.topic
  }

  async renameTopic(
    conversationId: string,
    topicId: string,
    title: string
  ): Promise<CoseatSocialTopic> {
    const res = await this.http.json<{ topic: CoseatSocialTopic }>(
      `/v1/social/conversations/${conversationId}/topics/${topicId}`,
      { method: 'PATCH', body: JSON.stringify({ title }) }
    )
    this.store.upsertConversationTopic(conversationId, res.topic)
    this.bumpAndNotify()
    return res.topic
  }

  async deleteTopic(conversationId: string, topicId: string): Promise<boolean> {
    const res = await this.http.json<{ deleted: boolean }>(
      `/v1/social/conversations/${conversationId}/topics/${topicId}`,
      { method: 'DELETE' }
    )
    this.store.removeConversationTopic(conversationId, topicId)
    this.bumpAndNotify()
    return Boolean(res.deleted)
  }

  setLocalProjectLink(input: {
    conversationId: string
    folderPath: string | null
    allowOwnerAssistants?: boolean
  }): CoseatCollabLocalProjectLink | null {
    const link = this.store.setLocalProjectLink(input)
    this.bumpAndNotify()
    return link
  }

  async updateAssistantAvatar(
    conversationId: string,
    assistantId: string,
    avatarUrl: string | null
  ): Promise<void> {
    await this.http.json(`/v1/social/conversations/${conversationId}/assistants/${assistantId}`, {
      method: 'PATCH',
      body: JSON.stringify({ avatarUrl })
    })
    const conv = this.store.getConversation(conversationId)
    if (conv) {
      conv.assistants = conv.assistants.map((a) => (a.id === assistantId ? { ...a, avatarUrl } : a))
      this.store.upsertConversation(conv)
      this.bumpAndNotify()
    }
  }

  async toggleMessageReaction(
    conversationId: string,
    messageId: string,
    emoji: string
  ): Promise<CoseatSocialReactionSummary[]> {
    const res = await this.http.json<{ reactions: CoseatSocialReactionSummary[] }>(
      `/v1/social/conversations/${conversationId}/messages/${messageId}/reactions`,
      { method: 'POST', body: JSON.stringify({ emoji }) }
    )
    this.store.updateMessageReactions(conversationId, messageId, res.reactions)
    this.bumpAndNotify()
    return res.reactions
  }

  async submitReport(input: {
    targetType: 'user' | 'group' | 'message'
    targetId: string
    conversationId?: string | null
    reasonCode: 'spam' | 'harassment' | 'illegal_content' | 'security_abuse' | 'other'
    detail?: string
  }): Promise<{ reportId: string }> {
    const res = await this.http.json<{ report: { id: string } }>('/v1/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: input.targetType,
        targetId: input.targetId,
        conversationId: input.conversationId ?? null,
        reasonCode: input.reasonCode,
        detail: input.detail ?? ''
      })
    })
    return { reportId: res.report.id }
  }

  async markRead(
    conversationId: string,
    lastReadSeq: number,
    topicId?: string | null
  ): Promise<void> {
    const conv = this.store.getConversation(conversationId)
    const prevSeq = conv?.lastReadSeq ?? 0
    const nextSeq =
      topicId !== undefined || conv?.kind === 'collab_group'
        ? this.store.updateTopicReadCursor(conversationId, topicId ?? null, lastReadSeq)
        : (this.store.updateConversationReadSeq(conversationId, lastReadSeq), lastReadSeq)
    this.bumpAndNotify()
    if (nextSeq > prevSeq) {
      await this.http
        .json(`/v1/social/conversations/${conversationId}/read`, {
          method: 'POST',
          body: JSON.stringify({ lastReadSeq: nextSeq })
        })
        .catch(() => undefined)
    }
  }

  syncOwnAssistantMetadata(meId: string, conversations: readonly CoseatSocialConversation[]): void {
    this.backfillOwnLocalAssistantAvatars(meId, conversations)
    this.reconcileOwnAssistantDelegationPolicies(meId, conversations)
    this.syncOwnAssistantRoleSummaries(meId, conversations)
  }

  bindRoleSummarySyncListener(isSignedIn: () => boolean): void {
    this.runtime.onClientEvent?.((event) => {
      if (event.type !== 'botsChanged' || (event.kinds && !event.kinds.includes('bot'))) {
        return
      }
      const me = this.store.getMe()
      if (isSignedIn() && me) {
        this.syncOwnAssistantRoleSummaries(me.id, this.store.listConversationsWithSummary())
      }
    })
  }

  backfillOwnLocalAssistantAvatars(
    meId: string,
    conversations: readonly CoseatSocialConversation[]
  ): void {
    const botsById = new Map(this.runtime.bots.list().map((b) => [b.id, b]))
    for (const conv of conversations) {
      if (conv.kind !== 'collab_group' || conv.status !== 'active') {
        continue
      }
      for (const asst of conv.assistants) {
        if (asst.ownerUserId !== meId || asst.sourceKind !== 'local' || asst.avatarUrl) {
          continue
        }
        if (this.backfilledAssistants.has(asst.id)) {
          continue
        }
        const bot = botsById.get(asst.localSourceId)
        if (!bot?.avatar) {
          continue
        }
        this.backfilledAssistants.add(asst.id)
        void this.updateAssistantAvatar(conv.id, asst.id, bot.avatar).catch(() => {
          this.backfilledAssistants.delete(asst.id)
        })
      }
    }
  }

  reconcileOwnAssistantDelegationPolicies(
    meId: string,
    conversations: readonly CoseatSocialConversation[]
  ): void {
    for (const conv of conversations) {
      if (conv.kind !== 'collab_group' || conv.status !== 'active') {
        continue
      }
      for (const asst of conv.assistants) {
        if (asst.ownerUserId !== meId || asst.accessLabel === 'owner_only') {
          continue
        }
        const currentDelegation = asst.delegationPolicy ?? 'same_owner'
        if (currentDelegation !== 'same_owner') {
          continue
        }
        const expected = deriveDelegationPolicyFromAccessPolicy(asst.accessLabel)
        const key = `${conv.id}:${asst.id}:${asst.accessLabel}`
        if (this.reconciledDelegationPolicies.has(key)) {
          continue
        }
        this.reconciledDelegationPolicies.add(key)
        void this.http
          .json(`/v1/social/conversations/${conv.id}/assistants/${asst.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ delegationPolicy: expected })
          })
          .then(() => {
            this.store.upsertAssistantPolicy({
              conversationId: conv.id,
              assistantId: asst.id,
              policy: asst.accessLabel,
              delegationPolicy: expected
            })
            const latest = this.store.getConversation(conv.id)
            if (latest) {
              latest.assistants = latest.assistants.map((a) =>
                a.id === asst.id ? { ...a, delegationPolicy: expected } : a
              )
              this.store.upsertConversation(latest)
              this.bumpAndNotify()
            }
          })
          .catch(() => {
            this.reconciledDelegationPolicies.delete(key)
          })
      }
    }
  }

  syncOwnAssistantRoleSummaries(
    meId: string,
    conversations: readonly CoseatSocialConversation[]
  ): void {
    const localBotIds = new Set(this.runtime.bots.list().map((b) => b.id))
    for (const conv of conversations) {
      if (conv.kind !== 'collab_group' || conv.status !== 'active') {
        continue
      }
      for (const asst of conv.assistants) {
        if (asst.ownerUserId !== meId) {
          continue
        }
        if (asst.sourceKind === 'local' && !localBotIds.has(asst.localSourceId)) {
          continue
        }
        const key = `${conv.id}:${asst.id}`
        const currentSummary = (asst.roleSummary ?? '').trim()
        void resolveCollabAssistantRoleSummary(this.runtime, asst.sourceKind, asst.localSourceId)
          .then(async (nextSummary) => {
            const normalized = nextSummary.trim()
            if (normalized === currentSummary) {
              this.syncedRoleSummaries.set(key, normalized)
              return
            }
            if (this.syncedRoleSummaries.get(key) === normalized) {
              return
            }
            this.syncedRoleSummaries.set(key, normalized)
            await this.http.json(`/v1/social/conversations/${conv.id}/assistants/${asst.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ roleSummary: normalized })
            })
            const latest = this.store.getConversation(conv.id)
            if (latest) {
              latest.assistants = latest.assistants.map((a) =>
                a.id === asst.id ? { ...a, roleSummary: normalized } : a
              )
              this.store.upsertConversation(latest)
              this.bumpAndNotify()
            }
          })
          .catch(() => {
            this.syncedRoleSummaries.delete(key)
          })
      }
    }
  }
}
