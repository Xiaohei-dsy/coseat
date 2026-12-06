import * as z from 'zod'
import { BotNameSchema } from '../bot-types'
import {
  DEFAULT_EXTERNAL_CLI_SANDBOX_MODE,
  ExternalCliSandboxModeSchema,
  ExternalTransportModeSchema,
  remoteCliSandboxCapability,
  type ExternalCliSandboxMode,
  type ExternalTransportMode,
  type RemoteCliSandboxCapability
} from './external-agent-presets'

export {
  DEFAULT_EXTERNAL_CLI_SANDBOX_MODE,
  ExternalCliSandboxModeSchema,
  ExternalTransportModeSchema,
  remoteCliSandboxCapability,
  type ExternalCliSandboxMode,
  type ExternalTransportMode,
  type RemoteCliSandboxCapability
}

export const EXTERNAL_PLATFORM_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/
export const EXTERNAL_AGENT_ROLE_MAX_LENGTH = 500
const EXTERNAL_AGENT_ROLE_READ_MAX_LENGTH = 4000

export const ExternalAgentPlatformSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    EXTERNAL_PLATFORM_SLUG_RE,
    'Platform must be a lowercase slug (letters, digits, hyphens, or underscores).'
  )
export type ExternalAgentPlatform = z.infer<typeof ExternalAgentPlatformSchema>

export const ExternalWakeStatusSchema = z.object({
  enabled: z.boolean(),
  url: z.string().url().nullable(),
  hasSecret: z.boolean(),
  consecutiveFailures: z.number().int().nonnegative(),
  disabledReason: z.string().nullable(),
  lastWakeAt: z.number().int().nullable(),
  lastTestOk: z.boolean().nullable()
})
export type ExternalWakeStatus = z.infer<typeof ExternalWakeStatusSchema>

export const ExternalAgentRecordSchema = z.object({
  id: z.string().min(1),
  name: BotNameSchema,
  platform: ExternalAgentPlatformSchema,
  avatar: z.string().nullable(),
  description: z.string().max(EXTERNAL_AGENT_ROLE_READ_MAX_LENGTH).nullable(),
  checkinEveryMinutes: z.number().int().nonnegative().nullable(),
  lastSeenAt: z.number().int().nullable(),
  sseConnected: z.boolean(),
  wake: ExternalWakeStatusSchema,
  createdAt: z.number().int()
})
export type ExternalAgentRecord = z.infer<typeof ExternalAgentRecordSchema>

export const ExternalPairingCodeSchema = z.object({
  code: z.string().min(1),
  platform: ExternalAgentPlatformSchema,
  suggestedName: z.string().max(64).nullable(),
  expiresAt: z.number().int(),
  installUrl: z.string().url(),
  setupPrompt: z.string()
})
export type ExternalPairingCode = z.infer<typeof ExternalPairingCodeSchema>

export const ExternalRelayModeSchema = z.enum(['managed', 'custom', 'local'])
export type ExternalRelayMode = z.infer<typeof ExternalRelayModeSchema>

export const ExternalGatewayStatusSchema = z.object({
  localBaseUrl: z.string().url(),
  relayMode: ExternalRelayModeSchema,
  managedRelayAvailable: z.boolean(),
  managedRelayBaseUrl: z.string().url().nullable(),
  managedWorkspaceId: z.string().nullable(),
  edgeBaseUrl: z.string().url().nullable(),
  edgeWorkspaceId: z.string().nullable(),
  hasEdgeTunnelSecret: z.boolean(),
  tunnelState: z.enum(['disabled', 'connecting', 'connected', 'reconnecting']),
  tunnelLastError: z.string().nullable(),
  effectivePublicBaseUrl: z.string().url(),
  activeAgentCount: z.number().int().nonnegative()
})
export type ExternalGatewayStatus = z.infer<typeof ExternalGatewayStatusSchema>

export const BotGroupExternalMemberSchema = z.object({
  externalAgentId: z.string().min(1),
  name: BotNameSchema,
  platform: ExternalAgentPlatformSchema,
  avatar: z.string().nullable(),
  joinedAfter: z.number().int().nonnegative(),
  checkinEveryMinutes: z.number().int().nonnegative().nullable().optional()
})
export type BotGroupExternalMember = z.infer<typeof BotGroupExternalMemberSchema>

export const BotGroupExternalAskSchema = z.object({
  requestId: z.string().min(1),
  externalAgentId: z.string().min(1),
  name: BotNameSchema,
  platform: ExternalAgentPlatformSchema,
  avatar: z.string().nullable(),
  state: z.enum(['queued', 'sent', 'failed']),
  thinkingUntil: z.number().int().optional(),
  stopped: z.literal(true).optional(),
  error: z.string().optional(),
  reply: z
    .object({
      kind: z.literal('answer'),
      text: z.string(),
      at: z.number().int()
    })
    .optional()
})
export type BotGroupExternalAsk = z.infer<typeof BotGroupExternalAskSchema>

export const ExternalBotCreatePairingInputSchema = z.object({
  platform: ExternalAgentPlatformSchema,
  suggestedName: z.string().trim().min(1).max(64).optional(),
  role: z.string().trim().max(EXTERNAL_AGENT_ROLE_MAX_LENGTH).nullable().optional(),
  ttlMinutes: z.number().int().min(5).max(1440).optional(),
  transportMode: ExternalTransportModeSchema.optional(),
  sandboxMode: ExternalCliSandboxModeSchema.optional()
})

export const ExternalBotUpdateProfileInputSchema = z.object({
  agentId: z.string().min(1),
  name: BotNameSchema.optional(),
  role: z.string().trim().max(EXTERNAL_AGENT_ROLE_MAX_LENGTH).nullable().optional()
})
export type ExternalBotUpdateProfileInput = z.infer<typeof ExternalBotUpdateProfileInputSchema>

export const ExternalBotUpdateWakeInputSchema = z.object({
  agentId: z.string().min(1),
  url: z.string().trim().url().nullable(),
  secret: z.string().max(1024).optional(),
  enabled: z.boolean().optional()
})

export const ExternalBotIdInputSchema = z.object({
  agentId: z.string().min(1)
})

export const ExternalGatewayConfigureEdgeInputSchema = z.object({
  relayMode: ExternalRelayModeSchema.optional(),
  edgeBaseUrl: z.string().trim().url().nullable().optional(),
  edgeWorkspaceId: z.string().trim().min(1).max(128).nullable().optional(),
  edgeTunnelSecret: z.string().max(512).nullable().optional(),
  resetManagedIdentity: z.boolean().optional()
})
export type ExternalGatewayConfigureEdgeInput = z.infer<
  typeof ExternalGatewayConfigureEdgeInputSchema
>

export function externalMemberKey(externalAgentId: string): string {
  return `external:${externalAgentId}`
}

export function isExternalMemberKey(id: string): boolean {
  return id.startsWith('external:')
}

export function externalAgentIdFromKey(id: string): string | null {
  return isExternalMemberKey(id) ? id.slice('external:'.length) : null
}

/** Returns the sole external member when a room is a 1:1 external direct chat (not a group). */
export function externalDirectMember(
  group:
    | {
        members: readonly unknown[]
        remoteMembers?: readonly unknown[]
        externalMembers?: readonly BotGroupExternalMember[]
        replyMode?: { kind: string }
      }
    | null
    | undefined
): BotGroupExternalMember | null {
  if (
    !group ||
    group.members.length > 0 ||
    (group.remoteMembers?.length ?? 0) > 0 ||
    group.externalMembers?.length !== 1 ||
    group.replyMode?.kind === 'mentions' ||
    group.replyMode?.kind === 'smart'
  ) {
    return null
  }
  return group.externalMembers[0]
}

/** Canonical bot-group mention handoff cap to prevent cross-agent mention loops. */
export const BOT_GROUP_MAX_HANDOFF_DEPTH = 6

export function createBotGroupSchema<N extends z.ZodTypeAny, R extends z.ZodTypeAny>(
  nameSchema: N,
  remoteBotsSchema: R
) {
  return z
    .object({
      name: nameSchema,
      botIds: z.array(z.string().min(1)).max(32),
      remoteBots: remoteBotsSchema.optional(),
      externalAgentIds: z.array(z.string().min(1)).max(31).optional()
    })
    .refine((v) => v.botIds.length + (v.externalAgentIds?.length ?? 0) >= 1, 'Select a bot.')
}

export function externalAnswerLines(
  externalAsks: readonly BotGroupExternalAsk[] | undefined,
  excludeKey: string | null
): { author: { kind: 'bot'; id: string; name: string }; text: string }[] {
  return (externalAsks ?? []).flatMap((ask) =>
    ask.reply?.kind === 'answer' && externalMemberKey(ask.externalAgentId) !== excludeKey
      ? [
          {
            author: { kind: 'bot', id: externalMemberKey(ask.externalAgentId), name: ask.name },
            text: ask.reply.text
          }
        ]
      : []
  )
}
