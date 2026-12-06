import type {
  CoseatCollabLocalProjectLink,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialReactionSummary,
  CoseatSocialTopic
} from '../../shared/external-agents/coseat-social-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { CoseatSocialHttpClient } from './coseat-social-http-client'
import type { CoseatSocialStore } from './coseat-social-store'

export class CoseatSocialCollabActions {
  private readonly backfilledAssistants = new Set<string>()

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
}
