import * as z from 'zod'
import type {
  BotGroupSmartRoute,
  BotGroupSmartRouteMember
} from '../../shared/external-agents/smart-router-types'
import { maskOutboundText } from './external-group-attachments'
import type { ExternalRecentContextEntry } from './external-group-read-receipts'
import type { LoadedSmartRouterConfig } from './smart-router-config'

const FALLBACK_MIN_SCORE = 0.35

export type SmartRouteCandidate = {
  /** Canonical audience ID expected by botGroupDelivery (`botId`, `remote:...`, `external:...`). */
  audienceId: string
  /** Canonical member key for display/watermarks (`local:...`, `remote:...`, `external:...`). */
  memberKey: string
  name: string
  kind: 'local' | 'external' | 'remote'
  platform?: string
  role: string | null
}

export type JevRouteInput = {
  groupName: string
  latestMessageText: string
  replyTo?: { authorName: string; excerpt: string }
  recentContext: readonly ExternalRecentContextEntry[]
  candidates: readonly SmartRouteCandidate[]
  config: LoadedSmartRouterConfig
}

export type JevRouteOutcome = {
  audienceIds: string[]
  smartRoute: BotGroupSmartRoute
}

type JevSystemOneQuestion =
  | { type: 'noul'; instructions: string }
  | { type: 'choice'; instructions: string; criteria: Record<string, string> }

export type JevSystemOnePayload = {
  model: string
  state: {
    groupName: string
    recentMessages: { author: string; isOwner: boolean; text: string }[]
    latestMessage: {
      author: 'Owner'
      text: string
      replyTo?: { authorName: string; excerpt: string }
    }
    members: { id: string; name: string; kind: string; role: string }[]
  }
  questions: Record<string, JevSystemOneQuestion>
}

const JevAnswerSchema = z.object({
  type: z.string().optional(),
  noul: z.number().optional(),
  choice: z.string().optional(),
  selected: z.string().optional(),
  probabilities: z.record(z.string(), z.number()).optional()
})

export const JevSystemOneResponseSchema = z.object({
  model: z.string().optional(),
  answers: z.record(z.string(), JevAnswerSchema).optional()
})

export function clampProb(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null
  }
  return Math.min(1, Math.max(0, Math.round(value * 1000) / 1000))
}

export function buildJevSmartRouteRequest(input: JevRouteInput): JevSystemOnePayload {
  const members = input.candidates.map((candidate, index) => ({
    id: `m_${index}`,
    name: candidate.name,
    kind: candidate.platform ? `${candidate.kind}:${candidate.platform}` : candidate.kind,
    role: candidate.role?.trim() || 'General assistant'
  }))

  const questions: Record<string, JevSystemOneQuestion> = {
    needs_reply: {
      type: 'noul',
      instructions:
        "Does the owner's latest message expect or benefit from a reply by at least one assistant in this group, rather than being a brief closing acknowledgement (such as 'ok', 'thanks', 'got it') or note-to-self?"
    }
  }

  for (const member of members) {
    questions[member.id] = {
      type: 'noul',
      instructions: `Should assistant ${JSON.stringify(member.name)} (role: ${member.role}) respond to the owner's latest message based on its responsibilities and the group conversation?`
    }
  }

  if (members.length >= 2) {
    const criteria: Record<string, string> = {}
    for (const member of members) {
      criteria[member.id] = `${member.name}: ${member.role}`
    }
    criteria.none = 'No assistant needs to reply to this message.'
    questions.primary_responder = {
      type: 'choice',
      instructions:
        "If at least one assistant should reply to the owner's latest message, which single assistant is the best primary responder?",
      criteria
    }
  }

  return {
    model: input.config.model,
    state: {
      groupName: input.groupName,
      recentMessages: input.recentContext.map((entry) => ({
        author: entry.author.name,
        isOwner: entry.author.isOwner,
        text: maskOutboundText(entry.text)
      })),
      latestMessage: {
        author: 'Owner',
        text: maskOutboundText(input.latestMessageText),
        ...(input.replyTo
          ? {
              replyTo: {
                authorName: input.replyTo.authorName,
                excerpt: maskOutboundText(input.replyTo.excerpt)
              }
            }
          : {})
      },
      members
    },
    questions
  }
}

export function evaluateJevSmartRouteResponse(
  responseBody: unknown,
  candidates: readonly SmartRouteCandidate[],
  config: Pick<LoadedSmartRouterConfig, 'threshold' | 'maxResponders' | 'model'>,
  latencyMs: number
): JevRouteOutcome {
  const parsed = JevSystemOneResponseSchema.safeParse(responseBody)
  if (!parsed.success) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'error',
        model: config.model,
        latencyMs,
        error: 'Invalid JSON response from Jev API'
      }
    }
  }

  const resolvedModel = parsed.data.model?.trim() || config.model
  const answers = parsed.data.answers
  if (!answers) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'error',
        model: resolvedModel,
        latencyMs,
        error: 'Missing answers object in Jev response'
      }
    }
  }

  const needsReplyScore = clampProb(answers.needs_reply?.noul)
  if (needsReplyScore === null) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'error',
        model: resolvedModel,
        latencyMs,
        error: 'Missing needs_reply probability in Jev response'
      }
    }
  }

  if (needsReplyScore < config.threshold) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'no_reply',
        model: resolvedModel,
        needsReplyScore,
        selected: [],
        latencyMs
      }
    }
  }

  const scored = candidates.map((candidate, index) => {
    const key = `m_${index}`
    return { key, candidate, score: clampProb(answers[key]?.noul) ?? 0 }
  })

  let chosen = scored
    .filter((entry) => entry.score >= config.threshold)
    .sort((left, right) => right.score - left.score)
    .slice(0, config.maxResponders)

  if (chosen.length === 0) {
    const primaryAnswer = answers.primary_responder
    const chosenKey = primaryAnswer?.choice ?? primaryAnswer?.selected ?? null
    const primaryMatch =
      chosenKey && chosenKey !== 'none' ? scored.find((entry) => entry.key === chosenKey) : null
    if (primaryMatch) {
      const choiceProb = clampProb(primaryAnswer?.probabilities?.[primaryMatch.key])
      chosen = [{ ...primaryMatch, score: Math.max(primaryMatch.score, choiceProb ?? 0) }]
    } else {
      const highest = [...scored].sort((left, right) => right.score - left.score)[0]
      if (highest && highest.score >= FALLBACK_MIN_SCORE) {
        chosen = [highest]
      }
    }
  }

  if (chosen.length === 0) {
    return {
      audienceIds: [],
      smartRoute: {
        status: 'no_reply',
        model: resolvedModel,
        needsReplyScore,
        selected: [],
        latencyMs
      }
    }
  }

  const selected: BotGroupSmartRouteMember[] = chosen.map((entry) => ({
    memberKey: entry.candidate.memberKey,
    name: entry.candidate.name,
    score: entry.score
  }))
  return {
    audienceIds: chosen.map((entry) => entry.candidate.audienceId),
    smartRoute: {
      status: 'routed',
      model: resolvedModel,
      needsReplyScore,
      selected,
      latencyMs
    }
  }
}
