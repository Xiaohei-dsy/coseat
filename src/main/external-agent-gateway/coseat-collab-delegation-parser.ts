import * as z from 'zod'
import type { CoseatSocialOutgoingDelegationIntent } from '../../shared/external-agents/coseat-social-types'

const DELEGATE_FENCE_RE = /```coseat-delegate[ \t]*\r?\n([\s\S]*?)```/gi

const SingleDelegationDirectiveSchema = z.object({
  targetAssistantId: z.string().trim().min(1).max(64),
  task: z.string().trim().min(1).max(8_000),
  mode: z.enum(['handoff', 'consult']).optional().default('handoff')
})

const DelegationDirectivePayloadSchema = z.union([
  SingleDelegationDirectiveSchema.transform((item) => [item]),
  z.array(SingleDelegationDirectiveSchema).min(1).max(4)
])

export type ParsedCollabDelegationReply = {
  cleanedContentMd: string
  delegations: CoseatSocialOutgoingDelegationIntent[]
}

/**
 * Parses explicit ```coseat-delegate ... ``` fenced directives from a local assistant reply.
 * Plain @mentions in prose are never treated as delegations.
 * Malformed JSON blocks fail safely without triggering any delegation.
 */
export function parseCollabDelegationDirectives(
  rawText: string,
  options: { canDelegate: boolean; maxFanOut?: number }
): ParsedCollabDelegationReply {
  const maxFanOut = options.maxFanOut ?? 2
  const delegations: CoseatSocialOutgoingDelegationIntent[] = []
  const seenTargets = new Set<string>()
  const removableRanges: { start: number; end: number }[] = []

  for (const match of rawText.matchAll(DELEGATE_FENCE_RE)) {
    const start = match.index ?? -1
    if (start < 0) {
      continue
    }
    const end = start + match[0].length
    const jsonBody = (match[1] ?? '').trim()
    if (!options.canDelegate) {
      removableRanges.push({ start, end })
      continue
    }
    try {
      const parsedJson: unknown = JSON.parse(jsonBody)
      const validated = DelegationDirectivePayloadSchema.safeParse(parsedJson)
      if (!validated.success) {
        continue
      }
      removableRanges.push({ start, end })
      for (const item of validated.data) {
        if (delegations.length >= maxFanOut) {
          break
        }
        const key = item.targetAssistantId.toLowerCase()
        if (seenTargets.has(key)) {
          continue
        }
        seenTargets.add(key)
        delegations.push({
          targetAssistantId: item.targetAssistantId,
          task: item.task,
          mode: item.mode
        })
      }
    } catch {
      // Malformed JSON: degrade safely by leaving original text untouched
    }
  }

  let cleaned = rawText
  for (let i = removableRanges.length - 1; i >= 0; i -= 1) {
    const { start, end } = removableRanges[i]
    cleaned = `${cleaned.slice(0, start)}${cleaned.slice(end)}`
  }
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim()
  if (!cleaned && delegations.length > 0) {
    cleaned = '已将相关子任务分派给对应助手处理。'
  }

  return {
    cleanedContentMd: cleaned,
    delegations
  }
}
