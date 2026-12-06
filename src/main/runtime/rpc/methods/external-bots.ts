import {
  ExternalBotCreatePairingInputSchema,
  ExternalBotIdInputSchema,
  ExternalBotUpdateProfileInputSchema,
  ExternalBotUpdateWakeInputSchema,
  ExternalGatewayConfigureEdgeInputSchema
} from '../../../../shared/external-agents/external-agent-types'
import {
  CoseatCloudGetAccountInputSchema,
  CoseatCloudUpdateProfileInputSchema
} from '../../../../shared/external-agents/coseat-cloud-auth-types'
import { SmartRouterConfigUpdateInputSchema } from '../../../../shared/external-agents/smart-router-types'
import {
  getCoseatCloudAccountStatus,
  signInCoseatCloudAccount,
  signOutCoseatCloudAccount,
  updateCoseatCloudProfile
} from '../../../external-agent-gateway/coseat-cloud-auth'
import { runtimeExternalAgentGateway } from '../../../external-agent-gateway/external-agent-gateway-service'
import { runtimeCoseatSocialService } from '../../../external-agent-gateway/coseat-social-service'
import {
  inspectSmartRouterConfig,
  saveSmartRouterConfig
} from '../../../external-agent-gateway/smart-router-config'
import { assertBotGroupOwner } from './bot-groups'
import { defineMethod, notShared } from '../core'

export const EXTERNAL_BOT_METHODS = [
  defineMethod({
    name: 'bots.external.list',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => ({
      agents: await runtimeExternalAgentGateway(context.runtime).listAgents()
    })
  }),
  defineMethod({
    name: 'bots.external.createPairingCode',
    ...notShared('workspace'),
    params: ExternalBotCreatePairingInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const account = await getCoseatCloudAccountStatus({ refreshRemote: false })
      if (!account.signedIn) {
        throw new Error('Sign in to Coseat to pair external assistants.')
      }
      return {
        pairing: await runtimeExternalAgentGateway(context.runtime).createPairingCode(params)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.updateProfile',
    ...notShared('workspace'),
    params: ExternalBotUpdateProfileInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        agent: await runtimeExternalAgentGateway(context.runtime).updateProfile(params)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.updateWake',
    ...notShared('workspace'),
    params: ExternalBotUpdateWakeInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        agent: await runtimeExternalAgentGateway(context.runtime).updateWake(params)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.testWake',
    ...notShared('workspace'),
    params: ExternalBotIdInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        result: await runtimeExternalAgentGateway(context.runtime).testWake(params.agentId)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.remove',
    ...notShared('workspace'),
    params: ExternalBotIdInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return runtimeExternalAgentGateway(context.runtime).removeAgent(params.agentId)
    }
  }),
  defineMethod({
    name: 'bots.external.gatewayStatus',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => ({
      status: await runtimeExternalAgentGateway(context.runtime).getStatus()
    })
  }),
  defineMethod({
    name: 'bots.external.ensureRelay',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => ({
      status: await runtimeExternalAgentGateway(context.runtime).ensureRelayReady()
    })
  }),
  defineMethod({
    name: 'bots.external.configureEdge',
    ...notShared('workspace'),
    params: ExternalGatewayConfigureEdgeInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        status: await runtimeExternalAgentGateway(context.runtime).configureEdge(params)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.getSmartRouterConfig',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => {
      assertBotGroupOwner(context)
      return {
        config: await inspectSmartRouterConfig()
      }
    }
  }),
  defineMethod({
    name: 'bots.external.saveSmartRouterConfig',
    ...notShared('workspace'),
    params: SmartRouterConfigUpdateInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        config: await saveSmartRouterConfig(params)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.getCloudAccount',
    ...notShared('workspace'),
    params: CoseatCloudGetAccountInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        account: await getCoseatCloudAccountStatus({
          refreshRemote: params.refreshRemote ?? false
        })
      }
    }
  }),
  defineMethod({
    name: 'bots.external.signInCloudAccount',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => {
      assertBotGroupOwner(context)
      const account = await signInCoseatCloudAccount()
      if (account.signedIn) {
        void runtimeCoseatSocialService(context.runtime).refreshAuthAndConnect()
        runtimeExternalAgentGateway(context.runtime).handleCloudAuthChanged(true)
      }
      return { account }
    }
  }),
  defineMethod({
    name: 'bots.external.signOutCloudAccount',
    ...notShared('workspace'),
    params: null,
    handler: async (_params, context) => {
      assertBotGroupOwner(context)
      const account = await signOutCoseatCloudAccount()
      runtimeCoseatSocialService(context.runtime).handleSignedOut()
      runtimeExternalAgentGateway(context.runtime).handleCloudAuthChanged(false)
      return { account }
    }
  }),
  defineMethod({
    name: 'bots.external.updateCloudProfile',
    ...notShared('workspace'),
    params: CoseatCloudUpdateProfileInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      return {
        account: await updateCoseatCloudProfile(params)
      }
    }
  })
] as const
