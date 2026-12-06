import { useCallback, useEffect, useState } from 'react'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import { refreshBotGroups } from '@/lib/bot-group-list'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import {
  externalDirectMember,
  type ExternalAgentPlatform,
  type ExternalAgentRecord,
  type ExternalCliSandboxMode,
  type ExternalGatewayConfigureEdgeInput,
  type ExternalGatewayStatus,
  type ExternalPairingCode,
  type ExternalTransportMode
} from '../../../../shared/external-agents/external-agent-types'
import type {
  SmartRouterConfigUpdateInput,
  SmartRouterConfigView
} from '../../../../shared/external-agents/smart-router-types'
import { publishLocalSmartRouterConfigured } from './smart-router-setup-guide'

export {
  getCachedCloudAccount,
  getCloudAccount,
  onCloudAccountChanged,
  prefetchCloudAccountIfStale,
  signInCloudAccount,
  signOutCloudAccount,
  updateCloudProfile
} from './coseat-cloud-account-client'

export type ExternalWakeTestResult = {
  ok: boolean
  skipped?: 'disabled' | 'no-url' | 'rate-limited'
  status?: number
  error?: string
  circuitBroken?: boolean
}

export async function createExternalPairingCode(input: {
  platform: ExternalAgentPlatform
  suggestedName?: string
  role?: string | null
  ttlMinutes?: number
  transportMode?: ExternalTransportMode
  sandboxMode?: ExternalCliSandboxMode
}): Promise<ExternalPairingCode> {
  const { pairing } = await callRuntimeRpc<{ pairing: ExternalPairingCode }>(
    ownBotHost().target,
    'bots.external.createPairingCode',
    input
  )
  return pairing
}

export async function updateExternalAgentProfile(input: {
  agentId: string
  name?: string
  role?: string | null
}): Promise<ExternalAgentRecord> {
  const { agent } = await callRuntimeRpc<{ agent: ExternalAgentRecord }>(
    ownBotHost().target,
    'bots.external.updateProfile',
    input
  )
  refreshBotGroups()
  return agent
}

export async function updateExternalWake(input: {
  agentId: string
  url: string | null
  secret?: string
  enabled?: boolean
}): Promise<ExternalAgentRecord> {
  const { agent } = await callRuntimeRpc<{ agent: ExternalAgentRecord }>(
    ownBotHost().target,
    'bots.external.updateWake',
    input
  )
  return agent
}

export async function testExternalWake(agentId: string): Promise<ExternalWakeTestResult> {
  const { result } = await callRuntimeRpc<{ result: ExternalWakeTestResult }>(
    ownBotHost().target,
    'bots.external.testWake',
    { agentId }
  )
  return result
}

export async function removeExternalAgent(agentId: string): Promise<boolean> {
  const { removed } = await callRuntimeRpc<{ removed: boolean }>(
    ownBotHost().target,
    'bots.external.remove',
    { agentId }
  )
  return removed
}

export async function ensureExternalRelay(): Promise<ExternalGatewayStatus> {
  const { status } = await callRuntimeRpc<{ status: ExternalGatewayStatus }>(
    ownBotHost().target,
    'bots.external.ensureRelay',
    null
  )
  return status
}

export async function configureExternalEdge(
  input: ExternalGatewayConfigureEdgeInput
): Promise<ExternalGatewayStatus> {
  const { status } = await callRuntimeRpc<{ status: ExternalGatewayStatus }>(
    ownBotHost().target,
    'bots.external.configureEdge',
    input
  )
  return status
}

export async function getSmartRouterConfig(): Promise<SmartRouterConfigView> {
  const { config } = await callRuntimeRpc<{ config: SmartRouterConfigView }>(
    ownBotHost().target,
    'bots.external.getSmartRouterConfig',
    null
  )
  publishLocalSmartRouterConfigured(config.configured)
  return config
}

export async function saveSmartRouterConfig(
  input: SmartRouterConfigUpdateInput
): Promise<SmartRouterConfigView> {
  const { config } = await callRuntimeRpc<{ config: SmartRouterConfigView }>(
    ownBotHost().target,
    'bots.external.saveSmartRouterConfig',
    input
  )
  publishLocalSmartRouterConfigured(config.configured)
  return config
}

export function findExternalDirectGroup(
  agentId: string,
  groups: readonly BotGroup[]
): BotGroup | null {
  return (
    groups.find((group) => externalDirectMember(group)?.externalAgentId === agentId) ??
    groups.find(
      (group) =>
        group.members.length === 0 &&
        (group.remoteMembers?.length ?? 0) === 0 &&
        group.externalMembers?.length === 1 &&
        group.externalMembers[0].externalAgentId === agentId &&
        group.name === group.externalMembers[0].name
    ) ??
    null
  )
}

export async function openOrCreateExternalDirectChat(
  agent: ExternalAgentRecord,
  groups: readonly BotGroup[]
): Promise<BotGroup> {
  const existing = findExternalDirectGroup(agent.id, groups)
  if (existing) {
    if (existing.replyMode.kind !== 'mentions') {
      return existing
    }
    try {
      const { group: upgraded } = await callRuntimeRpc<{ group: BotGroup }>(
        ownBotHost().target,
        'bots.groups.update',
        {
          groupId: existing.id,
          revision: existing.revision,
          replyMode: { kind: 'all' }
        }
      )
      refreshBotGroups()
      return upgraded
    } catch {
      return existing
    }
  }
  const { group: created } = await callRuntimeRpc<{ group: BotGroup }>(
    ownBotHost().target,
    'bots.groups.create',
    {
      name: agent.name,
      botIds: [],
      externalAgentIds: [agent.id]
    }
  )
  try {
    const { group: updated } = await callRuntimeRpc<{ group: BotGroup }>(
      ownBotHost().target,
      'bots.groups.update',
      {
        groupId: created.id,
        revision: created.revision,
        replyMode: { kind: 'all' }
      }
    )
    refreshBotGroups()
    return updated
  } catch {
    refreshBotGroups()
    return created
  }
}

export function useExternalBots(): {
  agents: readonly ExternalAgentRecord[]
  gatewayStatus: ExternalGatewayStatus | null
  loaded: boolean
  refresh: () => void
} {
  const [agents, setAgents] = useState<ExternalAgentRecord[]>([])
  const [gatewayStatus, setGatewayStatus] = useState<ExternalGatewayStatus | null>(null)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(() => {
    void Promise.all([
      callRuntimeRpc<{ agents: ExternalAgentRecord[] }>(ownBotHost().target, 'bots.external.list'),
      callRuntimeRpc<{ status: ExternalGatewayStatus }>(
        ownBotHost().target,
        'bots.external.gatewayStatus'
      )
    ])
      .then(([listRes, statusRes]) => {
        setAgents(listRes.agents)
        setGatewayStatus(statusRes.status)
      })
      .catch(() => undefined)
      .finally(() => {
        setLoaded(true)
      })
  }, [])

  useEffect(() => {
    load()
    return onBotsChanged(load, LOCAL_EXECUTION_HOST_ID, { kinds: ['bot', 'groups'] })
  }, [load])

  return { agents, gatewayStatus, loaded, refresh: load }
}
