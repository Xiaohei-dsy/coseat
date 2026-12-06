import type {
  CoseatCollabLocalProjectLink,
  CoseatCollabTrustScope,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialMessage,
  CoseatSocialTopic
} from '../../shared/external-agents/coseat-social-types'
import type SyncDatabase from '../sqlite/sync-database'
import {
  getCachedDelegation,
  listCachedDelegationsByParent,
  mergeCachedDelegationsIntoMessages,
  updateScopedSessionRosterState,
  upsertCachedDelegation
} from './coseat-social-delegation-cache'
import { deleteTopicReadCursor } from './coseat-social-topic-unread'

export const MAIN_TOPIC_KEY = '__main__'

export function toTopicSessionKey(topicId: string | null | undefined): string {
  return topicId && topicId.trim() ? topicId.trim() : MAIN_TOPIC_KEY
}

export class CoseatSocialCollabStore {
  constructor(readonly db: SyncDatabase) {}

  getLocalProjectLink(conversationId: string): CoseatCollabLocalProjectLink | null {
    const row = this.db
      .prepare('SELECT * FROM collab_local_project_links WHERE conversation_id = ?')
      .get(conversationId)
    return row
      ? {
          conversationId: String(row.conversation_id),
          folderPath: String(row.folder_path),
          allowOwnerAssistants: Boolean(Number(row.allow_owner_assistants ?? 0)),
          updatedAt: Number(row.updated_at)
        }
      : null
  }

  listLocalProjectLinks(): CoseatCollabLocalProjectLink[] {
    return this.db
      .prepare('SELECT * FROM collab_local_project_links ORDER BY updated_at DESC')
      .all()
      .map((row) => ({
        conversationId: String(row.conversation_id),
        folderPath: String(row.folder_path),
        allowOwnerAssistants: Boolean(Number(row.allow_owner_assistants ?? 0)),
        updatedAt: Number(row.updated_at)
      }))
  }

  setLocalProjectLink(input: {
    conversationId: string
    folderPath: string | null
    allowOwnerAssistants?: boolean
  }): CoseatCollabLocalProjectLink | null {
    const trimmed = input.folderPath?.trim() ?? ''
    if (!trimmed) {
      this.db
        .prepare('DELETE FROM collab_local_project_links WHERE conversation_id = ?')
        .run(input.conversationId)
      return null
    }
    const existing = this.getLocalProjectLink(input.conversationId)
    const allow =
      input.allowOwnerAssistants !== undefined
        ? input.allowOwnerAssistants
        : (existing?.allowOwnerAssistants ?? false)
    const now = Date.now()
    this.db
      .prepare(
        `INSERT INTO collab_local_project_links(conversation_id, folder_path, allow_owner_assistants, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(conversation_id) DO UPDATE SET
           folder_path = excluded.folder_path,
           allow_owner_assistants = excluded.allow_owner_assistants,
           updated_at = excluded.updated_at`
      )
      .run(input.conversationId, trimmed, allow ? 1 : 0, now)
    return this.getLocalProjectLink(input.conversationId)
  }

  getCollabAssistantTopicSession(
    conversationId: string,
    assistantId: string,
    topicId?: string | null,
    trustScope: CoseatCollabTrustScope = 'sandbox'
  ): {
    sessionId: string
    folderWorkspaceId: string | null
    rosterDigest: string | null
    lastRosterStatusJson: string | null
  } | null {
    const topicKey = toTopicSessionKey(topicId)
    const row = this.db
      .prepare(
        `SELECT session_id, folder_workspace_id, roster_digest, last_roster_status_json
         FROM collab_assistant_scoped_sessions
         WHERE conversation_id = ? AND assistant_id = ? AND topic_key = ? AND trust_scope = ?`
      )
      .get(conversationId, assistantId, topicKey, trustScope)
    if (row) {
      return {
        sessionId: String(row.session_id),
        folderWorkspaceId: row.folder_workspace_id ? String(row.folder_workspace_id) : null,
        rosterDigest: row.roster_digest ? String(row.roster_digest) : null,
        lastRosterStatusJson: row.last_roster_status_json
          ? String(row.last_roster_status_json)
          : null
      }
    }
    if (topicKey === MAIN_TOPIC_KEY && trustScope === 'sandbox') {
      const legacy = this.db
        .prepare(
          'SELECT session_id, folder_workspace_id FROM collab_assistant_sessions WHERE conversation_id = ? AND assistant_id = ?'
        )
        .get(conversationId, assistantId)
      if (legacy) {
        return {
          sessionId: String(legacy.session_id),
          folderWorkspaceId: legacy.folder_workspace_id ? String(legacy.folder_workspace_id) : null,
          rosterDigest: null,
          lastRosterStatusJson: null
        }
      }
    }
    return null
  }

  saveCollabAssistantTopicSession(input: {
    conversationId: string
    assistantId: string
    topicId?: string | null
    trustScope?: CoseatCollabTrustScope
    sessionId: string
    folderWorkspaceId: string | null
    rosterDigest?: string | null
    lastRosterStatusJson?: string | null
  }): void {
    const topicKey = toTopicSessionKey(input.topicId)
    const trustScope = input.trustScope ?? 'sandbox'
    const existing = this.getCollabAssistantTopicSession(
      input.conversationId,
      input.assistantId,
      input.topicId,
      trustScope
    )
    this.db
      .prepare(
        `INSERT INTO collab_assistant_scoped_sessions(
           conversation_id, assistant_id, topic_key, trust_scope, session_id,
           folder_workspace_id, roster_digest, last_roster_status_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(conversation_id, assistant_id, topic_key, trust_scope) DO UPDATE SET
           session_id = excluded.session_id,
           folder_workspace_id = excluded.folder_workspace_id,
           roster_digest = excluded.roster_digest,
           last_roster_status_json = excluded.last_roster_status_json`
      )
      .run(
        input.conversationId,
        input.assistantId,
        topicKey,
        trustScope,
        input.sessionId,
        input.folderWorkspaceId,
        input.rosterDigest !== undefined ? input.rosterDigest : (existing?.rosterDigest ?? null),
        input.lastRosterStatusJson !== undefined
          ? input.lastRosterStatusJson
          : (existing?.lastRosterStatusJson ?? null),
        Date.now()
      )
  }

  updateCollabAssistantSessionRosterState(input: {
    conversationId: string
    assistantId: string
    topicId?: string | null
    trustScope: CoseatCollabTrustScope
    rosterDigest: string
    lastRosterStatusJson: string
  }): void {
    updateScopedSessionRosterState(this.db, {
      ...input,
      topicKey: toTopicSessionKey(input.topicId)
    })
  }

  upsertDelegation = (delegation: CoseatSocialDelegation) =>
    upsertCachedDelegation(this.db, delegation)

  getDelegation = (delegationId: string) => getCachedDelegation(this.db, delegationId)

  listDelegationsByParentMessageId = (parentMessageId: string) =>
    listCachedDelegationsByParent(this.db, parentMessageId)

  findCachedMessageById(conversationId: string, messageId: string): CoseatSocialMessage | null {
    const row = this.db
      .prepare(
        'SELECT payload_json FROM social_messages_cache WHERE id = ? AND conversation_id = ?'
      )
      .get(messageId, conversationId)
    if (!row) {
      return null
    }
    return mergeCachedDelegationsIntoMessages(this.db, this.parseMessageRows([row]))[0] ?? null
  }

  upsertConversationTopic(conversationId: string, topic: CoseatSocialTopic): void {
    const row = this.db
      .prepare('SELECT payload_json FROM social_conversations_cache WHERE id = ?')
      .get(conversationId)
    if (!row) {
      return
    }
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_conversations_cache stores serialized CoseatSocialConversation
      const conv = JSON.parse(String(row.payload_json)) as CoseatSocialConversation
      const existing = conv.topics ?? []
      conv.topics = existing.some((t) => t.id === topic.id)
        ? existing.map((t) => (t.id === topic.id ? topic : t))
        : [topic, ...existing]
      this.db
        .prepare(
          'UPDATE social_conversations_cache SET payload_json = ?, updated_at = ? WHERE id = ?'
        )
        .run(JSON.stringify(conv), Date.now(), conversationId)
    } catch {
      // Ignore malformed cache row
    }
  }

  removeConversationTopic(conversationId: string, topicId: string): void {
    const row = this.db
      .prepare('SELECT payload_json FROM social_conversations_cache WHERE id = ?')
      .get(conversationId)
    if (!row) {
      return
    }
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_conversations_cache stores serialized CoseatSocialConversation
      const conv = JSON.parse(String(row.payload_json)) as CoseatSocialConversation
      conv.topics = (conv.topics ?? []).filter((t) => t.id !== topicId)
      this.db
        .prepare(
          'UPDATE social_conversations_cache SET payload_json = ?, updated_at = ? WHERE id = ?'
        )
        .run(JSON.stringify(conv), Date.now(), conversationId)
      deleteTopicReadCursor(this.db, conversationId, topicId)
    } catch {
      // Ignore malformed cache row
    }
  }

  updateMessageReactions(
    conversationId: string,
    messageId: string,
    reactions: { emoji: string; userIds: string[] }[]
  ): void {
    const row = this.db
      .prepare(
        'SELECT payload_json FROM social_messages_cache WHERE id = ? AND conversation_id = ?'
      )
      .get(messageId, conversationId)
    if (!row) {
      return
    }
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_messages_cache stores serialized CoseatSocialMessage
      const parsed = JSON.parse(String(row.payload_json)) as CoseatSocialMessage
      parsed.reactions = reactions
      this.db
        .prepare('UPDATE social_messages_cache SET payload_json = ? WHERE id = ?')
        .run(JSON.stringify(parsed), messageId)
    } catch {
      // Ignore malformed cache row
    }
  }

  protected parseMessageRows(rows: Record<string, unknown>[]): CoseatSocialMessage[] {
    return rows.flatMap((row) => {
      try {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_messages_cache payload_json is serialized exclusively from CoseatSocialMessage
        return [JSON.parse(String(row.payload_json)) as CoseatSocialMessage]
      } catch {
        return []
      }
    })
  }

  listMessages(
    conversationId: string,
    afterSeq = 0,
    limit = 200,
    topicFilter?: { topicId: string | null }
  ): CoseatSocialMessage[] {
    const rows = this.db
      .prepare(
        'SELECT payload_json FROM social_messages_cache WHERE conversation_id = ? AND seq > ? ORDER BY seq ASC'
      )
      .all(conversationId, afterSeq)
    const filtered = this.parseMessageRows(rows).filter(
      (m) => topicFilter === undefined || (m.topicId ?? null) === (topicFilter.topicId ?? null)
    )
    return mergeCachedDelegationsIntoMessages(this.db, filtered.slice(0, limit))
  }

  listRecentMessages(
    conversationId: string,
    limit = 40,
    topicFilter?: { topicId: string | null }
  ): CoseatSocialMessage[] {
    const rows = this.db
      .prepare(
        'SELECT payload_json FROM social_messages_cache WHERE conversation_id = ? ORDER BY seq DESC LIMIT ?'
      )
      .all(conversationId, topicFilter !== undefined ? Math.max(limit * 4, 200) : limit)
    const filtered = this.parseMessageRows(rows).filter(
      (m) => topicFilter === undefined || (m.topicId ?? null) === (topicFilter.topicId ?? null)
    )
    return mergeCachedDelegationsIntoMessages(this.db, filtered.slice(0, limit).toReversed())
  }
}
