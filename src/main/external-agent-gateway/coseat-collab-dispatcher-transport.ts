import type {
  CoseatAssistantLiveActivity,
  CoseatSocialDelegation,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import type { CollabDispatcherTransport } from './coseat-collab-bot-dispatcher'
import type { CoseatSocialEventRouter } from './coseat-social-event-handler'
import type { CoseatSocialHttpClient } from './coseat-social-http-client'
import type { CoseatSocialStore } from './coseat-social-store'
import type { CoseatSocialWsClient } from './coseat-social-ws-client'

export function toLiveActivityStatus(raw: unknown): CoseatAssistantLiveActivity['status'] {
  if (
    raw === 'thinking' ||
    raw === 'awaiting_owner_approval' ||
    raw === 'blocked_owner_only' ||
    raw === 'offline' ||
    raw === 'error' ||
    raw === 'idle'
  ) {
    return raw
  }
  return 'thinking'
}

export function createCollabDispatcherTransport(deps: {
  store: CoseatSocialStore
  http: CoseatSocialHttpClient
  getWsClient: () => CoseatSocialWsClient
  getEvents: () => CoseatSocialEventRouter
  bumpAndNotify: () => void
}): CollabDispatcherTransport {
  return {
    claimTurn: async (conversationId, assistantId, messageId) => {
      const res = await deps.http.json<{ claimed: boolean }>(
        `/v1/social/conversations/${conversationId}/assistants/${assistantId}/claim-turn`,
        { method: 'POST', body: JSON.stringify({ messageId, ttlMs: 120_000 }) }
      )
      return Boolean(res.claimed)
    },
    publishStatus: (input) => {
      deps.getWsClient().sendFrame({ type: 'assistant.status.publish', ...input })
      const asst = deps.store
        .getConversation(input.conversationId)
        ?.assistants.find((a) => a.id === input.assistantId)
      if (asst) {
        const events = deps.getEvents()
        const topicId =
          input.topicId !== undefined
            ? input.topicId
            : deps.store.getMessageTopicId(input.conversationId, input.replyToMessageId)
        events.upsertLiveActivity({
          conversationId: input.conversationId,
          topicId,
          assistantId: input.assistantId,
          assistantName: asst.displayName,
          ownerUserId: asst.ownerUserId,
          replyToMessageId: input.replyToMessageId,
          status: toLiveActivityStatus(input.status),
          detail: input.detail ?? '',
          streamText:
            input.status === 'thinking'
              ? (events.liveActivities.get(`${input.conversationId}:${input.assistantId}`)
                  ?.streamText ?? '')
              : '',
          updatedAt: Date.now()
        })
      }
    },
    publishStreamDelta: (input) => {
      deps.getWsClient().sendFrame({ type: 'assistant.stream_delta.publish', ...input })
      const asst = deps.store
        .getConversation(input.conversationId)
        ?.assistants.find((a) => a.id === input.assistantId)
      if (asst) {
        const topicId =
          input.topicId !== undefined
            ? input.topicId
            : deps.store.getMessageTopicId(input.conversationId, input.replyToMessageId)
        deps.getEvents().upsertLiveActivity({
          conversationId: input.conversationId,
          topicId,
          assistantId: input.assistantId,
          assistantName: asst.displayName,
          ownerUserId: asst.ownerUserId,
          replyToMessageId: input.replyToMessageId,
          status: input.done ? 'idle' : 'thinking',
          detail: input.done ? '' : `${asst.displayName} 正在回复…`,
          streamText: input.done ? '' : input.text,
          updatedAt: Date.now()
        })
      }
    },
    commitAssistantReply: async (input) => {
      const res = await deps.http.json<{ message: CoseatSocialMessage }>(
        `/v1/social/conversations/${input.conversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            topicId: input.topicId ?? null,
            clientMessageId: input.clientMessageId,
            senderType: 'assistant',
            assistantId: input.assistantId,
            replyToMessageId: input.replyToMessageId,
            contentMd: input.contentMd,
            ...(input.attachmentIds?.length ? { attachmentIds: input.attachmentIds } : {}),
            ...(input.delegationId ? { delegationId: input.delegationId } : {}),
            ...(input.delegationRole ? { delegationRole: input.delegationRole } : {}),
            ...(input.delegations?.length ? { delegations: input.delegations } : {})
          })
        }
      )
      if (res.message) {
        deps.store.upsertMessages([res.message])
        deps.bumpAndNotify()
      }
    },
    updateDelegationStatus: async (input) => {
      const res = await deps.http.json<{ delegation?: CoseatSocialDelegation | null }>(
        `/v1/social/conversations/${input.conversationId}/delegations/${input.delegationId}/status`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: input.status,
            detail: input.detail ?? ''
          })
        }
      )
      if (res.delegation) {
        deps.store.upsertDelegation(res.delegation)
        deps.bumpAndNotify()
      }
    },
    commitSystemNotice: async (input) => {
      const res = await deps.http.json<{ message: CoseatSocialMessage }>(
        `/v1/social/conversations/${input.conversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            topicId: input.topicId ?? null,
            clientMessageId: input.clientMessageId,
            senderType: 'system',
            assistantId: input.assistantId,
            replyToMessageId: input.replyToMessageId,
            contentMd: input.contentMd
          })
        }
      )
      if (res.message) {
        deps.store.upsertMessages([res.message])
        deps.bumpAndNotify()
      }
    },
    listGroupFiles: (conversationId) => deps.http.listGroupFiles(conversationId),
    downloadAttachmentBuffer: (attachmentId) => deps.http.downloadAttachmentBuffer(attachmentId),
    uploadAssistantAttachment: (input) => deps.http.uploadImageAttachment(input),
    notifyChanged: deps.bumpAndNotify
  }
}
