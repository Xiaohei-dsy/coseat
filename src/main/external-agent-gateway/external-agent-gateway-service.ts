import path from 'node:path'
import {
  externalDirectMember,
  type ExternalAgentPlatform,
  type ExternalAgentRecord,
  type ExternalCliSandboxMode,
  type ExternalGatewayConfigureEdgeInput,
  type ExternalGatewayStatus,
  type ExternalPairingCode,
  type ExternalTransportMode
} from '../../shared/external-agents/external-agent-types'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { markBotGroupRoomUnreadByGroupId, runtimeBotGroups } from '../bots/bot-group-runtime'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { getValidCoseatAccessToken } from './coseat-cloud-auth'
import { ExternalEdgeTunnelClient } from './edge-tunnel-client'
import { ExternalGroupBridge } from './external-group-bridge'
import { setExternalGroupGatewayHooks } from './external-group-hooks'
import { handOffExternalReplyMentions } from './external-mention-handoff'
import { advanceGroupMentionStagesIfSettled } from './group-mention-stages'
import { ExternalGatewayHttpServer } from './gateway-http-server'
import { ExternalAgentGatewayStore } from './gateway-store'
import { buildInstallUrl, buildPairingSetupPrompt } from './install-guides'
import {
  activateManagedRelayIfSelected,
  applyExternalEdgeConfiguration,
  buildExternalGatewayStatus,
  resolveEffectivePublicBaseUrl,
  resolveGatewayRelayMode,
  resolveGatewayTunnelTarget
} from './relay-config-controller'
import { ExternalWakeDispatcher, validateWakeUrl, type WakeDispatchResult } from './wake-dispatcher'

const gateways = new WeakMap<OrcaRuntimeService, ExternalAgentGatewayService>()

export function runtimeExternalAgentGateway(
  runtime: OrcaRuntimeService
): ExternalAgentGatewayService {
  let service = gateways.get(runtime)
  if (!service) {
    service = new ExternalAgentGatewayService(runtime)
    gateways.set(runtime, service)
  }
  return service
}

export class ExternalAgentGatewayService {
  readonly store: ExternalAgentGatewayStore
  readonly wakeDispatcher: ExternalWakeDispatcher
  readonly bridge: ExternalGroupBridge
  readonly httpServer: ExternalGatewayHttpServer
  readonly edgeTunnel: ExternalEdgeTunnelClient
  private startPromise: Promise<string> | null = null

  constructor(private readonly runtime: OrcaRuntimeService) {
    const dbPath = path.join(getAppEnvironment().getPath('userData'), 'external-agent-gateway.db')
    this.store = new ExternalAgentGatewayStore(dbPath)
    const notifyChanged = () => {
      this.runtime.notifyBotsChanged({ kinds: ['bot', 'groups'] })
    }
    this.wakeDispatcher = new ExternalWakeDispatcher(this.store, fetch, notifyChanged)
    this.edgeTunnel = new ExternalEdgeTunnelClient(
      this.store,
      () => this.httpServer.baseUrl(),
      notifyChanged,
      () => resolveGatewayTunnelTarget(this.store),
      async (options) => (await getValidCoseatAccessToken(options))?.accessToken ?? null
    )
    this.bridge = new ExternalGroupBridge(
      this.store,
      () => {
        const groups = runtimeBotGroups(this.runtime)
        return {
          store: groups.store,
          queues: groups.queues,
          changed: (groupId) => groups.changed(groupId),
          markUnread: (groupId) => markBotGroupRoomUnreadByGroupId(this.runtime, groupId),
          handOffMentions: (input) => handOffExternalReplyMentions({ groups, ...input }),
          onStageSettled: (message) => advanceGroupMentionStagesIfSettled(groups, message)
        }
      },
      this.wakeDispatcher,
      (item) => {
        this.httpServer.notifyInboxItem(item)
        this.edgeTunnel.pushInboxItem(item)
      },
      (agentIds, groupId, requestIds) => {
        this.httpServer.notifyStop(agentIds, groupId, requestIds)
        this.edgeTunnel.pushStop(agentIds, groupId, requestIds)
      },
      () => {
        notifyChanged()
        this.edgeTunnel.syncMetadata()
      }
    )
    this.httpServer = new ExternalGatewayHttpServer(
      this.store,
      this.bridge,
      this.wakeDispatcher,
      () => this.effectivePublicBaseUrl(),
      () => {
        notifyChanged()
        this.edgeTunnel.syncMetadata()
      }
    )
    setExternalGroupGatewayHooks(this.runtime, {
      ...this.bridge.hooks,
      // Emit botsChanged even before the first assistant is paired so tunnel status & pairing cards update live.
      hasExternalAgents: () =>
        this.bridge.hooks.hasExternalAgents() ||
        this.edgeTunnel.getStatus().state !== 'disabled' ||
        this.edgeTunnel.getStatus().lastError !== null ||
        this.store.readEdgeConfig().managedRelayActivated ||
        this.store.listActivePairingCodes().length > 0
    })
  }

  ensureStarted(): Promise<string> {
    if (!this.startPromise) {
      const preferredPort = this.store.readEdgeConfig().localPort ?? 0
      this.startPromise = this.httpServer
        .start(preferredPort)
        .then((baseUrl) => {
          this.edgeTunnel.reconfigure()
          return baseUrl
        })
        .catch((error: unknown) => {
          this.startPromise = null
          throw error
        })
    }
    return this.startPromise
  }

  effectivePublicBaseUrl(): string {
    return resolveEffectivePublicBaseUrl(this.store, this.httpServer.baseUrl())
  }

  async ensureRelayReady(): Promise<ExternalGatewayStatus> {
    await this.ensureStarted()
    activateManagedRelayIfSelected(this.store, this.edgeTunnel)
    return this.getStatus()
  }

  private connectedAgentIds(): ReadonlySet<string> {
    return new Set([...this.httpServer.connectedAgentIds(), ...this.edgeTunnel.connectedAgentIds()])
  }

  async listAgents(): Promise<ExternalAgentRecord[]> {
    await this.ensureStarted()
    return this.store.listAgents(this.connectedAgentIds())
  }

  async createPairingCode(input: {
    platform: ExternalAgentPlatform
    suggestedName?: string
    role?: string | null
    ttlMinutes?: number
    transportMode?: ExternalTransportMode
    sandboxMode?: ExternalCliSandboxMode
  }): Promise<ExternalPairingCode> {
    await this.ensureStarted()
    activateManagedRelayIfSelected(this.store, this.edgeTunnel)
    const created = this.store.createPairingCode({
      platform: input.platform,
      suggestedName: input.suggestedName,
      role: input.role,
      ttlMs: (input.ttlMinutes ?? 30) * 60 * 1000
    })
    this.edgeTunnel.syncMetadata()
    const baseUrl = this.effectivePublicBaseUrl()
    return {
      code: created.code,
      platform: created.platform,
      suggestedName: created.suggestedName,
      expiresAt: created.expiresAt,
      installUrl: buildInstallUrl(
        baseUrl,
        created.platform,
        input.transportMode,
        input.sandboxMode
      ),
      setupPrompt: buildPairingSetupPrompt(
        created.platform,
        baseUrl,
        created.code,
        input.transportMode,
        created.suggestedName,
        input.sandboxMode
      )
    }
  }

  async updateProfile(input: {
    agentId: string
    name?: string
    role?: string | null
  }): Promise<ExternalAgentRecord> {
    await this.ensureStarted()
    const updated = this.store.updateAgentProfile(input)
    if (!updated) {
      throw new Error('External assistant not found.')
    }
    if (input.name !== undefined) {
      const groups = runtimeBotGroups(this.runtime)
      for (const group of groups.store.list()) {
        if (group.externalMembers?.some((member) => member.externalAgentId === input.agentId)) {
          const isDirect = externalDirectMember(group)?.externalAgentId === input.agentId
          await groups.update({
            groupId: group.id,
            revision: group.revision,
            ...(isDirect ? { name: updated.name } : {}),
            externalAgentIds: group.externalMembers.map((member) => member.externalAgentId)
          })
        }
      }
    }
    this.edgeTunnel.syncMetadata()
    this.runtime.notifyBotsChanged({ kinds: ['bot', 'groups'] })
    return (
      this.store.getAgent(input.agentId, this.connectedAgentIds().has(input.agentId)) ?? updated
    )
  }

  async updateWake(input: {
    agentId: string
    url: string | null
    secret?: string
    enabled?: boolean
  }): Promise<ExternalAgentRecord> {
    await this.ensureStarted()
    if (input.url) {
      validateWakeUrl(input.url)
    }
    const updated = this.store.updateWakeConfig(input)
    if (!updated) {
      throw new Error('External assistant not found.')
    }
    this.runtime.notifyBotsChanged({ kinds: ['bot'] })
    return updated
  }

  async testWake(agentId: string): Promise<WakeDispatchResult> {
    await this.ensureStarted()
    return this.wakeDispatcher.dispatch({ agentId, isTest: true })
  }

  async removeAgent(agentId: string): Promise<{ removed: boolean }> {
    await this.ensureStarted()
    const removed = this.store.revokeAgent(agentId)
    if (removed) {
      const groups = runtimeBotGroups(this.runtime)
      for (const group of groups.store.list()) {
        if (group.externalMembers?.some((member) => member.externalAgentId === agentId)) {
          await groups.update({
            groupId: group.id,
            revision: group.revision,
            externalAgentIds: group.externalMembers
              .filter((member) => member.externalAgentId !== agentId)
              .map((member) => member.externalAgentId)
          })
        }
      }
      this.edgeTunnel.syncMetadata()
      this.runtime.notifyBotsChanged({ kinds: ['bot', 'groups'] })
    }
    return { removed }
  }

  async getStatus(): Promise<ExternalGatewayStatus> {
    await this.ensureStarted()
    return buildExternalGatewayStatus(this.store, this.edgeTunnel, this.httpServer.baseUrl())
  }

  async configureEdge(input: ExternalGatewayConfigureEdgeInput): Promise<ExternalGatewayStatus> {
    await this.ensureStarted()
    await applyExternalEdgeConfiguration(
      this.store,
      this.edgeTunnel,
      input,
      async () => (await getValidCoseatAccessToken())?.accessToken ?? null
    )
    return this.getStatus()
  }

  handleCloudAuthChanged(signedIn: boolean): void {
    if (resolveGatewayRelayMode(this.store) !== 'managed') {
      return
    }
    if (!signedIn) {
      this.edgeTunnel.disconnect()
      return
    }
    if (resolveGatewayTunnelTarget(this.store)) {
      this.edgeTunnel.reconfigure()
    }
  }

  async dispose(): Promise<void> {
    this.edgeTunnel.dispose()
    this.bridge.dispose()
    await this.httpServer.stop()
    this.store.close()
  }
}
