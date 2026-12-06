import type {
  ExternalGatewayConfigureEdgeInput,
  ExternalGatewayStatus,
  ExternalRelayMode
} from '../../shared/external-agents/external-agent-types'
import type { ExternalEdgeTunnelClient, TunnelConnectionTarget } from './edge-tunnel-client'
import { type ExternalAgentGatewayStore, resolveEffectiveRelayMode } from './gateway-store'
import {
  buildRelayWorkspaceBaseUrl,
  resolveManagedRelayBaseUrl,
  revokeManagedWorkspace
} from './managed-relay-config'

export function resolveGatewayRelayMode(store: ExternalAgentGatewayStore): ExternalRelayMode {
  return resolveEffectiveRelayMode(store.readEdgeConfig(), Boolean(resolveManagedRelayBaseUrl()))
}

export function resolveGatewayTunnelTarget(
  store: ExternalAgentGatewayStore
): TunnelConnectionTarget {
  const mode = resolveGatewayRelayMode(store)
  const edge = store.readEdgeConfig()
  if (mode === 'local') {
    return null
  }
  if (mode === 'custom') {
    if (!edge.edgeBaseUrl || !edge.edgeWorkspaceId || !edge.edgeTunnelSecret) {
      return null
    }
    return {
      mode: 'custom',
      edgeBaseUrl: edge.edgeBaseUrl,
      workspaceId: edge.edgeWorkspaceId,
      secret: edge.edgeTunnelSecret
    }
  }
  const managedBase = resolveManagedRelayBaseUrl()
  if (!managedBase) {
    return null
  }
  if (!edge.managedRelayActivated && store.listAgents().length === 0) {
    return null
  }
  const identity = store.inbox.ensureManagedIdentity()
  return {
    mode: 'managed',
    edgeBaseUrl: managedBase,
    workspaceId: identity.workspaceId,
    secret: identity.tunnelSecret
  }
}

export function resolveEffectivePublicBaseUrl(
  store: ExternalAgentGatewayStore,
  localBaseUrl: string
): string {
  const mode = resolveGatewayRelayMode(store)
  const edge = store.readEdgeConfig()
  if (mode === 'managed') {
    const managedBase = resolveManagedRelayBaseUrl()
    const active = edge.managedRelayActivated || store.listAgents().length > 0
    if (managedBase && active && edge.managedWorkspaceId) {
      return buildRelayWorkspaceBaseUrl(managedBase, edge.managedWorkspaceId)
    }
    return localBaseUrl
  }
  if (mode === 'custom' && edge.edgeBaseUrl && edge.edgeWorkspaceId) {
    return buildRelayWorkspaceBaseUrl(edge.edgeBaseUrl, edge.edgeWorkspaceId)
  }
  return localBaseUrl
}

export function activateManagedRelayIfSelected(
  store: ExternalAgentGatewayStore,
  edgeTunnel: ExternalEdgeTunnelClient
): void {
  if (resolveGatewayRelayMode(store) !== 'managed' || !resolveManagedRelayBaseUrl()) {
    return
  }
  store.inbox.ensureManagedIdentity()
  store.inbox.setManagedRelayActivated(true)
  if (edgeTunnel.getStatus().state === 'disabled') {
    edgeTunnel.reconfigure()
  }
}

export function buildExternalGatewayStatus(
  store: ExternalAgentGatewayStore,
  edgeTunnel: ExternalEdgeTunnelClient,
  localBaseUrl: string
): ExternalGatewayStatus {
  const edge = store.readEdgeConfig()
  const managedRelayBaseUrl = resolveManagedRelayBaseUrl()
  const relayMode = resolveEffectiveRelayMode(edge, Boolean(managedRelayBaseUrl))
  const tunnel = edgeTunnel.getStatus()
  return {
    localBaseUrl,
    relayMode,
    managedRelayAvailable: Boolean(managedRelayBaseUrl),
    managedRelayBaseUrl,
    managedWorkspaceId: edge.managedWorkspaceId,
    edgeBaseUrl: edge.edgeBaseUrl,
    edgeWorkspaceId: edge.edgeWorkspaceId,
    hasEdgeTunnelSecret: Boolean(edge.edgeTunnelSecret),
    tunnelState: tunnel.state,
    tunnelLastError: tunnel.lastError,
    effectivePublicBaseUrl: resolveEffectivePublicBaseUrl(store, localBaseUrl),
    activeAgentCount: store.listAgents().length
  }
}

export async function applyExternalEdgeConfiguration(
  store: ExternalAgentGatewayStore,
  edgeTunnel: ExternalEdgeTunnelClient,
  input: ExternalGatewayConfigureEdgeInput,
  resolveCloudAccessToken?: () => Promise<string | null>
): Promise<void> {
  if (input.resetManagedIdentity) {
    const { previous } = store.inbox.rotateManagedIdentity()
    const managedBase = resolveManagedRelayBaseUrl()
    if (previous && managedBase) {
      const cloudAccessToken = resolveCloudAccessToken
        ? await resolveCloudAccessToken().catch(() => null)
        : null
      await revokeManagedWorkspace(
        managedBase,
        previous.workspaceId,
        previous.tunnelSecret,
        fetch,
        cloudAccessToken
      )
    }
    if (!input.relayMode) {
      store.saveEdgeConfig({ relayMode: 'managed' })
    }
  }
  store.saveEdgeConfig({
    relayMode: input.relayMode,
    edgeBaseUrl: input.edgeBaseUrl,
    edgeWorkspaceId: input.edgeWorkspaceId,
    edgeTunnelSecret: input.edgeTunnelSecret
  })
  if (resolveGatewayRelayMode(store) === 'managed' && resolveManagedRelayBaseUrl()) {
    store.inbox.ensureManagedIdentity()
    store.inbox.setManagedRelayActivated(true)
  }
  edgeTunnel.reconfigure()
}
