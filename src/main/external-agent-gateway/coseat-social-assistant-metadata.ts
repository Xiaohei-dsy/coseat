import { join } from 'node:path'
import { truncateRosterSummary } from '../../shared/bot-roster'
import { soulDescription } from '../../shared/bot-soul'
import { botHomeFolder, localBotHomeFilesystem } from '../bots/bot-home'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runtimeExternalAgentGateway } from './external-agent-gateway-service'

const AUTO_ROLE_SUMMARY_MAX_CHARS = 300

export function resolveCollabAssistantAvatar(
  runtime: OrcaRuntimeService,
  sourceKind: 'local' | 'external',
  localSourceId: string,
  provided?: string | null
): string | null {
  if (provided && provided.trim()) {
    return provided.trim()
  }
  if (sourceKind === 'local') {
    return runtime.bots.list().find((b) => b.id === localSourceId)?.avatar ?? null
  }
  return runtimeExternalAgentGateway(runtime).store.getAgent(localSourceId)?.avatar ?? null
}

export function resolveCollabExternalWake(
  runtime: OrcaRuntimeService,
  sourceKind: 'local' | 'external',
  localSourceId: string
): { remoteWakeUrl: string | null; remoteWakeToken: string | null } {
  if (sourceKind !== 'external') {
    return { remoteWakeUrl: null, remoteWakeToken: null }
  }
  const creds = runtimeExternalAgentGateway(runtime).store.getWakeCredentials(localSourceId)
  if (!creds?.enabled || !creds.url) {
    return { remoteWakeUrl: null, remoteWakeToken: null }
  }
  return { remoteWakeUrl: creds.url, remoteWakeToken: creds.secret ?? null }
}

/**
 * Extracts at most a 300-char single-paragraph specialty summary when joining a collab group;
 * never uploads full SOUL.md content.
 */
import type {
  CoseatSocialAccessPolicy,
  CoseatSocialDelegationPolicy
} from '../../shared/external-agents/coseat-social-types'

export function deriveDelegationPolicyFromAccessPolicy(
  policy: CoseatSocialAccessPolicy
): CoseatSocialDelegationPolicy {
  return policy === 'owner_only' ? 'same_owner' : 'allow_with_guardrail'
}

export async function buildCollabAssistantAttachPayload(
  runtime: OrcaRuntimeService,
  input: {
    sourceKind: 'local' | 'external'
    localSourceId: string
    displayName: string
    avatarUrl?: string | null
    agentType?: string
    roleSummary?: string
    policy?: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    remoteDirectEnabled?: boolean
  }
) {
  const wake = resolveCollabExternalWake(runtime, input.sourceKind, input.localSourceId)
  const roleSummary = await resolveCollabAssistantRoleSummary(
    runtime,
    input.sourceKind,
    input.localSourceId,
    input.roleSummary
  )
  const accessLabel = input.policy ?? 'owner_only'
  const delegationPolicy =
    input.delegationPolicy ?? deriveDelegationPolicyFromAccessPolicy(accessLabel)
  return {
    sourceKind: input.sourceKind,
    localSourceId: input.localSourceId,
    displayName: input.displayName,
    avatarUrl: resolveCollabAssistantAvatar(
      runtime,
      input.sourceKind,
      input.localSourceId,
      input.avatarUrl
    ),
    agentType: input.agentType ?? '',
    roleSummary,
    accessLabel,
    delegationPolicy,
    remoteWakeUrl: wake.remoteWakeUrl,
    remoteWakeToken: wake.remoteWakeToken,
    remoteDirectEnabled: Boolean(input.remoteDirectEnabled && wake.remoteWakeUrl)
  }
}

export async function resolveCollabAssistantRoleSummary(
  runtime: OrcaRuntimeService,
  sourceKind: 'local' | 'external',
  localSourceId: string,
  provided?: string
): Promise<string> {
  if (provided !== undefined) {
    return provided.trim().slice(0, 500)
  }
  if (sourceKind === 'local') {
    const bot = runtime.bots.list().find((b) => b.id === localSourceId)
    if (!bot) {
      return ''
    }
    const soul = await localBotHomeFilesystem
      .readText(join(botHomeFolder(bot), 'SOUL.md'))
      .catch(() => null)
    if (!soul) {
      return ''
    }
    return truncateRosterSummary(soulDescription(soul), AUTO_ROLE_SUMMARY_MAX_CHARS) ?? ''
  }
  const agent = runtimeExternalAgentGateway(runtime).store.getAgent(localSourceId)
  return truncateRosterSummary(agent?.description, AUTO_ROLE_SUMMARY_MAX_CHARS) ?? ''
}
