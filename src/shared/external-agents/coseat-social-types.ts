import * as z from 'zod'
import {
  CoseatSocialAccessPolicySchema,
  CoseatSocialLatestPreviewSchema,
  CoseatSocialTopicSchema,
  type CoseatCollabLocalProjectLink,
  type CoseatSocialAccessPolicy
} from './coseat-social-collab-types'
import {
  CoseatSocialDelegationPolicySchema,
  CoseatSocialDelegationSchema,
  CoseatSocialMessageDelegationRoleSchema,
  type CoseatSocialDelegationChainNode,
  type CoseatSocialDelegationPolicy
} from './coseat-collab-delegation-types'

export * from './coseat-social-collab-types'
export * from './coseat-collab-delegation-types'

export const CoseatSocialPeerSchema = z.object({
  id: z.string().min(1),
  handle: z.string().min(1),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
  statusText: z.string(),
  online: z.boolean()
})
export type CoseatSocialPeer = z.infer<typeof CoseatSocialPeerSchema>

export const CoseatFriendRequestSchema = z.object({
  id: z.string().min(1),
  requesterId: z.string().min(1),
  recipientId: z.string().min(1),
  message: z.string(),
  status: z.enum(['pending', 'accepted', 'rejected', 'cancelled']),
  createdAt: z.string(),
  respondedAt: z.string().nullable(),
  requester: CoseatSocialPeerSchema.nullable(),
  recipient: CoseatSocialPeerSchema.nullable()
})
export type CoseatFriendRequest = z.infer<typeof CoseatFriendRequestSchema>

export const CoseatSocialConversationMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['owner', 'member']),
  lastReadSeq: z.number().int().nonnegative(),
  joinedAt: z.string(),
  user: CoseatSocialPeerSchema.nullable()
})
export type CoseatSocialConversationMember = z.infer<typeof CoseatSocialConversationMemberSchema>

export const CoseatSocialGroupAssistantSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  ownerUserId: z.string().min(1),
  ownerDisplayName: z.string(),
  sourceKind: z.enum(['local', 'external']),
  localSourceId: z.string().min(1),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
  agentType: z.string(),
  roleSummary: z.string().optional(),
  accessLabel: CoseatSocialAccessPolicySchema,
  delegationPolicy: CoseatSocialDelegationPolicySchema.optional(),
  remoteDirectEnabled: z.boolean().optional(),
  hasRemoteWakeUrl: z.boolean().optional(),
  addedAt: z.string()
})
export type CoseatSocialGroupAssistant = z.infer<typeof CoseatSocialGroupAssistantSchema>

export const CoseatSocialReactionSummarySchema = z.object({
  emoji: z.string().min(1),
  userIds: z.array(z.string())
})
export type CoseatSocialReactionSummary = z.infer<typeof CoseatSocialReactionSummarySchema>

export const CoseatSocialAttachmentRefSchema = z.object({
  attachmentId: z.string().min(1),
  fileName: z.string().optional(),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional()
})
export type CoseatSocialAttachmentRef = z.infer<typeof CoseatSocialAttachmentRefSchema>

export const CoseatSocialAssistantSnapshotSchema = z.object({
  assistantId: z.string().min(1),
  ownerUserId: z.string().min(1),
  ownerDisplayName: z.string(),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
  sourceKind: z.enum(['local', 'external']),
  agentType: z.string()
})
export type CoseatSocialAssistantSnapshot = z.infer<typeof CoseatSocialAssistantSnapshotSchema>

export const CoseatSocialMessageSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  topicId: z.string().nullable().optional(),
  seq: z.number().int().positive(),
  clientMessageId: z.string().nullable(),
  senderType: z.enum(['user', 'assistant', 'system']),
  senderUserId: z.string().nullable(),
  assistantId: z.string().nullable(),
  assistantSnapshot: CoseatSocialAssistantSnapshotSchema.nullable(),
  contentMd: z.string(),
  replyToMessageId: z.string().nullable(),
  mentions: z.array(z.string()),
  attachments: z.array(CoseatSocialAttachmentRefSchema),
  reactions: z.array(CoseatSocialReactionSummarySchema).optional(),
  delegationId: z.string().nullable().optional(),
  delegationRole: CoseatSocialMessageDelegationRoleSchema.nullable().optional(),
  outgoingDelegations: z.array(CoseatSocialDelegationSchema).optional(),
  incomingDelegation: CoseatSocialDelegationSchema.nullable().optional(),
  createdAt: z.string()
})
export type CoseatSocialMessage = z.infer<typeof CoseatSocialMessageSchema>

export const CoseatSocialConversationSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['dm', 'collab_group']),
  name: z.string(),
  ownerUserId: z.string().nullable(),
  status: z.enum(['active', 'suspended', 'disbanded']),
  moderationReason: z.string(),
  nextSeq: z.number().int().nonnegative(),
  lastReadSeq: z.number().int().nonnegative(),
  lastMessageAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  peer: CoseatSocialPeerSchema.nullable(),
  members: z.array(CoseatSocialConversationMemberSchema),
  assistants: z.array(CoseatSocialGroupAssistantSchema),
  topics: z.array(CoseatSocialTopicSchema).optional(),
  unreadByTopic: z.record(z.string(), z.number().int().nonnegative()).optional(),
  mentionByTopic: z.record(z.string(), z.boolean()).optional(),
  totalUnreadCount: z.number().int().nonnegative().optional(),
  latestPreview: CoseatSocialLatestPreviewSchema.nullable().optional(),
  upgradedFromLocalGroupId: z.string().nullable().optional(),
  upgradedLastLocalSeq: z.number().int().nonnegative().nullable().optional()
})
export type CoseatSocialConversation = z.infer<typeof CoseatSocialConversationSchema>

export type CoseatLocalGroupUpgradeLink = {
  localGroupId: string
  cloudConversationId: string
  lastLocalSequence: number
  upgradedAt: number
}

export type CoseatCollabAssistantPolicyRecord = {
  conversationId: string
  assistantId: string
  policy: CoseatSocialAccessPolicy
  delegationPolicy?: CoseatSocialDelegationPolicy
  sandboxDir: string | null
  customWorkspacePath: string | null
  updatedAt: number
}

export type CoseatPendingAssistantApproval = {
  id: string
  conversationId: string
  topicId?: string | null
  messageId: string
  assistantId: string
  assistantName: string
  requesterUserId: string
  requesterName: string
  promptText: string
  delegationId?: string | null
  originUserId?: string | null
  originUserName?: string | null
  originPromptPreview?: string | null
  delegationChain?: CoseatSocialDelegationChainNode[]
  status: 'pending' | 'approved' | 'rejected' | 'expired'
  createdAt: number
  expiresAt: number
}

export type CoseatAssistantLiveActivity = {
  conversationId: string
  topicId?: string | null
  assistantId: string
  assistantName: string
  ownerUserId: string
  replyToMessageId: string | null
  status:
    | 'thinking'
    | 'awaiting_owner_approval'
    | 'blocked_owner_only'
    | 'rejected'
    | 'offline'
    | 'idle'
    | 'error'
  detail: string
  streamText: string
  updatedAt: number
}

export type CoseatSocialSnapshot = {
  connected: boolean
  signedIn: boolean
  me: CoseatSocialPeer | null
  friends: CoseatSocialPeer[]
  friendRequests: CoseatFriendRequest[]
  blockedUsers: CoseatSocialPeer[]
  conversations: CoseatSocialConversation[]
  upgradeLinks: CoseatLocalGroupUpgradeLink[]
  assistantPolicies: CoseatCollabAssistantPolicyRecord[]
  localProjectLinks: CoseatCollabLocalProjectLink[]
  pendingApprovals: CoseatPendingAssistantApproval[]
  liveActivities: CoseatAssistantLiveActivity[]
  revision: number
}

export type CoseatUserLookupResult = {
  user: CoseatSocialPeer
  relation: {
    isSelf: boolean
    isFriend: boolean
    blockedByMe: boolean
    blockedByTarget: boolean
    hasOutgoingRequest: boolean
    incomingRequestId: string | null
  }
}

export * from './coseat-social-rpc-schemas'
