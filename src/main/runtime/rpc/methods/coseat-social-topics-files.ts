import {
  CoseatSocialCreateTopicInputSchema,
  CoseatSocialDeleteGroupFileInputSchema,
  CoseatSocialDeleteTopicInputSchema,
  CoseatSocialListFilesInputSchema,
  CoseatSocialRenameTopicInputSchema,
  CoseatSocialSetLocalProjectInputSchema,
  CoseatSocialUpdateAssistantAvatarInputSchema,
  CoseatSocialUploadGroupFileInputSchema
} from '../../../../shared/external-agents/coseat-social-types'
import { runtimeCoseatSocialService } from '../../../external-agent-gateway/coseat-social-service'
import { assertBotGroupOwner } from './bot-groups'
import { defineMethod, notShared } from '../core'

export const COSEAT_SOCIAL_TOPICS_FILES_METHODS = [
  defineMethod({
    name: 'bots.external.social.createTopic',
    ...notShared('workspace'),
    params: CoseatSocialCreateTopicInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const topic = await service.collab.createTopic(params.conversationId, params.title)
      return { topic, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.renameTopic',
    ...notShared('workspace'),
    params: CoseatSocialRenameTopicInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const topic = await service.collab.renameTopic(
        params.conversationId,
        params.topicId,
        params.title
      )
      return { topic, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.deleteTopic',
    ...notShared('workspace'),
    params: CoseatSocialDeleteTopicInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const deleted = await service.collab.deleteTopic(params.conversationId, params.topicId)
      return { deleted, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.listFiles',
    ...notShared('workspace'),
    params: CoseatSocialListFilesInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const files = await runtimeCoseatSocialService(context.runtime).http.listGroupFiles(
        params.conversationId
      )
      return { files }
    }
  }),
  defineMethod({
    name: 'bots.external.social.uploadGroupFile',
    ...notShared('workspace'),
    params: CoseatSocialUploadGroupFileInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const file = await runtimeCoseatSocialService(context.runtime).http.uploadGroupFile(params)
      return { file }
    }
  }),
  defineMethod({
    name: 'bots.external.social.deleteGroupFile',
    ...notShared('workspace'),
    params: CoseatSocialDeleteGroupFileInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const deleted = await runtimeCoseatSocialService(context.runtime).http.deleteGroupFile(
        params.conversationId,
        params.attachmentId
      )
      return { deleted }
    }
  }),
  defineMethod({
    name: 'bots.external.social.setLocalProject',
    ...notShared('workspace'),
    params: CoseatSocialSetLocalProjectInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const link = service.collab.setLocalProjectLink(params)
      return { link, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.updateAssistantAvatar',
    ...notShared('workspace'),
    params: CoseatSocialUpdateAssistantAvatarInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.collab.updateAssistantAvatar(
        params.conversationId,
        params.assistantId,
        params.avatarUrl
      )
      return { snapshot: service.getSnapshot() }
    }
  })
] as const
