import type {
  CoseatSocialDelegation,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import type SyncDatabase from '../sqlite/sync-database'

export function upsertCachedDelegation(db: SyncDatabase, delegation: CoseatSocialDelegation): void {
  const updatedAtMs = Date.parse(delegation.updatedAt) || Date.now()
  db.prepare(
    `INSERT INTO social_delegations_cache(
       id, conversation_id, parent_message_id, root_message_id, payload_json, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload_json = excluded.payload_json,
       updated_at = excluded.updated_at`
  ).run(
    delegation.id,
    delegation.conversationId,
    delegation.parentMessageId,
    delegation.rootMessageId,
    JSON.stringify(delegation),
    updatedAtMs
  )
}

export function getCachedDelegation(
  db: SyncDatabase,
  delegationId: string
): CoseatSocialDelegation | null {
  const row = db
    .prepare('SELECT payload_json FROM social_delegations_cache WHERE id = ?')
    .get(delegationId)
  if (!row) {
    return null
  }
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_delegations_cache stores serialized CoseatSocialDelegation
    return JSON.parse(String(row.payload_json)) as CoseatSocialDelegation
  } catch {
    return null
  }
}

export function listCachedDelegationsByParent(
  db: SyncDatabase,
  parentMessageId: string
): CoseatSocialDelegation[] {
  const rows = db
    .prepare(
      'SELECT payload_json FROM social_delegations_cache WHERE parent_message_id = ? ORDER BY updated_at ASC'
    )
    .all(parentMessageId)
  return rows.flatMap((row) => {
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_delegations_cache stores serialized CoseatSocialDelegation
      return [JSON.parse(String(row.payload_json)) as CoseatSocialDelegation]
    } catch {
      return []
    }
  })
}

export function updateScopedSessionRosterState(
  db: SyncDatabase,
  input: {
    conversationId: string
    assistantId: string
    topicKey: string
    trustScope: string
    rosterDigest: string
    lastRosterStatusJson: string
  }
): void {
  db.prepare(
    `UPDATE collab_assistant_scoped_sessions
     SET roster_digest = ?, last_roster_status_json = ?
     WHERE conversation_id = ? AND assistant_id = ? AND topic_key = ? AND trust_scope = ?`
  ).run(
    input.rosterDigest,
    input.lastRosterStatusJson,
    input.conversationId,
    input.assistantId,
    input.topicKey,
    input.trustScope
  )
}

export function mergeCachedDelegationsIntoMessages(
  db: SyncDatabase,
  messages: CoseatSocialMessage[]
): CoseatSocialMessage[] {
  if (messages.length === 0) {
    return messages
  }
  return messages.map((m) => {
    const cachedOutgoing = listCachedDelegationsByParent(db, m.id)
    const cachedIncoming = m.delegationId ? getCachedDelegation(db, m.delegationId) : null
    if (cachedOutgoing.length === 0 && !cachedIncoming) {
      return m
    }
    const mergedOutgoingMap = new Map<string, CoseatSocialDelegation>()
    for (const d of m.outgoingDelegations ?? []) {
      mergedOutgoingMap.set(d.id, d)
    }
    for (const d of cachedOutgoing) {
      mergedOutgoingMap.set(d.id, d)
    }
    const outgoingDelegations = [...mergedOutgoingMap.values()].sort(
      (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
    )
    return {
      ...m,
      ...(outgoingDelegations.length > 0 ? { outgoingDelegations } : {}),
      ...(cachedIncoming ? { incomingDelegation: cachedIncoming } : {})
    }
  })
}
