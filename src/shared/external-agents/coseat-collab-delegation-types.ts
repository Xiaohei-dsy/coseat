import * as z from 'zod'

export const CoseatSocialDelegationPolicySchema = z.enum([
  'off',
  'same_owner',
  'allow_with_guardrail'
])
export type CoseatSocialDelegationPolicy = z.infer<typeof CoseatSocialDelegationPolicySchema>

export const CoseatSocialDelegationModeSchema = z.enum(['handoff', 'consult'])
export type CoseatSocialDelegationMode = z.infer<typeof CoseatSocialDelegationModeSchema>

export const CoseatSocialDelegationStatusSchema = z.enum([
  'queued',
  'pending_approval',
  'running',
  'returning',
  'completed',
  'rejected',
  'expired',
  'blocked',
  'offline',
  'failed',
  'cancelled'
])
export type CoseatSocialDelegationStatus = z.infer<typeof CoseatSocialDelegationStatusSchema>

export const CoseatSocialMessageDelegationRoleSchema = z.enum(['child_reply', 'consult_return'])
export type CoseatSocialMessageDelegationRole = z.infer<
  typeof CoseatSocialMessageDelegationRoleSchema
>

export const CoseatSocialDelegationChainNodeSchema = z.object({
  assistantId: z.string().min(1),
  ownerUserId: z.string().min(1),
  displayName: z.string().min(1)
})
export type CoseatSocialDelegationChainNode = z.infer<typeof CoseatSocialDelegationChainNodeSchema>

export const CoseatSocialDelegationAssistantSnapshotSchema = z.object({
  assistantId: z.string().min(1),
  ownerUserId: z.string().min(1),
  ownerDisplayName: z.string(),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
  sourceKind: z.enum(['local', 'external']),
  agentType: z.string()
})

export const CoseatSocialDelegationSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  topicId: z.string().nullable(),
  rootMessageId: z.string().min(1),
  originUserId: z.string().min(1),
  originUserName: z.string(),
  originMessageId: z.string().min(1),
  originPromptPreview: z.string(),
  parentMessageId: z.string().min(1),
  parentDelegationId: z.string().nullable(),
  fromAssistantId: z.string().min(1),
  fromAssistantSnapshot: CoseatSocialDelegationAssistantSnapshotSchema,
  toAssistantId: z.string().min(1),
  toAssistantSnapshot: CoseatSocialDelegationAssistantSnapshotSchema,
  mode: CoseatSocialDelegationModeSchema,
  hop: z.number().int().positive(),
  delegationChain: z.array(CoseatSocialDelegationChainNodeSchema),
  taskMd: z.string(),
  status: CoseatSocialDelegationStatusSchema,
  statusDetail: z.string(),
  childReplyMessageId: z.string().nullable(),
  returnReplyMessageId: z.string().nullable(),
  cancelledByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
})
export type CoseatSocialDelegation = z.infer<typeof CoseatSocialDelegationSchema>

export type CoseatSocialOutgoingDelegationIntent = {
  targetAssistantId: string
  task: string
  mode: CoseatSocialDelegationMode
}

export type CoseatCollabTrustScope = 'owner_linked' | 'sandbox'

export const CoseatSocialCancelDelegationInputSchema = z.object({
  conversationId: z.string().uuid(),
  delegationId: z.string().uuid()
})
