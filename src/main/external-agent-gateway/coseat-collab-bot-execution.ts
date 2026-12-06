import type {
  CoseatCollabTrustScope,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialGroupAssistant,
  CoseatSocialMessage,
  CoseatSocialMessageDelegationRole
} from '../../shared/external-agents/coseat-social-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { parseCollabDelegationDirectives } from './coseat-collab-delegation-parser'
import {
  CollabTurnCancelledError,
  executeExternalCollabAssistantTurn,
  type executeLocalCollabBotTurn
} from './coseat-collab-local-session-runner'
import {
  MAX_COLLAB_DELEGATION_HOPS,
  resolveCollabRosterPromptInjection
} from './coseat-collab-roster'
import {
  buildCollabTurnPrompt,
  ensureCollabAssistantSandboxDir,
  type CollabDispatcherTransport
} from './coseat-collab-sandbox'
import type { CoseatSocialStore } from './coseat-social-store'

export {
  cancelLocalCollabSession,
  CollabTurnCancelledError,
  executeExternalCollabAssistantTurn,
  executeLocalCollabBotTurn
} from './coseat-collab-local-session-runner'

export async function runCollabAssistantTurnExecution(input: {
  runtime: OrcaRuntimeService
  store: CoseatSocialStore
  userDataRoot: string
  conversation: CoseatSocialConversation
  message: CoseatSocialMessage
  assistant: CoseatSocialGroupAssistant
  selfUserId: string
  trustScope?: CoseatCollabTrustScope
  sandboxed: boolean
  customWorkspacePath: string | null
  signal?: AbortSignal
  onSessionBound?: (sessionId: string) => void
  delegationContext?: {
    role: CoseatSocialMessageDelegationRole
    delegation: CoseatSocialDelegation
    returnOutcome?: string
    returnSummary?: string
  } | null
  transport: CollabDispatcherTransport
  runLocalTurn: typeof executeLocalCollabBotTurn
}): Promise<void> {
  const { conversation, message, assistant, transport, delegationContext } = input
  const { prepareCollabSandboxFiles, uploadCollabOutboxFiles } =
    await import('./coseat-collab-files-sync')

  const trustScope: CoseatCollabTrustScope =
    input.trustScope ?? (input.customWorkspacePath ? 'owner_linked' : 'sandbox')
  const topicId = delegationContext
    ? delegationContext.delegation.topicId
    : (message.topicId ?? null)
  const topicTitle = topicId
    ? (conversation.topics?.find((t) => t.id === topicId)?.title ?? null)
    : null
  const userNames = new Map(
    conversation.members.filter((m) => m.user).map((m) => [m.userId, m.user!.displayName])
  )
  const originUserId = delegationContext
    ? delegationContext.delegation.originUserId
    : (message.senderUserId ?? '')
  const originMember = conversation.members.find((m) => m.userId === originUserId)?.user
  const owner = conversation.members.find((m) => m.userId === assistant.ownerUserId)?.user
  const originUserName =
    delegationContext?.delegation.originUserName ?? originMember?.displayName ?? '好友'
  const originHandle = originMember?.handle ?? 'member'

  const delegationChain = delegationContext ? delegationContext.delegation.delegationChain : []
  const hop = delegationContext ? delegationContext.delegation.hop : 0
  const canDelegate =
    delegationContext?.role !== 'consult_return' && hop < MAX_COLLAB_DELEGATION_HOPS

  const isPureOwnerTurn = delegationContext
    ? delegationContext.role === 'consult_return'
      ? originUserId === input.selfUserId &&
        delegationContext.delegation.toAssistantSnapshot.ownerUserId === input.selfUserId
      : originUserId === input.selfUserId &&
        delegationChain.every((n) => n.ownerUserId === input.selfUserId)
    : message.senderUserId === input.selfUserId

  const existingScoped =
    assistant.sourceKind === 'local'
      ? input.store.getCollabAssistantTopicSession(
          conversation.id,
          assistant.id,
          topicId,
          trustScope
        )
      : null
  const roster = resolveCollabRosterPromptInjection({
    conversation,
    selfAssistant: assistant,
    originUserId,
    originUserName,
    delegationChain,
    hop,
    canDelegate,
    previousRosterDigest: existingScoped?.rosterDigest ?? null,
    previousStatusJson: existingScoped?.lastRosterStatusJson ?? null
  })

  const filePrep =
    assistant.sourceKind === 'local'
      ? await prepareCollabSandboxFiles({
          sandboxDir: ensureCollabAssistantSandboxDir(
            input.userDataRoot,
            conversation.id,
            assistant.id
          ),
          conversationId: conversation.id,
          listGroupFiles: transport.listGroupFiles,
          downloadAttachmentBuffer: transport.downloadAttachmentBuffer
        })
      : { groupFilesDir: null, outboxDir: null, syncedFiles: [], outboxBefore: null }

  const prompt = buildCollabTurnPrompt({
    groupName: conversation.name,
    topicTitle,
    assistantName: assistant.displayName,
    ownerName: owner?.displayName ?? assistant.ownerDisplayName,
    requesterName: originUserName,
    requesterHandle: originHandle,
    isOwnerRequest: isPureOwnerTurn,
    sandboxed: input.sandboxed,
    recentCloudMessages: input.store.listRecentMessages(conversation.id, 30, { topicId }),
    triggerMessage: message,
    userDisplayNamesById: userNames,
    groupFilesDir: filePrep.groupFilesDir,
    outboxDir: filePrep.outboxDir,
    syncedFiles: filePrep.syncedFiles,
    rosterBlock: roster.text,
    canDelegate,
    hasDispatchablePeer: roster.hasDispatchablePeer,
    delegationContext: delegationContext ?? null
  })

  const replyText =
    assistant.sourceKind === 'local'
      ? await input.runLocalTurn({
          runtime: input.runtime,
          store: input.store,
          userDataRoot: input.userDataRoot,
          conversationId: conversation.id,
          topicId,
          trustScope,
          assistant,
          messageId: message.id,
          prompt,
          customWorkspacePath: input.customWorkspacePath,
          signal: input.signal,
          onSessionBound: input.onSessionBound,
          onStreamDelta: (text) =>
            transport.publishStreamDelta({
              conversationId: conversation.id,
              topicId,
              assistantId: assistant.id,
              replyToMessageId: message.id,
              text,
              done: false
            })
        })
      : await executeExternalCollabAssistantTurn({
          runtime: input.runtime,
          conversationId: conversation.id,
          assistant
        })

  if (input.signal?.aborted) {
    throw new CollabTurnCancelledError()
  }

  if (assistant.sourceKind === 'local') {
    input.store.updateCollabAssistantSessionRosterState({
      conversationId: conversation.id,
      assistantId: assistant.id,
      topicId,
      trustScope,
      rosterDigest: roster.rosterDigest,
      lastRosterStatusJson: roster.statusJson
    })
  }

  const parsedDelegation = parseCollabDelegationDirectives(replyText, { canDelegate })
  const uploadedAttachmentIds = await uploadCollabOutboxFiles({
    conversationId: conversation.id,
    topicId,
    outboxDir: filePrep.outboxDir,
    outboxBefore: filePrep.outboxBefore,
    uploadAttachment: transport.uploadAssistantAttachment
  })

  const finalContent = parsedDelegation.cleanedContentMd.trim() || '（助手未返回文本内容）'
  const clientMessageId = delegationContext
    ? `collab-del:${delegationContext.delegation.id}:${delegationContext.role}:${assistant.id}`
    : `collab-reply:${message.id}:${assistant.id}`

  await transport.commitAssistantReply({
    conversationId: conversation.id,
    topicId,
    assistantId: assistant.id,
    replyToMessageId: message.id,
    clientMessageId,
    contentMd: finalContent,
    ...(uploadedAttachmentIds.length > 0 ? { attachmentIds: uploadedAttachmentIds } : {}),
    ...(delegationContext
      ? {
          delegationId: delegationContext.delegation.id,
          delegationRole: delegationContext.role
        }
      : {}),
    ...(parsedDelegation.delegations.length > 0
      ? { delegations: parsedDelegation.delegations }
      : {})
  })
  transport.publishStreamDelta({
    conversationId: conversation.id,
    topicId,
    assistantId: assistant.id,
    replyToMessageId: message.id,
    text: finalContent,
    done: true
  })
  transport.publishStatus({
    conversationId: conversation.id,
    topicId,
    assistantId: assistant.id,
    replyToMessageId: message.id,
    status: 'idle'
  })
}
