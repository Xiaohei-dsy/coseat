import { randomUUID } from 'node:crypto'
import { structuredAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { rewriteBrandCopy } from '../../shared/branding/coseat-brand'
import type {
  CoseatCollabTrustScope,
  CoseatSocialGroupAssistant
} from '../../shared/external-agents/coseat-social-types'
import { botGroupCompletedText } from '../../shared/bots/bot-group'
import { botChatReads } from '../bots/bot-chat-reads'
import { botMessageBody, requireStructuredHost, startBotSession } from '../bots/bot-chat-session'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { sendAgentTurn } from '../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { ensureCollabAssistantSandboxDir } from './coseat-collab-sandbox'
import type { CoseatSocialStore } from './coseat-social-store'

const STREAM_THROTTLE_MS = 400
const LOCAL_TURN_POLL_MS = 350
const LOCAL_TURN_TIMEOUT_MS = 180_000

export class CollabTurnCancelledError extends Error {
  constructor() {
    super('协作群助手回合已被人工中止')
    this.name = 'CollabTurnCancelledError'
  }
}

export async function cancelLocalCollabSession(
  runtime: OrcaRuntimeService,
  conversationId: string,
  sessionId: string
): Promise<void> {
  try {
    const host = await requireStructuredHost(runtime)
    const record = host.deps.store.requireWritableRecord(sessionId)
    await host.cancel(
      { callerKey: `coseat-collab-cancel:${conversationId}` },
      {
        envelope: {
          sessionId,
          clientOperationId: mintAgentSessionOperationId(Date.now()),
          expectedRuntimeFence: record.lease.runtimeFence,
          payloadFingerprint: structuredAgentSessionPayloadFingerprint({
            method: 'agentSession.cancel',
            sessionId,
            fields: {}
          })
        }
      }
    )
  } catch {
    // Session may already be settled or closed
  }
}

export async function executeLocalCollabBotTurn(input: {
  runtime: OrcaRuntimeService
  store: CoseatSocialStore
  userDataRoot: string
  conversationId: string
  topicId?: string | null
  trustScope?: CoseatCollabTrustScope
  assistant: CoseatSocialGroupAssistant
  messageId: string
  prompt: string
  customWorkspacePath: string | null
  signal?: AbortSignal
  onSessionBound?: (sessionId: string) => void
  onStreamDelta: (text: string) => void
}): Promise<string> {
  if (input.signal?.aborted) {
    throw new CollabTurnCancelledError()
  }
  const bot = input.runtime.bots.list().find((b) => b.id === input.assistant.localSourceId)
  if (!bot) {
    throw new Error('本机未找到对应本地助手，可能已被删除')
  }

  const trustScope: CoseatCollabTrustScope = input.trustScope ?? 'sandbox'
  const sandboxDir = ensureCollabAssistantSandboxDir(
    input.userDataRoot,
    input.conversationId,
    input.assistant.id
  )
  const workingDir = input.customWorkspacePath?.trim() || sandboxDir
  const existingSession = input.store.getCollabAssistantTopicSession(
    input.conversationId,
    input.assistant.id,
    input.topicId,
    trustScope
  )
  const appStore = input.runtime.requireStore()
  const existingWs = existingSession?.folderWorkspaceId
    ? appStore.getFolderWorkspace?.(existingSession.folderWorkspaceId)
    : null
  const workspaceMatches = Boolean(existingWs && existingWs.folderPath === workingDir)

  let sessionId =
    workspaceMatches && existingSession && existingSession.sessionId.length <= 100
      ? existingSession.sessionId
      : `coseat-collab-${randomUUID()}`
  let folderWorkspaceId = workspaceMatches ? (existingSession?.folderWorkspaceId ?? null) : null

  if (!folderWorkspaceId || !appStore.getFolderWorkspace?.(folderWorkspaceId)) {
    const botHomeWs = appStore.getFolderWorkspace?.(bot.folderWorkspaceId)
    if (botHomeWs && appStore.createFolderWorkspace) {
      const createdWs = appStore.createFolderWorkspace({
        projectGroupId: botHomeWs.projectGroupId,
        folderPath: workingDir,
        name: `collab-${input.assistant.displayName}`
      })
      folderWorkspaceId = createdWs.id
    } else {
      folderWorkspaceId = bot.folderWorkspaceId
    }
  }

  const isolatedBot = {
    ...bot,
    folderWorkspaceId,
    permissionMode: 'ask' as const
  }

  const operationId = mintAgentSessionOperationId(Date.now())
  const host = await requireStructuredHost(input.runtime)
  const hasConversation = workspaceMatches && Boolean(host.deps.store.getConversation(sessionId))

  if (!hasConversation) {
    sessionId = await startBotSession(input.runtime, isolatedBot, {
      sessionId,
      background: true,
      message: {
        text: input.prompt,
        clientMessageId: operationId
      }
    })
    input.store.saveCollabAssistantTopicSession({
      conversationId: input.conversationId,
      assistantId: input.assistant.id,
      topicId: input.topicId,
      trustScope,
      sessionId,
      folderWorkspaceId
    })
  } else {
    const outcome = await sendAgentTurn({
      kind: 'structured-session',
      host,
      sessionId,
      callerKey: `coseat-collab:${input.conversationId}:${input.assistant.id}`,
      turn: {
        body: botMessageBody(input.prompt),
        operationId,
        expectedRuntimeFence: host.deps.store.requireWritableRecord(sessionId).lease.runtimeFence,
        delivery: 'queue',
        personsMessage: true
      }
    })
    if (outcome.kind === 'refused') {
      throw new Error(rewriteBrandCopy(outcome.refusal.message))
    }
  }
  input.onSessionBound?.(sessionId)

  const reads = botChatReads(input.runtime)
  const startedAt = Date.now()
  let lastBroadcastText = ''
  let lastBroadcastAt = 0

  while (Date.now() - startedAt < LOCAL_TURN_TIMEOUT_MS) {
    if (input.signal?.aborted) {
      await cancelLocalCollabSession(input.runtime, input.conversationId, sessionId)
      throw new CollabTurnCancelledError()
    }
    await new Promise((res) => setTimeout(res, LOCAL_TURN_POLL_MS))
    if (input.signal?.aborted) {
      await cancelLocalCollabSession(input.runtime, input.conversationId, sessionId)
      throw new CollabTurnCancelledError()
    }
    const turnMap = await reads.turnItems(sessionId, [{ operationId }])
    const items = turnMap.get(operationId) ?? []
    const currentText = botGroupCompletedText(items) ?? ''
    const now = Date.now()
    if (
      currentText &&
      currentText !== lastBroadcastText &&
      now - lastBroadcastAt >= STREAM_THROTTLE_MS
    ) {
      lastBroadcastText = currentText
      lastBroadcastAt = now
      input.onStreamDelta(currentText)
    }
    const settled = items.some((item) => item.body.kind === 'turn' && item.body.state !== 'running')
    if (settled) {
      return currentText
    }
  }

  if (lastBroadcastText) {
    return lastBroadcastText
  }
  throw new Error('本地助手响应超时')
}

export async function executeExternalCollabAssistantTurn(input: {
  runtime: OrcaRuntimeService
  conversationId: string
  assistant: CoseatSocialGroupAssistant
}): Promise<string> {
  const { runtimeExternalAgentGateway } = await import('./external-agent-gateway-service')
  const gateway = runtimeExternalAgentGateway(input.runtime)
  const agent = gateway.store.getAgent(input.assistant.localSourceId)
  if (!agent) {
    throw new Error('未找到对应的外部助手，可能已解除配对')
  }
  if (!agent.wake.enabled || !agent.wake.url) {
    throw new Error(`外部助手「${agent.name}」未配置 Wake 唤醒地址，暂无法在云端协作群自动响应`)
  }
  const wakeResult = await gateway.wakeDispatcher.dispatch({
    agentId: agent.id,
    groupId: input.conversationId,
    requestId: randomUUID(),
    isOwnerMention: false
  })
  if (!wakeResult.ok) {
    throw new Error(wakeResult.error ?? wakeResult.skipped ?? '外部助手唤醒失败')
  }
  return `已唤醒外部助手「${agent.name}」处理该请求。`
}
