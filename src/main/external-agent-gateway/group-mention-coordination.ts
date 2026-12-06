import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import { externalMemberKey } from '../../shared/external-agents/external-agent-types'
import type { BotGroupStore } from '../bots/bot-group-store'

export const STAGE_RELAY_REQUESTER_ID = 'system:stage-relay'

/** Hint for an active stage when the backend owns the handoff to later stages. */
export function buildStagedHandoffHint(nextStageNames: readonly string[]): string {
  const nextList = nextStageNames.join(', ')
  return [
    'This message is part of an ordered multi-member relay managed by Coseat.',
    `Focus on your own part now. After you finish, Coseat will automatically wake the next stage (${nextList}) with your reply in room history.`,
    `Do NOT @-mention ${nextList} in your reply, as the system handles the handoff automatically.`
  ].join(' ')
}

/** Natural-voice coordination hint when >= 2 members are woken in parallel without backend staging. */
export function buildMultiMentionCoordinationHint(
  allMentionedNames: readonly string[],
  currentMemberName: string
): string {
  const others = allMentionedNames.filter((name) => name !== currentMemberName)
  const peerList = (others.length > 0 ? others : allMentionedNames).join(', ')
  const exampleName = others[0] ?? 'their name'
  return [
    `The owner's message explicitly addressed multiple members (${peerList} and you).`,
    "First judge whether your part depends on another mentioned member's output:",
    '1) If your part is independent, complete it directly.',
    `2) If you must wait for another member's output first, reply briefly in your own natural voice that you will wait (do not guess or fabricate their output), and NEVER put "@" before their name when saying you will wait (write their plain name, e.g. ${exampleName}, NOT @${exampleName}) so you do not trigger a duplicate wake loop.`,
    '3) If another mentioned member is waiting on your output, explicitly @Name them once you finish to hand off.'
  ].join(' ')
}

function collectDispatchedRecipientNames(message: BotGroupMessage): string[] {
  const names: string[] = []
  const seen = new Set<string>()
  const add = (name: string) => {
    if (name && !seen.has(name)) {
      seen.add(name)
      names.push(name)
    }
  }
  for (const turn of message.turns) {
    add(turn.botName)
  }
  for (const ask of message.externalAsks ?? []) {
    add(ask.name)
  }
  for (const ask of message.remoteAsks ?? []) {
    add(ask.name)
  }
  return names
}

/** Resolves the single coordination hint (if any) for a local turn or external ask. */
export function resolveMessageCoordinationHint(
  message: BotGroupMessage,
  original: BotGroupMessage,
  currentMemberName: string
): string | undefined {
  const stages = original.mentionStages
  if (stages && stages.stages.length >= 2) {
    const stageIdx = stages.stages.findIndex(
      (stage, index) =>
        (stage.dispatchedMessageId ?? (index === 0 ? original.id : undefined)) === message.id
    )
    if (stageIdx !== -1 && stageIdx + 1 < stages.stages.length) {
      return buildStagedHandoffHint(stages.stages[stageIdx + 1].memberNames)
    }
    return undefined
  }
  if (
    message.id === original.id &&
    original.author.kind === 'owner' &&
    !original.smartRoute &&
    original.text.includes('@') &&
    !/@everyone(?:\b|$)/i.test(original.text)
  ) {
    const recipients = collectDispatchedRecipientNames(original)
    if (recipients.length >= 2) {
      return buildMultiMentionCoordinationHint(recipients, currentMemberName)
    }
  }
  return undefined
}

/** Finds audience IDs (`botId`, `external:<id>`) currently in flight under the same rootRequestId. */
export function findInFlightRootMembers(
  store: Pick<BotGroupStore, 'roomMessages'>,
  room: Pick<BotGroup, 'id' | 'members'>,
  threadId: string | undefined,
  rootRequestId: string,
  rootSequence: number
): Set<string> {
  const inFlight = new Set<string>()
  const stoppedLocal = new Set(
    room.members
      .filter((member) => (member.stoppedThroughSequence ?? 0) >= rootSequence)
      .map((member) => member.botId)
  )
  for (const entry of store.roomMessages(room.id, threadId, 40)) {
    if ((entry.rootRequestId ?? entry.id) !== rootRequestId) {
      continue
    }
    for (const turn of entry.turns) {
      if (
        turn.reply === undefined &&
        !turn.error &&
        !turn.revoked &&
        !stoppedLocal.has(turn.botId)
      ) {
        inFlight.add(turn.botId)
      }
    }
    for (const ask of entry.externalAsks ?? []) {
      if (!ask.reply && !ask.error && !ask.stopped) {
        inFlight.add(externalMemberKey(ask.externalAgentId))
      }
    }
  }
  return inFlight
}

/** Returns audience IDs already queued in pending stages of a running multi-stage plan. */
export function findPendingMentionStageTargets(
  root: Pick<BotGroupMessage, 'mentionStages'> | null | undefined
): Set<string> {
  const queued = new Set<string>()
  const plan = root?.mentionStages
  if (!plan || plan.status !== 'running') {
    return queued
  }
  for (let index = plan.currentStageIndex + 1; index < plan.stages.length; index += 1) {
    if (plan.stages[index].status === 'pending') {
      for (const key of plan.stages[index].memberKeys) {
        queued.add(key)
      }
    }
  }
  return queued
}
