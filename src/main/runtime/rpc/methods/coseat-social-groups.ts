import {
  CoseatSocialAddGroupAssistantInputSchema,
  CoseatSocialCancelDelegationInputSchema,
  CoseatSocialConversationIdInputSchema,
  CoseatSocialCreateGroupInputSchema,
  CoseatSocialDecideApprovalInputSchema,
  CoseatSocialInviteMembersInputSchema,
  CoseatSocialRemoveGroupAssistantInputSchema,
  CoseatSocialRemoveMemberInputSchema,
  CoseatSocialRenameGroupInputSchema,
  CoseatSocialUpdateAssistantPolicyInputSchema
} from '../../../../shared/external-agents/coseat-social-types'
import { runtimeCoseatSocialService } from '../../../external-agent-gateway/coseat-social-service'
import { assertBotGroupOwner } from './bot-groups'
import { defineMethod, notShared } from '../core'

export const COSEAT_SOCIAL_GROUP_METHODS = [
  defineMethod({
    name: 'bots.external.social.createGroup',
    ...notShared('workspace'),
    params: CoseatSocialCreateGroupInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const conversation = await service.createCollabGroup(params)
      return { conversation, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.renameGroup',
    ...notShared('workspace'),
    params: CoseatSocialRenameGroupInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const conversation = await service.renameCollabGroup(params.conversationId, params.name)
      return { conversation, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.inviteMembers',
    ...notShared('workspace'),
    params: CoseatSocialInviteMembersInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const conversation = await service.inviteMembers(params.conversationId, params.memberUserIds)
      return { conversation, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.removeMember',
    ...notShared('workspace'),
    params: CoseatSocialRemoveMemberInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.removeMember(params.conversationId, params.userId)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.disbandGroup',
    ...notShared('workspace'),
    params: CoseatSocialConversationIdInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.disbandGroup(params.conversationId)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.addAssistant',
    ...notShared('workspace'),
    params: CoseatSocialAddGroupAssistantInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const assistant = await service.addGroupAssistant({
        conversationId: params.conversationId,
        ...params.assistant
      })
      return { assistant, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.updateAssistantPolicy',
    ...notShared('workspace'),
    params: CoseatSocialUpdateAssistantPolicyInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.updateAssistantPolicy(params)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.removeAssistant',
    ...notShared('workspace'),
    params: CoseatSocialRemoveGroupAssistantInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      await service.removeGroupAssistant(params.conversationId, params.assistantId)
      return { snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.decideApproval',
    ...notShared('workspace'),
    params: CoseatSocialDecideApprovalInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const ok = await service.decideApproval(params.approvalId, params.decision)
      return { ok, snapshot: service.getSnapshot() }
    }
  }),
  defineMethod({
    name: 'bots.external.social.cancelDelegation',
    ...notShared('workspace'),
    params: CoseatSocialCancelDelegationInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const service = runtimeCoseatSocialService(context.runtime)
      const cancelled = await service.cancelDelegation(params.conversationId, params.delegationId)
      return { cancelled, snapshot: service.getSnapshot() }
    }
  })
] as const
