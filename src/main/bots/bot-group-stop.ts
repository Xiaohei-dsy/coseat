import { botGroupRemoteKey, botGroupRoom } from '../../shared/bots/bot-group'
import { externalMemberKey } from '../../shared/external-agents/external-agent-types'
import { structuredAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { requireStructuredHost } from './bot-chat-session'
import type { BotGroupRuntime } from './bot-group-runtime'
import { getExternalGroupGatewayHooks } from '../external-agent-gateway/external-group-hooks'
import { stopPendingMentionStages } from '../external-agent-gateway/group-mention-stages'

/** The cutoff and the cancels are one room operation, so a send at the new revision cannot start
 *  a turn that a late cancel then stops. */
export function stopBotGroup(
  groups: BotGroupRuntime,
  groupId: string,
  botId?: string,
  threadId?: string
) {
  return runKeyedSerializedOperation(groups.queues, groupId, async () => {
    const group = groups.store.get(groupId)
    const previous = botGroupRoom(group, threadId)
    const sequence = groups.store.roomMessages(groupId, threadId, 1)[0]?.sequence ?? 0
    const stopping = (member: { botId: string }) => !botId || member.botId === botId
    const members = previous.members.map((member) =>
      stopping(member) ? { ...member, stoppedThroughSequence: sequence } : member
    )
    // Remote and external members can't be cancelled synchronously: mark unanswered asks stopped.
    const stoppedExternalRequestIds: string[] = []
    for (const message of groups.store.roomMessages(groupId, threadId, 40)) {
      const stopsRemote = (ask: NonNullable<typeof message.remoteAsks>[number]) =>
        !ask.reply && !ask.stopped && stopping({ botId: botGroupRemoteKey(ask) })
      const stopsExternal = (ask: NonNullable<typeof message.externalAsks>[number]) =>
        !ask.reply && !ask.stopped && stopping({ botId: externalMemberKey(ask.externalAgentId) })
      const remoteHit = message.remoteAsks?.some(stopsRemote) ?? false
      const externalHit = message.externalAsks?.some(stopsExternal) ?? false
      if (remoteHit || externalHit) {
        groups.store.update({
          ...message,
          ...(remoteHit && message.remoteAsks
            ? {
                remoteAsks: message.remoteAsks.map((ask) =>
                  stopsRemote(ask) ? { ...ask, stopped: true as const } : ask
                )
              }
            : {}),
          ...(externalHit && message.externalAsks
            ? {
                externalAsks: message.externalAsks.map((ask) => {
                  if (!stopsExternal(ask)) {
                    return ask
                  }
                  stoppedExternalRequestIds.push(ask.requestId)
                  const { thinkingUntil: _clearedThinking, ...rest } = ask
                  return { ...rest, stopped: true as const }
                })
              }
            : {})
        })
      }
    }
    if (stoppedExternalRequestIds.length > 0) {
      getExternalGroupGatewayHooks(groups.runtime)?.onExternalAsksStopped(
        groupId,
        stoppedExternalRequestIds
      )
    }
    stopPendingMentionStages(groups.store, groupId, threadId, botId)
    groups.store.put({
      ...group,
      revision: group.revision + 1,
      ...(threadId
        ? {
            threads: group.threads?.map((thread) =>
              thread.id === threadId ? { ...thread, members } : thread
            )
          }
        : { members })
    })
    groups.changed(group.id)
    const localTargets = previous.members.filter(stopping)
    if (localTargets.length === 0) {
      return []
    }
    const host = await requireStructuredHost(groups.runtime)
    return Promise.all(
      localTargets.map(({ sessionId }) =>
        host.cancel(
          { callerKey: `bot-group-stop:${groupId}` },
          {
            envelope: {
              sessionId,
              clientOperationId: mintAgentSessionOperationId(Date.now()),
              expectedRuntimeFence:
                host.deps.store.requireWritableRecord(sessionId).lease.runtimeFence,
              payloadFingerprint: structuredAgentSessionPayloadFingerprint({
                method: 'agentSession.cancel',
                sessionId,
                fields: {}
              })
            }
          }
        )
      )
    )
  })
}
