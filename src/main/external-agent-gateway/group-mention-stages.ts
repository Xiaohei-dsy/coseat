import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import type { BotGroupMentionStages } from '../../shared/external-agents/smart-router-types'
import { botGroupRemoteKey } from '../../shared/bots/bot-group'
import {
  externalMemberKey,
  isExternalMemberKey
} from '../../shared/external-agents/external-agent-types'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { deliverTurn } from '../bots/bot-group-delivery'
import { deliverRemoteAsks } from '../bots/bot-group-remote'
import { remoteAsksFor } from '../bots/bot-group-remote-question'
import type { BotGroupRuntime } from '../bots/bot-group-runtime'
import type { BotGroupStore } from '../bots/bot-group-store'
import { reserveGroupTurns } from '../bots/bot-group-turn-reservation'
import { createExternalPostSlot } from './external-group-hooks'
import { STAGE_RELAY_REQUESTER_ID } from './group-mention-coordination'
import { collectCompactExternalMembers } from './group-roster-context'

export {
  buildMultiMentionCoordinationHint,
  buildStagedHandoffHint,
  findInFlightRootMembers,
  findPendingMentionStageTargets,
  resolveMessageCoordinationHint,
  STAGE_RELAY_REQUESTER_ID
} from './group-mention-coordination'

function isStageMessageSettled(
  stageMessage: BotGroupMessage,
  room: Pick<BotGroup, 'members'>,
  rootSequence: number
): boolean {
  const activeLocal = new Set(
    room.members
      .filter((member) => (member.stoppedThroughSequence ?? 0) < rootSequence)
      .map((member) => member.botId)
  )
  const turnsSettled = stageMessage.turns.every(
    (turn) =>
      turn.reply !== undefined ||
      Boolean(turn.error) ||
      Boolean(turn.revoked) ||
      !activeLocal.has(turn.botId)
  )
  const externalSettled = (stageMessage.externalAsks ?? []).every(
    (ask) => Boolean(ask.reply) || Boolean(ask.error) || Boolean(ask.stopped)
  )
  const remoteSettled = (stageMessage.remoteAsks ?? []).every(
    (ask) => Boolean(ask.reply) || ask.state === 'failed' || Boolean(ask.stopped)
  )
  return turnsSettled && externalSettled && remoteSettled
}

function filterEligibleStageAudience(
  memberKeys: readonly string[],
  room: Pick<BotGroup, 'members' | 'remoteMembers' | 'externalMembers'>,
  bots: readonly { id: string; paused?: boolean }[],
  rootSequence: number
): string[] {
  const eligibleLocal = new Set(
    room.members
      .filter(
        (member) =>
          (member.stoppedThroughSequence ?? 0) < rootSequence &&
          bots.some((bot) => bot.id === member.botId && !bot.paused)
      )
      .map((member) => member.botId)
  )
  const eligibleExternal = new Set(
    (room.externalMembers ?? []).map((member) => externalMemberKey(member.externalAgentId))
  )
  const eligibleRemote = new Set((room.remoteMembers ?? []).map(botGroupRemoteKey))
  return memberKeys.filter((key) =>
    isExternalMemberKey(key)
      ? eligibleExternal.has(key)
      : key.startsWith('remote:')
        ? eligibleRemote.has(key)
        : eligibleLocal.has(key)
  )
}

/** Stops pending sequential stages when the user clicks Stop on the room or a pending member. */
export function stopPendingMentionStages(
  store: Pick<BotGroupStore, 'roomMessages' | 'update'>,
  groupId: string,
  threadId: string | undefined,
  botId?: string
): void {
  for (const message of store.roomMessages(groupId, threadId, 40)) {
    const plan = message.mentionStages
    if (!plan || plan.status !== 'running') {
      continue
    }
    const shouldStop =
      !botId ||
      plan.stages.some(
        (stage, index) => index >= plan.currentStageIndex && stage.memberKeys.includes(botId)
      )
    if (!shouldStop) {
      continue
    }
    const nextPlan: BotGroupMentionStages = {
      ...plan,
      status: 'stopped',
      stages: plan.stages.map((stage) =>
        stage.status === 'pending' ? { ...stage, status: 'stopped' } : stage
      )
    }
    store.update({ ...message, mentionStages: nextPlan })
  }
}

/** Advances a running sequential mention plan when its active stage has fully settled. */
export async function advanceGroupMentionStagesIfSettled(
  groups: BotGroupRuntime,
  settledMessage: Pick<BotGroupMessage, 'id' | 'groupId' | 'threadId' | 'rootRequestId'>
): Promise<BotGroupMessage | null> {
  const rootId = settledMessage.rootRequestId ?? settledMessage.id
  let remoteBodies: Map<string, string> | null = null
  const extPost = createExternalPostSlot()

  const dispatched = await runKeyedSerializedOperation(
    groups.queues,
    settledMessage.groupId,
    async () => {
      const root = groups.store.message(rootId)
      const plan = root?.mentionStages
      if (!root || !plan || plan.status !== 'running') {
        return null
      }
      const room = groups.store.room(root.groupId, root.threadId)
      const activeStage = plan.stages[plan.currentStageIndex]
      if (!activeStage) {
        return null
      }
      const activeMsgId =
        activeStage.dispatchedMessageId ?? (plan.currentStageIndex === 0 ? root.id : undefined)
      const stageMsg = activeMsgId ? groups.store.message(activeMsgId) : null
      if (!stageMsg || !isStageMessageSettled(stageMsg, room, root.sequence)) {
        return null
      }

      const bots = groups.runtime.bots.list()
      const updatedStages = plan.stages.map((stage, index) =>
        index === plan.currentStageIndex ? { ...stage, status: 'done' as const } : { ...stage }
      )

      let nextIndex = plan.currentStageIndex + 1
      let nextAudience: string[] = []
      while (nextIndex < updatedStages.length) {
        nextAudience = filterEligibleStageAudience(
          updatedStages[nextIndex].memberKeys,
          room,
          bots,
          root.sequence
        )
        if (nextAudience.length > 0) {
          break
        }
        updatedStages[nextIndex] = { ...updatedStages[nextIndex], status: 'done' }
        nextIndex += 1
      }

      if (nextIndex >= updatedStages.length || nextAudience.length === 0) {
        groups.store.update({
          ...root,
          mentionStages: {
            ...plan,
            status: 'completed',
            currentStageIndex: updatedStages.length - 1,
            stages: updatedStages
          }
        })
        groups.changed(root.groupId)
        return null
      }

      const localTargets = nextAudience.filter(
        (id) => !isExternalMemberKey(id) && !id.startsWith('remote:')
      )
      const { turns, contexts, history, completed } = await reserveGroupTurns(
        groups,
        room,
        root.threadId,
        bots,
        localTargets
      )
      const stageMessageId = `stage:${root.id}:${nextIndex}`
      const remote = remoteAsksFor(
        room,
        nextAudience,
        history,
        completed,
        { id: stageMessageId, text: root.text, images: root.images ?? [] },
        groups.store.get(room.id).name
      )
      const compactMembers = await collectCompactExternalMembers(groups.runtime, room)
      const extFields = extPost.prepareFields(
        room,
        nextAudience,
        history,
        completed,
        compactMembers
      )
      const prevNames = activeStage.memberNames.join('、')
      const createdHolder: { message: BotGroupMessage | null } = { message: null }

      groups.store.transaction(() => {
        const created = groups.store.append(
          {
            id: stageMessageId,
            groupId: root.groupId,
            ...(root.threadId ? { threadId: root.threadId } : {}),
            rootRequestId: root.id,
            rootSequence: root.sequence,
            handoffDepth: 0,
            author: { kind: 'bot', id: STAGE_RELAY_REQUESTER_ID, name: prevNames },
            text: root.text,
            ...(root.images?.length ? { images: root.images } : {}),
            ...(root.replyTo ? { replyTo: root.replyTo } : {}),
            createdAt: Date.now(),
            requester: { id: STAGE_RELAY_REQUESTER_ID, name: prevNames },
            mentioned: true,
            turns,
            ...(remote?.asks ? { remoteAsks: remote.asks } : {}),
            ...extFields
          },
          contexts
        )
        createdHolder.message = created
        updatedStages[nextIndex] = {
          ...updatedStages[nextIndex],
          status: 'active',
          dispatchedMessageId: created.id
        }
        groups.store.update({
          ...root,
          mentionStages: {
            ...plan,
            status: 'running',
            currentStageIndex: nextIndex,
            stages: updatedStages
          }
        })
      })
      remoteBodies = remote?.bodies ?? null
      groups.changed(root.groupId)
      return createdHolder.message
    }
  )

  if (!dispatched) {
    return null
  }
  void deliverRemoteAsks(groups, dispatched, remoteBodies)
  extPost.dispatch(groups.runtime, dispatched)
  for (const turn of dispatched.turns) {
    void deliverTurn(groups, dispatched, turn)
  }
  return dispatched
}

/** On startup: advances any running mention-stage plan whose active stage already settled before restart. */
export async function recoverPendingMentionStages(groups: BotGroupRuntime): Promise<void> {
  for (const group of groups.store.list()) {
    const threadIds: (string | undefined)[] = [
      undefined,
      ...(group.threads ?? []).map((thread) => thread.id)
    ]
    for (const threadId of threadIds) {
      for (const message of groups.store.roomMessages(group.id, threadId, 20)) {
        if (message.mentionStages?.status === 'running') {
          await advanceGroupMentionStagesIfSettled(groups, message)
        }
      }
    }
  }
}
