import * as z from 'zod'
import type { CoseatCloudQuota } from './coseat-cloud-auth-types'

export const DEFAULT_SMART_ROUTER_MODEL = 'jev-latest'
export const DEFAULT_SMART_ROUTER_THRESHOLD = 0.55
export const DEFAULT_SMART_ROUTER_MAX_RESPONDERS = 3

export const BotGroupSmartRouteMemberSchema = z.object({
  memberKey: z.string().min(1),
  name: z.string().min(1),
  score: z.number().min(0).max(1)
})
export type BotGroupSmartRouteMember = z.infer<typeof BotGroupSmartRouteMemberSchema>

export const BotGroupSmartRouteSchema = z.object({
  status: z.enum(['routed', 'no_reply', 'unconfigured', 'error']),
  model: z.string().min(1).optional(),
  needsReplyScore: z.number().min(0).max(1).optional(),
  selected: z.array(BotGroupSmartRouteMemberSchema).optional(),
  latencyMs: z.number().int().nonnegative().optional(),
  error: z.string().max(300).optional()
})
export type BotGroupSmartRoute = z.infer<typeof BotGroupSmartRouteSchema>

export const BotGroupMentionStageSchema = z.object({
  memberKeys: z.array(z.string().min(1)).min(1),
  memberNames: z.array(z.string().min(1)).min(1),
  status: z.enum(['pending', 'active', 'done', 'stopped']),
  dispatchedMessageId: z.string().min(1).optional()
})
export type BotGroupMentionStage = z.infer<typeof BotGroupMentionStageSchema>

export const BotGroupMentionStagesSchema = z.object({
  status: z.enum(['running', 'completed', 'stopped']),
  currentStageIndex: z.number().int().nonnegative(),
  stages: z.array(BotGroupMentionStageSchema).min(1),
  model: z.string().min(1).optional(),
  latencyMs: z.number().int().nonnegative().optional()
})
export type BotGroupMentionStages = z.infer<typeof BotGroupMentionStagesSchema>

export type SmartRouterApiKeySource = 'coseat_cloud' | 'none'

export type SmartRouterConfigView = {
  configured: boolean
  apiKeySource: SmartRouterApiKeySource
  cloudQuota: CoseatCloudQuota | null
  maxResponders: number
}

export const SmartRouterConfigUpdateInputSchema = z.object({
  maxResponders: z.number().int().min(1).max(10).nullable().optional()
})
export type SmartRouterConfigUpdateInput = z.infer<typeof SmartRouterConfigUpdateInputSchema>
