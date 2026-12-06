import { randomUUID } from 'node:crypto'
import type {
  CoseatCollabTrustScope,
  CoseatPendingAssistantApproval,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialGroupAssistant,
  CoseatSocialMessage,
  CoseatSocialMessageDelegationRole
} from '../../shared/external-agents/coseat-social-types'
import {
  evaluateCollabDelegationGuardrail,
  type CollabDispatcherTransport
} from './coseat-collab-sandbox'
import type { CoseatSocialStore } from './coseat-social-store'

export const COLLAB_APPROVAL_TTL_MS = 5 * 60_000

export type CollabTurnLaunchParams = {
  runKey: string
  conversation: CoseatSocialConversation
  message: CoseatSocialMessage
  assistant: CoseatSocialGroupAssistant
  selfUserId: string
  trustScope: CoseatCollabTrustScope
  sandboxed: boolean
  customWorkspacePath: string | null
  delegationContext?: {
    role: CoseatSocialMessageDelegationRole
    delegation: CoseatSocialDelegation
    returnOutcome?: string
    returnSummary?: string
  } | null
}

export function resolveDelegationParentMessage(
  store: CoseatSocialStore,
  conversationId: string,
  delegation: CoseatSocialDelegation
): CoseatSocialMessage {
  const cached = store.findCachedMessageById(conversationId, delegation.parentMessageId)
  if (cached) {
    return cached
  }
  return {
    id: delegation.parentMessageId,
    conversationId,
    topicId: delegation.topicId,
    seq: Number.MAX_SAFE_INTEGER,
    clientMessageId: null,
    senderType: 'assistant',
    senderUserId: delegation.fromAssistantSnapshot.ownerUserId,
    assistantId: delegation.fromAssistantId,
    assistantSnapshot: delegation.fromAssistantSnapshot,
    contentMd: delegation.taskMd,
    replyToMessageId: delegation.originMessageId,
    mentions: [],
    attachments: [],
    createdAt: delegation.createdAt
  }
}

export async function dispatchIncomingCollabDelegation(deps: {
  store: CoseatSocialStore
  transport: CollabDispatcherTransport
  hasActiveRun: (runKey: string) => boolean
  scheduleApprovalExpiration: (approval: CoseatPendingAssistantApproval) => void
  launchTurn: (params: CollabTurnLaunchParams) => void
  conversation: CoseatSocialConversation
  delegation: CoseatSocialDelegation
  selfUserId: string
}): Promise<void> {
  const { conversation, delegation, selfUserId, store, transport } = deps
  if (conversation.kind !== 'collab_group' || conversation.status !== 'active') {
    return
  }
  if (delegation.status !== 'queued' && delegation.status !== 'pending_approval') {
    return
  }
  const assistant = conversation.assistants.find((a) => a.id === delegation.toAssistantId)
  if (!assistant || assistant.ownerUserId !== selfUserId) {
    return
  }

  const policyRec = store.getAssistantPolicy(conversation.id, assistant.id)
  const localProjectLink = store.getLocalProjectLink(conversation.id)
  const decision = evaluateCollabDelegationGuardrail({
    originUserId: delegation.originUserId,
    delegationChain: delegation.delegationChain,
    selfUserId,
    assistant,
    policy: policyRec.policy,
    delegationPolicy: policyRec.delegationPolicy ?? assistant.delegationPolicy ?? 'same_owner',
    customWorkspacePath: policyRec.customWorkspacePath,
    localProjectLink
  })
  if (decision.action === 'ignore') {
    return
  }

  const runKey = `${conversation.id}:del:${delegation.id}:${assistant.id}`
  if (deps.hasActiveRun(runKey)) {
    return
  }

  const claimed = await transport
    .claimTurn(conversation.id, assistant.id, delegation.id)
    .catch(() => false)
  if (!claimed) {
    return
  }

  if (decision.action === 'block') {
    await transport
      .updateDelegationStatus?.({
        conversationId: conversation.id,
        delegationId: delegation.id,
        status: 'blocked',
        detail: decision.reason
      })
      .catch(() => undefined)
    return
  }

  if (decision.action === 'require_approval') {
    const approval: CoseatPendingAssistantApproval = {
      id: randomUUID(),
      conversationId: conversation.id,
      topicId: delegation.topicId,
      messageId: delegation.parentMessageId,
      assistantId: assistant.id,
      assistantName: assistant.displayName,
      requesterUserId: delegation.originUserId,
      requesterName: delegation.originUserName,
      promptText: delegation.taskMd,
      delegationId: delegation.id,
      originUserId: delegation.originUserId,
      originUserName: delegation.originUserName,
      originPromptPreview: delegation.originPromptPreview,
      delegationChain: delegation.delegationChain,
      status: 'pending',
      createdAt: Date.now(),
      expiresAt: Date.now() + COLLAB_APPROVAL_TTL_MS
    }
    store.createPendingApproval(approval)
    deps.scheduleApprovalExpiration(approval)
    await transport
      .updateDelegationStatus?.({
        conversationId: conversation.id,
        delegationId: delegation.id,
        status: 'pending_approval',
        detail: `等待归属人确认 ${delegation.originUserName} 发起的分派…`
      })
      .catch(() => undefined)
    transport.publishStatus({
      conversationId: conversation.id,
      topicId: delegation.topicId,
      assistantId: assistant.id,
      replyToMessageId: delegation.parentMessageId,
      status: 'awaiting_owner_approval',
      detail: '等待归属人确认分派任务…'
    })
    transport.notifyChanged()
    return
  }

  await transport
    .updateDelegationStatus?.({
      conversationId: conversation.id,
      delegationId: delegation.id,
      status: 'running',
      detail: '正在执行分派任务…'
    })
    .catch(() => undefined)

  deps.launchTurn({
    runKey,
    conversation,
    message: resolveDelegationParentMessage(store, conversation.id, delegation),
    assistant,
    selfUserId,
    trustScope: decision.trustScope,
    sandboxed: decision.sandboxed,
    customWorkspacePath: decision.customWorkspacePath,
    delegationContext: { role: 'child_reply', delegation }
  })
}

export async function dispatchCollabDelegationReturn(deps: {
  store: CoseatSocialStore
  transport: CollabDispatcherTransport
  hasActiveRun: (runKey: string) => boolean
  launchTurn: (params: CollabTurnLaunchParams) => void
  conversation: CoseatSocialConversation
  delegation: CoseatSocialDelegation
  outcome: string
  summaryText: string
  selfUserId: string
}): Promise<void> {
  const { conversation, delegation, selfUserId, store, transport } = deps
  if (conversation.kind !== 'collab_group' || conversation.status !== 'active') {
    return
  }
  if (delegation.status === 'cancelled' || delegation.status === 'expired') {
    return
  }
  const assistant = conversation.assistants.find((a) => a.id === delegation.fromAssistantId)
  if (!assistant || assistant.ownerUserId !== selfUserId) {
    return
  }

  const runKey = `${conversation.id}:del-return:${delegation.id}:${assistant.id}`
  if (deps.hasActiveRun(runKey)) {
    return
  }

  const claimed = await transport
    .claimTurn(conversation.id, assistant.id, delegation.id)
    .catch(() => false)
  if (!claimed) {
    return
  }

  const isPureOwnerReturn =
    delegation.originUserId === selfUserId &&
    delegation.toAssistantSnapshot.ownerUserId === selfUserId &&
    delegation.delegationChain.every((n) => n.ownerUserId === selfUserId)
  const policyRec = store.getAssistantPolicy(conversation.id, assistant.id)
  const localProjectLink = store.getLocalProjectLink(conversation.id)
  const linkedPath =
    isPureOwnerReturn &&
    assistant.sourceKind === 'local' &&
    localProjectLink?.allowOwnerAssistants &&
    localProjectLink.folderPath.trim()
      ? localProjectLink.folderPath.trim()
      : null
  const effectiveWorkspace = isPureOwnerReturn ? linkedPath || policyRec.customWorkspacePath : null

  deps.launchTurn({
    runKey,
    conversation,
    message: resolveDelegationParentMessage(store, conversation.id, delegation),
    assistant,
    selfUserId,
    trustScope: effectiveWorkspace ? 'owner_linked' : 'sandbox',
    sandboxed: assistant.sourceKind === 'local' && !effectiveWorkspace,
    customWorkspacePath: effectiveWorkspace,
    delegationContext: {
      role: 'consult_return',
      delegation,
      returnOutcome: deps.outcome,
      returnSummary: deps.summaryText
    }
  })
}
