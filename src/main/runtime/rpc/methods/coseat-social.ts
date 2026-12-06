import {
  CoseatSocialGetAttachmentInputSchema,
  CoseatSocialListMessagesInputSchema,
  CoseatSocialLookupInputSchema,
  CoseatSocialMarkReadInputSchema,
  CoseatSocialRespondFriendRequestInputSchema,
  CoseatSocialSendFriendRequestInputSchema,
  CoseatSocialSendMessageInputSchema,
  CoseatSocialSubmitReportInputSchema,
  CoseatSocialTargetUserInputSchema,
  CoseatSocialToggleReactionInputSchema,
  CoseatSocialUploadImageInputSchema
} from '../../../../shared/external-agents/coseat-social-types'
import { runtimeCoseatSocialService } from '../../../external-agent-gateway/coseat-social-service'
import { assertBotGroupOwner } from './bot-groups'
import { COSEAT_SOCIAL_GROUP_METHODS } from './coseat-social-groups'
import { COSEAT_SOCIAL_TOPICS_FILES_METHODS } from './coseat-social-topics-files'
import { defineMethod, notShared } from '../core'

export const COSEAT_SOCIAL_METHODS = [
  ...COSEAT_SOCIAL_GROUP_METHODS,
  ...COSEAT_SOCIAL_TOPICS_FILES_METHODS,
  defineMethod({
    name: 'bots.external.social.snapshot',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => {
      assertBotGroupOwner(context)
      return { snapshot: runtimeCoseatSocialService(context.runtime).getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.sync',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => {
      assertBotGroupOwner(context)
      return {
        snapshot: await runtimeCoseatSocialService(context.runtime).syncAll({
          catchUpMessages: true
        })
      }
    }
  }),
  defineMethod({
    name: 'bots.external.social.lookupUser',
    ...notShared('workspace'),
    params: CoseatSocialLookupInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return { result: await runtimeCoseatSocialService(context.runtime).lookupUser(params.query) }
    }
  }),
  defineMethod({
    name: 'bots.external.social.sendFriendRequest',
    ...notShared('workspace'),
    params: CoseatSocialSendFriendRequestInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.sendFriendRequest(params.targetUserId, params.message)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.respondFriendRequest',
    ...notShared('workspace'),
    params: CoseatSocialRespondFriendRequestInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const res = await service.respondFriendRequest(params.requestId, params.action)
      return { dmConversation: res.dmConversation, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.removeFriend',
    ...notShared('workspace'),
    params: CoseatSocialTargetUserInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.removeFriend(params.targetUserId)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.blockUser',
    ...notShared('workspace'),
    params: CoseatSocialTargetUserInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.blockUser(params.targetUserId)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.unblockUser',
    ...notShared('workspace'),
    params: CoseatSocialTargetUserInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.unblockUser(params.targetUserId)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.listMessages',
    ...notShared('workspace'),
    params: CoseatSocialListMessagesInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const topicFilter =
        params.topicId !== undefined ? { topicId: params.topicId ?? null } : undefined
      const messages = await runtimeCoseatSocialService(context.runtime).listMessages(
        params.conversationId,
        params.afterSeq ?? 0,
        params.limit ?? 200,
        topicFilter
      )
      return { messages }
    }
  }),
  defineMethod({
    name: 'bots.external.social.sendMessage',
    ...notShared('workspace'),
    params: CoseatSocialSendMessageInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const message = await runtimeCoseatSocialService(context.runtime).sendMessage(params)
      return { message }
    }
  }),
  defineMethod({
    name: 'bots.external.social.markRead',
    ...notShared('workspace'),
    params: CoseatSocialMarkReadInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      await runtimeCoseatSocialService(context.runtime).markRead(
        params.conversationId,
        params.lastReadSeq,
        params.topicId
      )
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.external.social.uploadImage',
    ...notShared('workspace'),
    params: CoseatSocialUploadImageInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const attachment = await runtimeCoseatSocialService(context.runtime).uploadImageAttachment(
        params
      )
      return { attachment }
    }
  }),
  defineMethod({
    name: 'bots.external.social.getAttachment',
    ...notShared('workspace'),
    params: CoseatSocialGetAttachmentInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return runtimeCoseatSocialService(context.runtime).getAttachmentDataUrl(params.attachmentId)
    }
  }),
  defineMethod({
    name: 'bots.external.social.toggleReaction',
    ...notShared('workspace'),
    params: CoseatSocialToggleReactionInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const reactions = await runtimeCoseatSocialService(context.runtime).toggleReaction(
        params.conversationId,
        params.messageId,
        params.emoji
      )
      return { reactions }
    }
  }),
  defineMethod({
    name: 'bots.external.social.submitReport',
    ...notShared('workspace'),
    params: CoseatSocialSubmitReportInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return runtimeCoseatSocialService(context.runtime).submitReport(params)
    }
  })
] as const
