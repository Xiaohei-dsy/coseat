import { randomUUID } from 'node:crypto'
import type { BotGroupMessage } from '../../shared/bots/bot-group'
import { botGroupReplyMentions } from '../../shared/bots/bot-group-mentions'
import {
  BOT_GROUP_MAX_HANDOFF_DEPTH,
  externalMemberKey,
  isExternalMemberKey
} from '../../shared/external-agents/external-agent-types'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { deliverTurn } from '../bots/bot-group-delivery'
import { blankMarkdownCode } from '../bots/bot-group-mention-handoffs'
import { reserveGroupTurns } from '../bots/bot-group-turn-reservation'
import type { BotGroupRuntime } from '../bots/bot-group-runtime'
import { createExternalPostSlot } from './external-group-hooks'
import {
  findInFlightRootMembers,
  findPendingMentionStageTargets
} from './group-mention-coordination'

export function isHandoffDepthExceeded(
  currentDepth: number,
  maxDepth = BOT_GROUP_MAX_HANDOFF_DEPTH
): boolean {
  return currentDepth >= maxDepth
}

export function nextHandoffDepth(currentDepth: number | undefined): number {
  return (currentDepth ?? 0) + 1
}

/** Wakes local or external members mentioned inside an external assistant's reply, enforcing the depth cap. */
export async function handOffExternalReplyMentions(input: {
  groups: BotGroupRuntime
  sourceMessage: BotGroupMessage
  speakerExternalId: string
  speakerName: string
  replyText: string
}): Promise<{ wokenMessages: BotGroupMessage[]; capped: boolean }> {
  const { groups, sourceMessage, speakerExternalId, speakerName, replyText } = input
  const currentDepth = sourceMessage.handoffDepth ?? 0
  if (isHandoffDepthExceeded(currentDepth)) {
    return { wokenMessages: [], capped: true }
  }
  const rootRequestId = sourceMessage.rootRequestId ?? sourceMessage.id
  const rootSequence = sourceMessage.rootSequence ?? sourceMessage.sequence
  const speakerId = externalMemberKey(speakerExternalId)
  const extPost = createExternalPostSlot()

  const wokenMessages = await runKeyedSerializedOperation(
    groups.queues,
    sourceMessage.groupId,
    async () => {
      const room = groups.store.room(sourceMessage.groupId, sourceMessage.threadId)
      const bots = groups.runtime.bots.list()
      const root = groups.store.message(rootRequestId)
      const inFlight = findInFlightRootMembers(
        groups.store,
        room,
        sourceMessage.threadId,
        rootRequestId,
        rootSequence
      )
      const pendingStageTargets = findPendingMentionStageTargets(root)
      const named = botGroupReplyMentions(
        await blankMarkdownCode(replyText),
        room,
        bots,
        speakerId
      ).filter(({ id }) => !inFlight.has(id) && !pendingStageTargets.has(id))
      const localTargets = named
        .map(({ id }) => id)
        .filter(
          (id) =>
            !isExternalMemberKey(id) &&
            room.members.some(
              (member) => member.botId === id && (member.stoppedThroughSequence ?? 0) < rootSequence
            ) &&
            bots.some((bot) => bot.id === id && !bot.paused)
        )
      const externalTargets = named.map(({ id }) => id).filter((id) => isExternalMemberKey(id))
      if (localTargets.length === 0 && externalTargets.length === 0) {
        return []
      }
      const { turns, contexts, history, completed } = await reserveGroupTurns(
        groups,
        room,
        sourceMessage.threadId,
        bots,
        localTargets
      )
      const extFields = extPost.prepareFields(room, externalTargets, history, completed)
      const place = {
        groupId: sourceMessage.groupId,
        ...(sourceMessage.threadId ? { threadId: sourceMessage.threadId } : {}),
        rootRequestId,
        rootSequence,
        handoffDepth: nextHandoffDepth(currentDepth)
      }
      const stored: BotGroupMessage[] = []
      groups.store.transaction(() => {
        for (const woken of turns) {
          stored.push(
            groups.store.append(
              {
                ...place,
                id: `ext-handoff:${randomUUID()}`,
                author: { kind: 'bot', id: speakerId, name: speakerName },
                text: `${speakerName} asked ${woken.botName}`,
                createdAt: Date.now(),
                requester: { id: speakerId, name: speakerName },
                mentioned: true,
                turns: [woken]
              },
              contexts
            )
          )
        }
        if (extFields.externalAsks?.length) {
          stored.push(
            groups.store.append({
              ...place,
              id: `ext-handoff:${randomUUID()}`,
              author: { kind: 'bot', id: speakerId, name: speakerName },
              text: replyText,
              createdAt: Date.now(),
              requester: { id: speakerId, name: speakerName },
              mentioned: true,
              turns: [],
              externalAsks: extFields.externalAsks
            })
          )
        }
      })
      groups.changed(sourceMessage.groupId)
      return stored
    }
  )

  for (const line of wokenMessages) {
    for (const turn of line.turns) {
      void deliverTurn(groups, line, turn)
    }
    extPost.dispatch(groups.runtime, line)
  }
  return { wokenMessages, capped: false }
}
