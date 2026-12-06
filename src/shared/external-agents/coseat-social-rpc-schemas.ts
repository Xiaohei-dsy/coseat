import * as z from 'zod'
import { CoseatSocialAccessPolicySchema } from './coseat-social-collab-types'
import { CoseatSocialDelegationPolicySchema } from './coseat-collab-delegation-types'

export const CoseatSocialLookupInputSchema = z.object({
  query: z.string().trim().min(1).max(256)
})

export const CoseatSocialSendFriendRequestInputSchema = z.object({
  targetUserId: z.string().uuid(),
  message: z.string().trim().max(120).optional()
})

export const CoseatSocialRespondFriendRequestInputSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(['accept', 'reject'])
})

export const CoseatSocialTargetUserInputSchema = z.object({
  targetUserId: z.string().uuid()
})

export const CoseatSocialAssistantAttachInputSchema = z.object({
  sourceKind: z.enum(['local', 'external']),
  localSourceId: z.string().trim().min(1).max(160),
  displayName: z.string().trim().min(1).max(64),
  avatarUrl: z.string().trim().max(65_536).nullable().optional(),
  agentType: z.string().trim().max(64).optional(),
  roleSummary: z.string().trim().max(500).optional(),
  policy: CoseatSocialAccessPolicySchema.optional(),
  delegationPolicy: CoseatSocialDelegationPolicySchema.optional(),
  remoteDirectEnabled: z.boolean().optional()
})

export const CoseatSocialCreateGroupInputSchema = z.object({
  name: z.string().trim().min(1).max(64),
  memberUserIds: z.array(z.string().uuid()).max(49),
  assistants: z.array(CoseatSocialAssistantAttachInputSchema).max(20).optional(),
  upgradeFromLocalGroupId: z.string().trim().min(1).max(128).optional(),
  lastLocalSequence: z.number().int().nonnegative().optional()
})

export const CoseatSocialConversationIdInputSchema = z.object({
  conversationId: z.string().uuid()
})

export const CoseatSocialRenameGroupInputSchema = z.object({
  conversationId: z.string().uuid(),
  name: z.string().trim().min(1).max(64)
})

export const CoseatSocialInviteMembersInputSchema = z.object({
  conversationId: z.string().uuid(),
  memberUserIds: z.array(z.string().uuid()).min(1).max(49)
})

export const CoseatSocialRemoveMemberInputSchema = z.object({
  conversationId: z.string().uuid(),
  userId: z.string().uuid()
})

export const CoseatSocialAddGroupAssistantInputSchema = z.object({
  conversationId: z.string().uuid(),
  assistant: CoseatSocialAssistantAttachInputSchema
})

export const CoseatSocialUpdateAssistantPolicyInputSchema = z.object({
  conversationId: z.string().uuid(),
  assistantId: z.string().uuid(),
  policy: CoseatSocialAccessPolicySchema,
  delegationPolicy: CoseatSocialDelegationPolicySchema.optional(),
  roleSummary: z.string().trim().max(500).optional(),
  customWorkspacePath: z.string().trim().max(1024).nullable().optional(),
  remoteDirectEnabled: z.boolean().optional()
})

export const CoseatSocialRemoveGroupAssistantInputSchema = z.object({
  conversationId: z.string().uuid(),
  assistantId: z.string().uuid()
})

export const CoseatSocialListMessagesInputSchema = z.object({
  conversationId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  afterSeq: z.number().int().nonnegative().optional(),
  limit: z.number().int().min(1).max(200).optional()
})

export const CoseatSocialSendMessageInputSchema = z.object({
  conversationId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  clientMessageId: z.string().trim().min(1).max(128).optional(),
  contentMd: z.string().max(40_000).optional(),
  replyToMessageId: z.string().uuid().nullable().optional(),
  mentions: z.array(z.string().uuid()).max(20).optional(),
  attachmentIds: z.array(z.string().uuid()).max(8).optional()
})

export const CoseatSocialUploadImageInputSchema = z.object({
  conversationId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  base64Data: z.string().min(1).max(7_500_000),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional()
})

export const CoseatSocialToggleReactionInputSchema = z.object({
  conversationId: z.string().uuid(),
  messageId: z.string().uuid(),
  emoji: z.string().trim().min(1).max(16)
})

export const CoseatSocialGetAttachmentInputSchema = z.object({
  attachmentId: z.string().uuid()
})

export const CoseatSocialDecideApprovalInputSchema = z.object({
  approvalId: z.string().min(1),
  decision: z.enum(['approve', 'reject'])
})
