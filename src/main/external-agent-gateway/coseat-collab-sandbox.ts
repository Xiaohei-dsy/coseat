import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { agentChatPermissionModes } from '../../shared/agent-launch/permissions/agent-chat-permission-support'
import type {
  CoseatCollabLocalProjectLink,
  CoseatCollabTrustScope,
  CoseatSocialAccessPolicy,
  CoseatSocialAttachmentRef,
  CoseatSocialDelegationChainNode,
  CoseatSocialDelegationPolicy,
  CoseatSocialGroupAssistant,
  CoseatSocialGroupFile,
  CoseatSocialMessage,
  CoseatSocialMessageDelegationRole,
  CoseatSocialOutgoingDelegationIntent
} from '../../shared/external-agents/coseat-social-types'
export { buildCollabTurnPrompt } from './coseat-collab-turn-prompt'

function sanitizeSegment(raw: string): string {
  const trimmed = raw.trim()
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\')
  ) {
    throw new Error('Invalid sandbox path segment')
  }
  const cleaned = trimmed.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64)
  if (!cleaned) {
    throw new Error('Invalid sandbox path segment')
  }
  return cleaned
}

/**
 * Ensures an isolated, empty sandbox directory for a local assistant participating
 * in a cloud collaborative group so friend prompts cannot traverse host directories.
 */
export function ensureCollabAssistantSandboxDir(
  userDataRoot: string,
  conversationId: string,
  assistantId: string
): string {
  const sandboxRoot = path.resolve(userDataRoot, 'collab-sandboxes')
  const convSeg = sanitizeSegment(conversationId)
  const asstSeg = sanitizeSegment(assistantId)
  const target = path.resolve(sandboxRoot, convSeg, asstSeg)
  if (!target.startsWith(sandboxRoot + path.sep)) {
    throw new Error('Sandbox directory escaped root')
  }
  mkdirSync(target, { recursive: true })
  return target
}

/**
 * Returns true if the local agent natively supports interactive `ask` permission mode,
 * which is required before allowing unattended `allow_direct_ask` friend triggers.
 */
export function agentSupportsAskPermission(agent: string): boolean {
  const support = agentChatPermissionModes(agent)
  return Boolean(support && support.modes.includes('ask'))
}

/**
 * Builds an isolated prompt for a collaborative group turn using ONLY post-upgrade
 * cloud collaborative messages (never pre-upgrade local solo history).
 */
export type CollabDispatcherTransport = {
  claimTurn: (conversationId: string, assistantId: string, messageId: string) => Promise<boolean>
  publishStatus: (input: {
    conversationId: string
    topicId?: string | null
    assistantId: string
    replyToMessageId: string | null
    status: string
    detail?: string
  }) => void
  publishStreamDelta: (input: {
    conversationId: string
    topicId?: string | null
    assistantId: string
    replyToMessageId: string | null
    text: string
    done?: boolean
  }) => void
  commitAssistantReply: (input: {
    conversationId: string
    topicId?: string | null
    assistantId: string
    replyToMessageId: string | null
    clientMessageId: string
    contentMd: string
    attachmentIds?: string[]
    delegationId?: string | null
    delegationRole?: CoseatSocialMessageDelegationRole | null
    delegations?: CoseatSocialOutgoingDelegationIntent[]
  }) => Promise<void>
  updateDelegationStatus?: (input: {
    conversationId: string
    delegationId: string
    status:
      | 'pending_approval'
      | 'running'
      | 'completed'
      | 'rejected'
      | 'expired'
      | 'blocked'
      | 'failed'
    detail?: string
  }) => Promise<void>
  commitSystemNotice?: (input: {
    conversationId: string
    topicId?: string | null
    assistantId: string
    replyToMessageId: string | null
    clientMessageId: string
    contentMd: string
  }) => Promise<void>
  listGroupFiles?: (conversationId: string) => Promise<CoseatSocialGroupFile[]>
  downloadAttachmentBuffer?: (attachmentId: string) => Promise<{ buffer: Buffer; mimeType: string }>
  uploadAssistantAttachment?: (input: {
    conversationId: string
    topicId?: string | null
    fileName: string
    mimeType: string
    base64Data: string
  }) => Promise<CoseatSocialAttachmentRef>
  notifyChanged: () => void
}

export type CollabTurnDecision =
  | { action: 'ignore'; reason: string }
  | { action: 'block_owner_only' }
  | { action: 'require_approval' }
  | { action: 'execute'; sandboxed: boolean; customWorkspacePath: string | null }

export function evaluateCollabMentionGuardrail(input: {
  message: Pick<CoseatSocialMessage, 'senderType' | 'senderUserId'>
  selfUserId: string
  assistant: Pick<CoseatSocialGroupAssistant, 'ownerUserId' | 'sourceKind' | 'agentType'>
  policy: CoseatSocialAccessPolicy
  customWorkspacePath: string | null
  localProjectLink?: Pick<
    CoseatCollabLocalProjectLink,
    'folderPath' | 'allowOwnerAssistants'
  > | null
}): CollabTurnDecision {
  if (input.message.senderType !== 'user') {
    return { action: 'ignore', reason: 'non_user_sender' }
  }
  if (input.assistant.ownerUserId !== input.selfUserId) {
    return { action: 'ignore', reason: 'not_owner' }
  }
  if (input.message.senderUserId === input.selfUserId) {
    const linkedPath =
      input.assistant.sourceKind === 'local' &&
      input.localProjectLink?.allowOwnerAssistants &&
      input.localProjectLink.folderPath.trim() &&
      existsSync(input.localProjectLink.folderPath.trim())
        ? input.localProjectLink.folderPath.trim()
        : null
    const effectiveWorkspace = linkedPath || input.customWorkspacePath
    return {
      action: 'execute',
      sandboxed: input.assistant.sourceKind === 'local' && !effectiveWorkspace,
      customWorkspacePath: effectiveWorkspace
    }
  }
  if (input.policy === 'owner_only') {
    return { action: 'block_owner_only' }
  }
  if (input.policy === 'confirm_each_ask') {
    return { action: 'require_approval' }
  }
  if (
    input.assistant.sourceKind === 'local' &&
    input.assistant.agentType &&
    !agentSupportsAskPermission(input.assistant.agentType)
  ) {
    return { action: 'require_approval' }
  }
  // Unattended friend triggers MUST remain in the isolated sandbox and never access the owner's linked project.
  return {
    action: 'execute',
    sandboxed: input.assistant.sourceKind === 'local',
    customWorkspacePath: null
  }
}

export type CollabDelegationDecision =
  | { action: 'ignore'; reason: string }
  | { action: 'block'; reason: string }
  | { action: 'require_approval' }
  | {
      action: 'execute'
      trustScope: CoseatCollabTrustScope
      sandboxed: boolean
      customWorkspacePath: string | null
    }

/**
 * Principals-intersection guardrail for A2A delegations:
 * Pure owner-internal chain ONLY when originUserId and every delegator assistant's owner
 * equal selfUserId. Forward confused-deputy and boomerang reflection chains are permanently
 * downgraded to the isolated sandbox and sandbox trustScope.
 */
export function evaluateCollabDelegationGuardrail(input: {
  originUserId: string
  delegationChain: readonly CoseatSocialDelegationChainNode[]
  selfUserId: string
  assistant: Pick<
    CoseatSocialGroupAssistant,
    'ownerUserId' | 'sourceKind' | 'agentType' | 'delegationPolicy'
  >
  policy: CoseatSocialAccessPolicy
  delegationPolicy?: CoseatSocialDelegationPolicy
  customWorkspacePath: string | null
  localProjectLink?: Pick<
    CoseatCollabLocalProjectLink,
    'folderPath' | 'allowOwnerAssistants'
  > | null
}): CollabDelegationDecision {
  if (input.assistant.ownerUserId !== input.selfUserId) {
    return { action: 'ignore', reason: 'not_owner' }
  }
  const effectiveDelPolicy =
    input.delegationPolicy ?? input.assistant.delegationPolicy ?? 'same_owner'
  if (effectiveDelPolicy === 'off') {
    return { action: 'block', reason: '目标助手已关闭被分派权限' }
  }

  const principals = new Set<string>([input.originUserId])
  for (const node of input.delegationChain) {
    principals.add(node.ownerUserId)
  }
  const isPureOwnerChain = principals.size === 1 && principals.has(input.selfUserId)

  if (isPureOwnerChain) {
    const linkedPath =
      input.assistant.sourceKind === 'local' &&
      input.localProjectLink?.allowOwnerAssistants &&
      input.localProjectLink.folderPath.trim() &&
      existsSync(input.localProjectLink.folderPath.trim())
        ? input.localProjectLink.folderPath.trim()
        : null
    const effectiveWorkspace = linkedPath || input.customWorkspacePath
    return {
      action: 'execute',
      trustScope: effectiveWorkspace ? 'owner_linked' : 'sandbox',
      sandboxed: input.assistant.sourceKind === 'local' && !effectiveWorkspace,
      customWorkspacePath: effectiveWorkspace
    }
  }

  if (effectiveDelPolicy !== 'allow_with_guardrail') {
    return { action: 'block', reason: '目标助手仅允许归属人自己的助手分派' }
  }
  if (input.policy === 'owner_only') {
    return { action: 'block', reason: '目标助手当前仅归属人可触发' }
  }
  if (input.policy === 'confirm_each_ask') {
    return { action: 'require_approval' }
  }
  if (
    input.assistant.sourceKind === 'local' &&
    input.assistant.agentType &&
    !agentSupportsAskPermission(input.assistant.agentType)
  ) {
    return { action: 'require_approval' }
  }

  return {
    action: 'execute',
    trustScope: 'sandbox',
    sandboxed: input.assistant.sourceKind === 'local',
    customWorkspacePath: null
  }
}
