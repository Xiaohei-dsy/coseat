import { rewriteBrandCopy } from '../../shared/branding/coseat-brand'
import type {
  CoseatPendingAssistantApproval,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  cancelLocalCollabSession,
  CollabTurnCancelledError,
  executeLocalCollabBotTurn,
  runCollabAssistantTurnExecution
} from './coseat-collab-bot-execution'
import {
  dispatchCollabDelegationReturn,
  dispatchIncomingCollabDelegation,
  type CollabTurnLaunchParams
} from './coseat-collab-delegation-dispatch'
import {
  decideCollabPendingApproval,
  dispatchIncomingCollabMentionMessage
} from './coseat-collab-mention-dispatch'
import {
  evaluateCollabDelegationGuardrail,
  evaluateCollabMentionGuardrail,
  type CollabDelegationDecision,
  type CollabDispatcherTransport,
  type CollabTurnDecision
} from './coseat-collab-sandbox'
import type { CoseatSocialStore } from './coseat-social-store'

export {
  evaluateCollabDelegationGuardrail,
  evaluateCollabMentionGuardrail,
  type CollabDelegationDecision,
  type CollabDispatcherTransport,
  type CollabTurnDecision
}

type ActiveCollabRun = {
  controller: AbortController
  conversationId: string
  topicId: string | null
  assistantId: string
  replyToMessageId: string
  delegationId?: string
  rootMessageId?: string
  sessionId?: string
}

export class CoseatCollabBotDispatcher {
  private readonly activeRuns = new Map<string, ActiveCollabRun>()
  private readonly approvalTimers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(
    private readonly runtime: OrcaRuntimeService,
    private readonly store: CoseatSocialStore,
    private readonly userDataRoot: string,
    private readonly transport: CollabDispatcherTransport,
    private readonly runLocalTurn = executeLocalCollabBotTurn
  ) {}

  handleIncomingMessage = (
    conversation: CoseatSocialConversation,
    message: CoseatSocialMessage,
    selfUserId: string
  ) =>
    dispatchIncomingCollabMentionMessage({
      store: this.store,
      transport: this.transport,
      hasActiveRun: (k) => this.activeRuns.has(k),
      launchTurn: (params) => void this.runAssistantTurn(params),
      conversation,
      message,
      selfUserId
    })

  handleIncomingDelegation = (
    conversation: CoseatSocialConversation,
    delegation: CoseatSocialDelegation,
    selfUserId: string
  ) =>
    dispatchIncomingCollabDelegation({
      store: this.store,
      transport: this.transport,
      hasActiveRun: (k) => this.activeRuns.has(k),
      scheduleApprovalExpiration: (apr) => this.scheduleApprovalExpiration(apr),
      launchTurn: (params) => void this.runAssistantTurn(params),
      conversation,
      delegation,
      selfUserId
    })

  handleDelegationReturnRequested = (
    conversation: CoseatSocialConversation,
    input: {
      delegation: CoseatSocialDelegation
      outcome: string
      childReplyMessageId: string | null
      summaryText: string
    },
    selfUserId: string
  ) =>
    dispatchCollabDelegationReturn({
      store: this.store,
      transport: this.transport,
      hasActiveRun: (k) => this.activeRuns.has(k),
      launchTurn: (params) => void this.runAssistantTurn(params),
      conversation,
      delegation: input.delegation,
      outcome: input.outcome,
      summaryText: input.summaryText,
      selfUserId
    })

  handleDelegationCancelled(delegation: CoseatSocialDelegation): void {
    for (const apr of this.store.cancelPendingApprovalsByDelegation(delegation.id)) {
      this.clearApprovalTimer(apr.id)
      this.transport.publishStatus({
        conversationId: apr.conversationId,
        topicId: apr.topicId ?? null,
        assistantId: apr.assistantId,
        replyToMessageId: apr.messageId,
        status: 'idle'
      })
    }
    for (const [key, run] of this.activeRuns) {
      if (
        run.delegationId === delegation.id ||
        (run.rootMessageId && run.rootMessageId === delegation.rootMessageId)
      ) {
        run.controller.abort()
        if (run.sessionId) {
          void cancelLocalCollabSession(this.runtime, run.conversationId, run.sessionId)
        }
        this.transport.publishStatus({
          conversationId: run.conversationId,
          topicId: run.topicId,
          assistantId: run.assistantId,
          replyToMessageId: run.replyToMessageId,
          status: 'idle'
        })
        this.activeRuns.delete(key)
      }
    }
    this.transport.notifyChanged()
  }

  decidePendingApproval = (
    approvalId: string,
    decision: 'approve' | 'reject',
    selfUserId: string
  ) =>
    decideCollabPendingApproval({
      store: this.store,
      transport: this.transport,
      clearApprovalTimer: (id) => this.clearApprovalTimer(id),
      reportApprovalTerminal: (apr, st, detail) => this.reportApprovalTerminal(apr, st, detail),
      launchTurn: (params) => void this.runAssistantTurn(params),
      approvalId,
      decision,
      selfUserId
    })

  private async reportApprovalTerminal(
    approval: CoseatPendingAssistantApproval,
    status: 'expired' | 'rejected',
    detail: string
  ): Promise<void> {
    if (approval.delegationId) {
      await this.transport
        .updateDelegationStatus?.({
          conversationId: approval.conversationId,
          delegationId: approval.delegationId,
          status,
          detail
        })
        .catch(() => undefined)
    }
    this.transport.publishStatus({
      conversationId: approval.conversationId,
      topicId: approval.topicId ?? null,
      assistantId: approval.assistantId,
      replyToMessageId: approval.messageId,
      status: 'rejected',
      detail
    })
    this.transport.notifyChanged()
  }

  private scheduleApprovalExpiration(approval: CoseatPendingAssistantApproval): void {
    const timer = setTimeout(
      () => {
        this.approvalTimers.delete(approval.id)
        const current = this.store.getPendingApproval(approval.id)
        if (!current || current.status !== 'pending') {
          return
        }
        this.store.updateApprovalStatus(current.id, 'expired')
        void this.reportApprovalTerminal(current, 'expired', '归属人确认超时（5 分钟未处理）')
      },
      Math.max(0, approval.expiresAt - Date.now())
    )
    timer.unref?.()
    this.approvalTimers.set(approval.id, timer)
  }

  private clearApprovalTimer(approvalId: string): void {
    const timer = this.approvalTimers.get(approvalId)
    if (timer) {
      clearTimeout(timer)
      this.approvalTimers.delete(approvalId)
    }
  }

  private async runAssistantTurn(input: CollabTurnLaunchParams): Promise<void> {
    if (this.activeRuns.has(input.runKey)) {
      return
    }
    const { conversation, message, assistant, delegationContext } = input
    const topicId = delegationContext
      ? delegationContext.delegation.topicId
      : (message.topicId ?? null)
    const controller = new AbortController()
    const runRecord: ActiveCollabRun = {
      controller,
      conversationId: conversation.id,
      topicId,
      assistantId: assistant.id,
      replyToMessageId: message.id,
      delegationId: delegationContext?.delegation.id,
      rootMessageId: delegationContext?.delegation.rootMessageId ?? message.id
    }
    this.activeRuns.set(input.runKey, runRecord)
    this.transport.publishStatus({
      conversationId: conversation.id,
      topicId,
      assistantId: assistant.id,
      replyToMessageId: message.id,
      status: 'thinking',
      detail:
        delegationContext?.role === 'consult_return'
          ? '正在汇总子任务结果…'
          : delegationContext
            ? '正在执行分派任务…'
            : '正在思考…'
    })
    try {
      await runCollabAssistantTurnExecution({
        runtime: this.runtime,
        store: this.store,
        userDataRoot: this.userDataRoot,
        conversation,
        message,
        assistant,
        selfUserId: input.selfUserId,
        trustScope: input.trustScope,
        sandboxed: input.sandboxed,
        customWorkspacePath: input.customWorkspacePath,
        signal: controller.signal,
        onSessionBound: (sessionId) => {
          runRecord.sessionId = sessionId
        },
        delegationContext: delegationContext ?? null,
        transport: this.transport,
        runLocalTurn: this.runLocalTurn
      })
    } catch (error) {
      if (!(error instanceof CollabTurnCancelledError) && !controller.signal.aborted) {
        const detail = rewriteBrandCopy(error instanceof Error ? error.message : '助手执行失败')
        if (delegationContext) {
          const isReturnWithChild =
            delegationContext.role === 'consult_return' &&
            Boolean(delegationContext.delegation.childReplyMessageId)
          void this.transport
            .updateDelegationStatus?.({
              conversationId: conversation.id,
              delegationId: delegationContext.delegation.id,
              status: isReturnWithChild ? 'completed' : 'failed',
              detail: (isReturnWithChild
                ? `汇总回传未完成，已保留子回复：${detail}`
                : detail
              ).slice(0, 180)
            })
            .catch(() => undefined)
        } else {
          void this.transport
            .commitSystemNotice?.({
              conversationId: conversation.id,
              topicId,
              assistantId: assistant.id,
              replyToMessageId: message.id,
              clientMessageId: `collab-error:${message.id}:${assistant.id}`,
              contentMd: `「${assistant.displayName}」响应失败：${detail.slice(0, 180)}`
            })
            .catch(() => undefined)
        }
      }
      this.transport.publishStatus({
        conversationId: conversation.id,
        topicId,
        assistantId: assistant.id,
        replyToMessageId: message.id,
        status: 'idle'
      })
    } finally {
      this.activeRuns.delete(input.runKey)
    }
  }
}
