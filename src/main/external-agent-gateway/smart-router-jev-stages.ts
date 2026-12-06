import type { BotGroupMentionStage } from '../../shared/external-agents/smart-router-types'
import { getValidCoseatAccessToken, noteCoseatHostedQuotaFromHeaders } from './coseat-cloud-auth'
import { maskOutboundText } from './external-group-attachments'
import { validateSmartRouterEndpointUrl } from './smart-router-config'
import type { JevFetchLike } from './smart-router-jev'
import {
  clampProb,
  JevSystemOneResponseSchema,
  type JevRouteInput,
  type JevSystemOnePayload,
  type SmartRouteCandidate
} from './smart-router-jev-decision'

export const STAGE_DEPENDENCY_THRESHOLD = 0.65
const JEV_STAGE_TIMEOUT_MS = 8_000
const MAX_MENTION_STAGES = 3

export type JevMentionStagePlanOutcome =
  | {
      kind: 'staged'
      stages: BotGroupMentionStage[]
      model: string
      latencyMs: number
    }
  | {
      kind: 'parallel'
      model: string
      latencyMs: number
    }
  | {
      kind: 'fallback'
      reason: 'unconfigured' | 'error'
    }

type JevQuestion = JevSystemOnePayload['questions'][string]

export function buildJevMentionStagesRequest(input: JevRouteInput): JevSystemOnePayload {
  const members = input.candidates.map((candidate, index) => ({
    id: `m_${index}`,
    name: candidate.name,
    kind: candidate.platform ? `${candidate.kind}:${candidate.platform}` : candidate.kind,
    role: candidate.role?.trim() || 'General assistant'
  }))

  const questions: Record<string, JevQuestion> = {
    has_dependency: {
      type: 'noul',
      instructions:
        'The owner explicitly @-mentioned all listed members in one message. Does one mentioned member clearly need to finish producing output before another mentioned member can do their task (a sequential dependency), rather than all mentioned members being able to answer independently in parallel?'
    }
  }

  if (members.length === 2) {
    const [first, second] = members
    questions.first_actor = {
      type: 'choice',
      instructions:
        'If there is a sequential dependency between these two explicitly mentioned members (regardless of which @mention appears first in the sentence), who must act FIRST, or can both run in parallel?',
      criteria: {
        [first.id]: `${first.name} (${first.role}) must produce output first before ${second.name} acts.`,
        [second.id]: `${second.name} (${second.role}) must produce output first before ${first.name} acts.`,
        parallel:
          'No ordering dependency; both mentioned members can respond independently in parallel.'
      }
    }
  } else if (members.length >= 3) {
    const stageCount = Math.min(members.length, MAX_MENTION_STAGES)
    const stageCriteria: Record<string, string> = {
      stage_1: 'Runs first with no prerequisite output from other mentioned members.',
      stage_2: 'Runs second because it depends on output produced by stage_1 members.'
    }
    if (stageCount >= 3) {
      stageCriteria.stage_3 =
        'Runs last for final synthesis, review, or decision after earlier stages finish.'
    }
    for (const member of members) {
      questions[`stage_${member.id}`] = {
        type: 'choice',
        instructions: `Which execution stage should ${JSON.stringify(member.name)} (${member.role}) run in for the owner's message?`,
        criteria: stageCriteria
      }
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

function toMentionStage(
  bucket: readonly SmartRouteCandidate[],
  index: number
): BotGroupMentionStage {
  return {
    memberKeys: bucket.map((candidate) => candidate.audienceId),
    memberNames: bucket.map((candidate) => candidate.name),
    status: index === 0 ? 'active' : 'pending'
  }
}

export function evaluateJevMentionStagesResponse(
  responseBody: unknown,
  candidates: readonly SmartRouteCandidate[],
  model: string,
  latencyMs: number
): JevMentionStagePlanOutcome {
  if (candidates.length < 2) {
    return { kind: 'parallel', model, latencyMs }
  }
  const parsed = JevSystemOneResponseSchema.safeParse(responseBody)
  if (!parsed.success || !parsed.data.answers) {
    return { kind: 'fallback', reason: 'error' }
  }
  const resolvedModel = parsed.data.model?.trim() || model
  const answers = parsed.data.answers
  const dependencyScore = clampProb(answers.has_dependency?.noul)
  if (dependencyScore === null) {
    return { kind: 'fallback', reason: 'error' }
  }
  if (dependencyScore < STAGE_DEPENDENCY_THRESHOLD) {
    return { kind: 'parallel', model: resolvedModel, latencyMs }
  }

  if (candidates.length === 2) {
    const chosen = answers.first_actor?.choice ?? answers.first_actor?.selected ?? null
    if (chosen === 'm_0') {
      return {
        kind: 'staged',
        stages: [toMentionStage([candidates[0]], 0), toMentionStage([candidates[1]], 1)],
        model: resolvedModel,
        latencyMs
      }
    }
    if (chosen === 'm_1') {
      return {
        kind: 'staged',
        stages: [toMentionStage([candidates[1]], 0), toMentionStage([candidates[0]], 1)],
        model: resolvedModel,
        latencyMs
      }
    }
    return { kind: 'parallel', model: resolvedModel, latencyMs }
  }

  const stageCount = Math.min(candidates.length, MAX_MENTION_STAGES)
  const buckets: SmartRouteCandidate[][] = Array.from({ length: stageCount }, () => [])
  candidates.forEach((candidate, index) => {
    const answer = answers[`stage_m_${index}`]
    const rawChoice = answer?.choice ?? answer?.selected ?? 'stage_1'
    const bucketIdx =
      rawChoice === 'stage_3' && stageCount >= 3
        ? 2
        : rawChoice === 'stage_2' && stageCount >= 2
          ? 1
          : 0
    buckets[bucketIdx].push(candidate)
  })
  const collapsed = buckets.filter((bucket) => bucket.length > 0)
  if (collapsed.length < 2) {
    return { kind: 'parallel', model: resolvedModel, latencyMs }
  }
  return {
    kind: 'staged',
    stages: collapsed.map((bucket, index) => toMentionStage(bucket, index)),
    model: resolvedModel,
    latencyMs
  }
}

export async function planMentionStagesWithJev(
  input: JevRouteInput,
  fetchImpl: JevFetchLike = fetch
): Promise<JevMentionStagePlanOutcome> {
  if (!input.config.apiKey) {
    return { kind: 'fallback', reason: 'unconfigured' }
  }
  if (input.candidates.length < 2) {
    return { kind: 'parallel', model: input.config.model, latencyMs: 0 }
  }

  const startedAt = Date.now()
  let endpointUrl: string
  try {
    endpointUrl = validateSmartRouterEndpointUrl(input.config.endpointUrl)
  } catch {
    return { kind: 'fallback', reason: 'error' }
  }

  const isCloudHosted = input.config.source === 'coseat_cloud'
  const serializedBody = JSON.stringify(buildJevMentionStagesRequest(input))
  try {
    const postOnce = (token: string) =>
      fetchImpl(endpointUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: serializedBody,
        signal: AbortSignal.timeout(JEV_STAGE_TIMEOUT_MS)
      })
    let response = await postOnce(input.config.apiKey)
    if (isCloudHosted && response.status === 401) {
      const refreshed = await getValidCoseatAccessToken({ forceRefresh: true })
      if (refreshed) {
        response = await postOnce(refreshed.accessToken)
      }
    }
    if (isCloudHosted) {
      noteCoseatHostedQuotaFromHeaders(response.headers)
    }
    const latencyMs = Math.max(0, Date.now() - startedAt)
    if (!response.ok) {
      return { kind: 'fallback', reason: 'error' }
    }
    const json: unknown = await response.json()
    return evaluateJevMentionStagesResponse(json, input.candidates, input.config.model, latencyMs)
  } catch {
    return { kind: 'fallback', reason: 'error' }
  }
}
