import { randomUUID } from 'node:crypto'
import type {
  CoseatPendingAssistantApproval,
  CoseatSocialConversation,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import {
  COLLAB_APPROVAL_TTL_MS,
  resolveDelegationParentMessage,
  type CollabTurnLaunchParams
} from './coseat-collab-delegation-dispatch'
import {
  evaluateCollabMentionGuardrail,
  type CollabDispatcherTransport
} from './coseat-collab-sandbox'
import type { CoseatSocialStore } from './coseat-social-store'

export async function dispatchIncomingCollabMentionMessage(deps: {
  store: CoseatSocialStore
  transport: CollabDispatcherTransport
  hasActiveRun: (runKey: string) => boolean
  launchTurn: (params: CollabTurnLaunchParams) => void
  conversation: CoseatSocialConversation
  message: CoseatSocialMessage
  selfUserId: string
}): Promise<void> {
  const { conversation, message, selfUserId, store, transport } = deps
  if (conversation.kind !== 'collab_group' || conversation.status !== 'active') {
    return
  }
  if (message.senderType !== 'user' || message.mentions.length === 0) {
    return
  }

  const assistantById = new Map(conversation.assistants.map((a) => [a.id, a]))
  for (const mentionedId of new Set(message.mentions)) {
    const assistant = assistantById.get(mentionedId)
    if (!assistant) {
      continue
    }
    const policyRec = store.getAssistantPolicy(conversation.id, assistant.id)
    const localProjectLink = store.getLocalProjectLink(conversation.id)
    const decision = evaluateCollabMentionGuardrail({
      message,
      selfUserId,
      assistant,
      policy: policyRec.policy,
      customWorkspacePath: policyRec.customWorkspacePath,
      localProjectLink
    })
    if (decision.action === 'ignore') {
      continue
    }

    const runKey = `${conversation.id}:${message.id}:${assistant.id}`
    if (deps.hasActiveRun(runKey)) {
      continue
    }
    const claimed = await transport
      .claimTurn(conversation.id, assistant.id, message.id)
      .catch(() => false)
    if (!claimed) {
      continue
    }

    if (decision.action === 'block_owner_only') {
      transport.publishStatus({
        conversationId: conversation.id,
        topicId: message.topicId ?? null,
        assistantId: assistant.id,
        replyToMessageId: message.id,
        status: 'blocked_owner_only',
        detail: '仅归属人可触发'
      })
      void transport
        .commitSystemNotice?.({
          conversationId: conversation.id,
          topicId: message.topicId ?? null,
          assistantId: assistant.id,
          replyToMessageId: message.id,
          clientMessageId: `collab-blocked:${message.id}:${assistant.id}`,
          contentMd: `「${assistant.displayName}」（归属 ${assistant.ownerDisplayName}）当前仅归属人可触发，未响应此次提问`
        })
        .catch(() => undefined)
      continue
    }

    if (decision.action === 'require_approval') {
      const requester = conversation.members.find((m) => m.userId === message.senderUserId)?.user
      const approval: CoseatPendingAssistantApproval = {
        id: randomUUID(),
        conversationId: conversation.id,
        topicId: message.topicId ?? null,
        messageId: message.id,
        assistantId: assistant.id,
        assistantName: assistant.displayName,
        requesterUserId: message.senderUserId ?? '',
        requesterName: requester?.displayName ?? '好友',
        promptText: message.contentMd,
        status: 'pending',
        createdAt: Date.now(),
        expiresAt: Date.now() + COLLAB_APPROVAL_TTL_MS
      }
      store.createPendingApproval(approval)
      transport.publishStatus({
        conversationId: conversation.id,
        topicId: message.topicId ?? null,
        assistantId: assistant.id,
        replyToMessageId: message.id,
        status: 'awaiting_owner_approval',
        detail: `等待归属人确认 ${approval.requesterName} 的提问…`
      })
      transport.notifyChanged()
      continue
    }

    deps.launchTurn({
      runKey,
      conversation,
      message,
      assistant,
      selfUserId,
      trustScope: decision.customWorkspacePath ? 'owner_linked' : 'sandbox',
      sandboxed: decision.sandboxed,
      customWorkspacePath: decision.customWorkspacePath
    })
  }
}

export async function decideCollabPendingApproval(deps: {
  store: CoseatSocialStore
  transport: CollabDispatcherTransport
  clearApprovalTimer: (approvalId: string) => void
  reportApprovalTerminal: (
    approval: CoseatPendingAssistantApproval,
    status: 'expired' | 'rejected',
    detail: string
  ) => Promise<void>
  launchTurn: (params: CollabTurnLaunchParams) => void
  approvalId: string
  decision: 'approve' | 'reject'
  selfUserId: string
}): Promise<boolean> {
  const { store, transport, approvalId, decision, selfUserId } = deps
  deps.clearApprovalTimer(approvalId)
  const approval = store.getPendingApproval(approvalId)
  if (!approval || approval.status !== 'pending') {
    return false
  }
  if (approval.expiresAt <= Date.now()) {
    store.updateApprovalStatus(approval.id, 'expired')
    await deps.reportApprovalTerminal(approval, 'expired', '归属人确认超时，已取消执行')
    return false
  }
  if (decision === 'reject') {
    store.updateApprovalStatus(approval.id, 'rejected')
    await deps.reportApprovalTerminal(approval, 'rejected', '归属人已拒绝本次分派')
    return true
  }

  store.updateApprovalStatus(approval.id, 'approved')
  transport.notifyChanged()
  const conversation = store.getConversation(approval.conversationId)
  const assistant = conversation?.assistants.find((a) => a.id === approval.assistantId)
  if (!conversation || !assistant) {
    return false
  }

  if (approval.delegationId) {
    const delegation = store.getDelegation(approval.delegationId)
    if (!delegation || delegation.status === 'cancelled') {
      return false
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
      runKey: `${conversation.id}:del:${delegation.id}:${assistant.id}`,
      conversation,
      message: resolveDelegationParentMessage(store, conversation.id, delegation),
      assistant,
      selfUserId,
      trustScope: 'sandbox',
      sandboxed: assistant.sourceKind === 'local',
      customWorkspacePath: null,
      delegationContext: { role: 'child_reply', delegation }
    })
    return true
  }

  const triggerMessage =
    store.findCachedMessageById(approval.conversationId, approval.messageId) ??
    store.listRecentMessages(approval.conversationId, 40).find((m) => m.id === approval.messageId)
  if (!triggerMessage) {
    return false
  }
  deps.launchTurn({
    runKey: `${conversation.id}:${triggerMessage.id}:${assistant.id}`,
    conversation,
    message: triggerMessage,
    assistant,
    selfUserId,
    trustScope: 'sandbox',
    sandboxed: assistant.sourceKind === 'local',
    customWorkspacePath: null
  })
  return true
}
