import * as z from 'zod'

export const CoseatSocialAccessPolicySchema = z.enum([
  'owner_only',
  'confirm_each_ask',
  'allow_direct_ask'
])
export type CoseatSocialAccessPolicy = z.infer<typeof CoseatSocialAccessPolicySchema>

export const CoseatSocialTopicSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  title: z.string(),
  createdByUserId: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  messageCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string()
})
export type CoseatSocialTopic = z.infer<typeof CoseatSocialTopicSchema>

export const CoseatSocialLatestPreviewSchema = z.object({
  topicId: z.string().nullable(),
  topicTitle: z.string().nullable(),
  senderName: z.string(),
  text: z.string(),
  seq: z.number().int().nonnegative(),
  createdAt: z.string()
})
export type CoseatSocialLatestPreview = z.infer<typeof CoseatSocialLatestPreviewSchema>

export const CoseatSocialGroupFileSchema = z.object({
  attachmentId: z.string().min(1),
  conversationId: z.string().min(1),
  topicId: z.string().nullable().optional(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  sha256: z.string(),
  uploaderUserId: z.string(),
  uploaderDisplayName: z.string(),
  createdAt: z.string()
})
export type CoseatSocialGroupFile = z.infer<typeof CoseatSocialGroupFileSchema>

export type CoseatCollabLocalProjectLink = {
  conversationId: string
  folderPath: string
  allowOwnerAssistants: boolean
  updatedAt: number
}

export const CoseatSocialCreateTopicInputSchema = z.object({
  conversationId: z.string().uuid(),
  title: z.string().trim().min(1).max(80)
})

export const CoseatSocialRenameTopicInputSchema = z.object({
  conversationId: z.string().uuid(),
  topicId: z.string().uuid(),
  title: z.string().trim().min(1).max(80)
})

export const CoseatSocialDeleteTopicInputSchema = z.object({
  conversationId: z.string().uuid(),
  topicId: z.string().uuid()
})

export const CoseatSocialListFilesInputSchema = z.object({
  conversationId: z.string().uuid()
})

export const CoseatSocialUploadGroupFileInputSchema = z.object({
  conversationId: z.string().uuid(),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  base64Data: z.string().min(1).max(7_500_000)
})

export const CoseatSocialDeleteGroupFileInputSchema = z.object({
  conversationId: z.string().uuid(),
  attachmentId: z.string().uuid()
})

export const CoseatSocialSetLocalProjectInputSchema = z.object({
  conversationId: z.string().uuid(),
  folderPath: z.string().trim().max(1024).nullable(),
  allowOwnerAssistants: z.boolean().optional()
})

export const CoseatSocialUpdateAssistantAvatarInputSchema = z.object({
  conversationId: z.string().uuid(),
  assistantId: z.string().uuid(),
  avatarUrl: z.string().trim().max(65_536).nullable()
})

export const CoseatSocialMarkReadInputSchema = z.object({
  conversationId: z.string().uuid(),
  topicId: z.string().uuid().nullable().optional(),
  lastReadSeq: z.number().int().nonnegative()
})

export const CoseatSocialSubmitReportInputSchema = z.object({
  targetType: z.enum(['user', 'group', 'message']),
  targetId: z.string().trim().min(1).max(128),
  conversationId: z.string().uuid().nullable().optional(),
  reasonCode: z.enum(['spam', 'harassment', 'illegal_content', 'security_abuse', 'other']),
  detail: z.string().trim().max(500).optional()
})
