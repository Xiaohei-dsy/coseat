import type {
  CoseatAssistantLiveActivity,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialMessage,
  CoseatSocialTopic
} from '../../shared/external-agents/coseat-social-types'
import type { CoseatCollabBotDispatcher } from './coseat-collab-bot-dispatcher'
import {
  createCollabDispatcherTransport,
  toLiveActivityStatus
} from './coseat-collab-dispatcher-transport'
import type { CoseatSocialStore } from './coseat-social-store'
import type { CoseatWsServerEvent } from './coseat-social-ws-client'

export { createCollabDispatcherTransport }

function toConversationStatus(raw: unknown): CoseatSocialConversation['status'] | null {
  if (raw === 'active' || raw === 'suspended' || raw === 'disbanded') {
    return raw
  }
  return null
}

function isSocialMessage(raw: unknown): raw is CoseatSocialMessage {
  return (
    raw !== null &&
    typeof raw === 'object' &&
    typeof Reflect.get(raw, 'id') === 'string' &&
    typeof Reflect.get(raw, 'conversationId') === 'string'
  )
}

function isSocialTopic(raw: unknown): raw is CoseatSocialTopic {
  return (
    raw !== null &&
    typeof raw === 'object' &&
    typeof Reflect.get(raw, 'id') === 'string' &&
    typeof Reflect.get(raw, 'title') === 'string'
  )
}

function isSocialDelegation(raw: unknown): raw is CoseatSocialDelegation {
  return (
    raw !== null &&
    typeof raw === 'object' &&
    typeof Reflect.get(raw, 'id') === 'string' &&
    typeof Reflect.get(raw, 'conversationId') === 'string' &&
    typeof Reflect.get(raw, 'toAssistantId') === 'string'
  )
}

const LIVE_ACTIVITY_TTL_MS = 30_000

export class CoseatSocialEventRouter {
  readonly liveActivities = new Map<string, CoseatAssistantLiveActivity>()

  constructor(
    private readonly store: CoseatSocialStore,
    private readonly dispatcher: CoseatCollabBotDispatcher,
    private readonly syncMeta: () => Promise<void>,
    private readonly notifyChanged: () => void
  ) {}

  pruneAndListLiveActivities(): CoseatAssistantLiveActivity[] {
    const now = Date.now()
    for (const [key, item] of this.liveActivities) {
      if (item.status === 'idle' || now - item.updatedAt > LIVE_ACTIVITY_TTL_MS) {
        this.liveActivities.delete(key)
      }
    }
    return [...this.liveActivities.values()]
  }

  upsertLiveActivity(activity: CoseatAssistantLiveActivity): void {
    const key = `${activity.conversationId}:${activity.assistantId}`
    if (activity.status === 'idle') {
      this.liveActivities.delete(key)
    } else {
      this.liveActivities.set(key, activity)
    }
    this.notifyChanged()
  }

  clear(): void {
    this.liveActivities.clear()
  }

  async handleEvent(event: CoseatWsServerEvent): Promise<void> {
    const p = event.payload
    switch (event.type) {
      case 'friend.request.created':
      case 'friend.request.updated':
      case 'friend.removed':
      case 'conversation.upserted':
      case 'conversation.invited':
      case 'conversation.removed':
        await this.syncMeta().catch(() => undefined)
        return
      case 'topic.created':
      case 'topic.updated': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        if (conversationId && isSocialTopic(p.topic)) {
          this.store.upsertConversationTopic(conversationId, p.topic)
          this.notifyChanged()
        }
        return
      }
      case 'topic.deleted': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        const topicId = typeof p.topicId === 'string' ? p.topicId : ''
        if (conversationId && topicId) {
          this.store.removeConversationTopic(conversationId, topicId)
          this.notifyChanged()
        }
        return
      }
      case 'file.created':
      case 'file.deleted':
        this.notifyChanged()
        return
      case 'presence.changed': {
        const userId = typeof p.userId === 'string' ? p.userId : ''
        if (userId) {
          this.store.updatePeerPresence(userId, Boolean(p.online))
          this.notifyChanged()
        }
        return
      }
      case 'conversation.status_changed': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        const status = toConversationStatus(p.status)
        const reason = typeof p.reason === 'string' ? p.reason : ''
        if (conversationId && status) {
          this.store.updateConversationStatus(conversationId, status, reason)
          this.notifyChanged()
        }
        return
      }
      case 'read.updated': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        const lastReadSeq = Number(p.lastReadSeq ?? 0)
        if (conversationId && lastReadSeq > 0) {
          this.store.updateConversationReadSeq(conversationId, lastReadSeq)
          this.notifyChanged()
        }
        return
      }
      case 'message.reaction.updated': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        const messageId = typeof p.messageId === 'string' ? p.messageId : ''
        const rawReactions = Array.isArray(p.reactions) ? p.reactions : []
        const reactions = rawReactions.flatMap((entry) => {
          if (!entry || typeof entry !== 'object') {
            return []
          }
          const emoji = Reflect.get(entry, 'emoji')
          const userIds = Reflect.get(entry, 'userIds')
          if (typeof emoji !== 'string' || !Array.isArray(userIds)) {
            return []
          }
          return [{ emoji, userIds: userIds.map(String) }]
        })
        if (conversationId && messageId) {
          this.store.updateMessageReactions(conversationId, messageId, reactions)
          this.notifyChanged()
        }
        return
      }
      case 'delegation.created':
      case 'delegation.updated':
      case 'delegation.cancelled':
      case 'delegation.return.requested': {
        if (!isSocialDelegation(p.delegation)) {
          return
        }
        const del = p.delegation
        this.store.upsertDelegation(del)
        if (event.type === 'delegation.cancelled') {
          this.dispatcher.handleDelegationCancelled(del)
        }
        this.notifyChanged()
        if (event.type !== 'delegation.created' && event.type !== 'delegation.return.requested') {
          return
        }
        let conv = this.store.getConversation(del.conversationId)
        if (!conv) {
          await this.syncMeta().catch(() => undefined)
          conv = this.store.getConversation(del.conversationId)
        }
        const me = this.store.getMe()
        if (!conv || !me) {
          return
        }
        if (event.type === 'delegation.created') {
          void this.dispatcher.handleIncomingDelegation(conv, del, me.id)
        } else {
          void this.dispatcher.handleDelegationReturnRequested(
            conv,
            {
              delegation: del,
              outcome: typeof p.outcome === 'string' ? p.outcome : 'completed',
              childReplyMessageId:
                typeof p.childReplyMessageId === 'string' ? p.childReplyMessageId : null,
              summaryText: typeof p.summaryText === 'string' ? p.summaryText : ''
            },
            me.id
          )
        }
        return
      }
      case 'message.created': {
        if (!isSocialMessage(p.message)) {
          return
        }
        const msg = p.message
        this.store.upsertMessages([msg])
        this.notifyChanged()
        let conv = this.store.getConversation(msg.conversationId)
        if (!conv) {
          await this.syncMeta().catch(() => undefined)
          conv = this.store.getConversation(msg.conversationId)
        }
        const me = this.store.getMe()
        if (conv && me) {
          void this.dispatcher.handleIncomingMessage(conv, msg, me.id)
        }
        return
      }
      case 'assistant.status': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        const assistantId = typeof p.assistantId === 'string' ? p.assistantId : ''
        if (!conversationId || !assistantId) {
          return
        }
        const prev = this.liveActivities.get(`${conversationId}:${assistantId}`)
        const replyToMessageId = typeof p.replyToMessageId === 'string' ? p.replyToMessageId : null
        const topicId =
          typeof p.topicId === 'string'
            ? p.topicId
            : (this.store.getMessageTopicId(conversationId, replyToMessageId) ??
              prev?.topicId ??
              null)
        const status = toLiveActivityStatus(p.status)
        this.upsertLiveActivity({
          conversationId,
          topicId,
          assistantId,
          assistantName:
            typeof p.assistantName === 'string'
              ? p.assistantName
              : (prev?.assistantName ?? 'Assistant'),
          ownerUserId:
            typeof p.ownerUserId === 'string' ? p.ownerUserId : (prev?.ownerUserId ?? ''),
          replyToMessageId,
          status,
          detail: typeof p.detail === 'string' ? p.detail : '',
          streamText: status === 'thinking' ? (prev?.streamText ?? '') : '',
          updatedAt: Date.now()
        })
        return
      }
      case 'assistant.stream_delta': {
        const conversationId = typeof p.conversationId === 'string' ? p.conversationId : ''
        const assistantId = typeof p.assistantId === 'string' ? p.assistantId : ''
        if (!conversationId || !assistantId) {
          return
        }
        const done = Boolean(p.done)
        const prev = this.liveActivities.get(`${conversationId}:${assistantId}`)
        const replyToMessageId = typeof p.replyToMessageId === 'string' ? p.replyToMessageId : null
        const topicId =
          typeof p.topicId === 'string'
            ? p.topicId
            : (this.store.getMessageTopicId(conversationId, replyToMessageId) ??
              prev?.topicId ??
              null)
        this.upsertLiveActivity({
          conversationId,
          topicId,
          assistantId,
          assistantName: typeof p.assistantName === 'string' ? p.assistantName : 'Assistant',
          ownerUserId: typeof p.ownerUserId === 'string' ? p.ownerUserId : '',
          replyToMessageId,
          status: done ? 'idle' : 'thinking',
          detail: done ? '' : '正在回复…',
          streamText: done ? '' : typeof p.text === 'string' ? p.text : '',
          updatedAt: Date.now()
        })
      }
    }
  }
}
