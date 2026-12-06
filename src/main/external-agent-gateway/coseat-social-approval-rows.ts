import type {
  CoseatPendingAssistantApproval,
  CoseatSocialAccessPolicy,
  CoseatSocialDelegationChainNode,
  CoseatSocialDelegationPolicy
} from '../../shared/external-agents/coseat-social-types'

export function toAccessPolicy(raw: unknown): CoseatSocialAccessPolicy {
  if (raw === 'confirm_each_ask' || raw === 'allow_direct_ask') {
    return raw
  }
  return 'owner_only'
}

export function toDelegationPolicy(raw: unknown): CoseatSocialDelegationPolicy {
  if (raw === 'off' || raw === 'allow_with_guardrail') {
    return raw
  }
  return 'same_owner'
}

function toApprovalStatus(raw: unknown): CoseatPendingAssistantApproval['status'] {
  if (raw === 'approved' || raw === 'rejected' || raw === 'expired') {
    return raw
  }
  return 'pending'
}

function parseDelegationChain(raw: unknown): CoseatSocialDelegationChainNode[] | undefined {
  if (typeof raw !== 'string' || !raw.trim()) {
    return undefined
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return undefined
    }
    return parsed.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') {
        return []
      }
      const assistantId = Reflect.get(entry, 'assistantId')
      const ownerUserId = Reflect.get(entry, 'ownerUserId')
      const displayName = Reflect.get(entry, 'displayName')
      if (
        typeof assistantId !== 'string' ||
        typeof ownerUserId !== 'string' ||
        typeof displayName !== 'string'
      ) {
        return []
      }
      return [{ assistantId, ownerUserId, displayName }]
    })
  } catch {
    return undefined
  }
}

export function mapApprovalRow(row: Record<string, unknown>): CoseatPendingAssistantApproval {
  const chain = parseDelegationChain(row.delegation_chain_json)
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    topicId: row.topic_id ? String(row.topic_id) : null,
    messageId: String(row.message_id),
    assistantId: String(row.assistant_id),
    assistantName: String(row.assistant_name),
    requesterUserId: String(row.requester_user_id),
    requesterName: String(row.requester_name),
    promptText: String(row.prompt_text),
    delegationId: row.delegation_id ? String(row.delegation_id) : null,
    originUserId: row.origin_user_id ? String(row.origin_user_id) : null,
    originUserName: row.origin_user_name ? String(row.origin_user_name) : null,
    originPromptPreview: row.origin_prompt_preview ? String(row.origin_prompt_preview) : null,
    ...(chain ? { delegationChain: chain } : {}),
    status: toApprovalStatus(row.status),
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at)
  }
}
