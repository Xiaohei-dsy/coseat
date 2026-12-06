import type {
  CoseatFriendRequest,
  CoseatSocialConversation,
  CoseatSocialMessage,
  CoseatSocialPeer
} from '../../shared/external-agents/coseat-social-types'
import SyncDatabase from '../sqlite/sync-database'
import {
  CoseatSocialPolicyAndUpgradeStore,
  initCoseatSocialSchema
} from './coseat-social-store-schema'
import {
  enrichConversationsWithTopicSummary,
  getCachedMessageTopicId,
  markConversationTopicRead
} from './coseat-social-topic-unread'

export class CoseatSocialStore extends CoseatSocialPolicyAndUpgradeStore {
  constructor(dbPath: string) {
    const db = new SyncDatabase(dbPath)
    db.pragma('journal_mode = WAL')
    initCoseatSocialSchema(db)
    super(db)
  }

  close(): void {
    this.db.close()
  }

  private getJson<T>(key: string, fallback: T): T {
    const row = this.db.prepare('SELECT value_json FROM social_kv WHERE key = ?').get(key)
    if (!row || typeof row.value_json !== 'string') {
      return fallback
    }
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_kv entries are only written via setJson with the matching T
      return JSON.parse(row.value_json) as T
    } catch {
      return fallback
    }
  }

  private setJson(key: string, value: unknown): void {
    this.db
      .prepare(
        `INSERT INTO social_kv(key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value), Date.now())
  }

  clearAccountCache(): void {
    this.db.exec(
      'DELETE FROM social_kv; DELETE FROM social_conversations_cache; DELETE FROM social_messages_cache; DELETE FROM collab_pending_approvals; DELETE FROM social_topic_read_cursors; DELETE FROM social_delegations_cache;'
    )
  }

  getMe = (): CoseatSocialPeer | null => this.getJson<CoseatSocialPeer | null>('me', null)
  setMe = (me: CoseatSocialPeer | null): void => this.setJson('me', me)
  getFriends = (): CoseatSocialPeer[] => this.getJson<CoseatSocialPeer[]>('friends', [])
  setFriends = (friends: CoseatSocialPeer[]): void => this.setJson('friends', friends)
  getFriendRequests = (): CoseatFriendRequest[] =>
    this.getJson<CoseatFriendRequest[]>('friendRequests', [])
  setFriendRequests = (requests: CoseatFriendRequest[]): void =>
    this.setJson('friendRequests', requests)
  getBlockedUsers = (): CoseatSocialPeer[] => this.getJson<CoseatSocialPeer[]>('blockedUsers', [])
  setBlockedUsers = (users: CoseatSocialPeer[]): void => this.setJson('blockedUsers', users)

  updatePeerPresence(userId: string, online: boolean): void {
    const friends = this.getFriends()
    let friendsChanged = false
    for (const f of friends) {
      if (f.id === userId && f.online !== online) {
        f.online = online
        friendsChanged = true
      }
    }
    if (friendsChanged) {
      this.setFriends(friends)
    }

    for (const conv of this.listConversations()) {
      let changed = false
      if (conv.peer && conv.peer.id === userId && conv.peer.online !== online) {
        conv.peer.online = online
        changed = true
      }
      for (const m of conv.members) {
        if (m.user && m.user.id === userId && m.user.online !== online) {
          m.user.online = online
          changed = true
        }
      }
      if (changed) {
        this.upsertConversation(conv)
      }
    }
  }

  upsertConversation(conv: CoseatSocialConversation): void {
    const existing = this.db
      .prepare('SELECT cached_max_seq FROM social_conversations_cache WHERE id = ?')
      .get(conv.id)
    const cachedMaxSeq = existing ? Number(existing.cached_max_seq ?? 0) : 0
    this.db
      .prepare(
        `INSERT INTO social_conversations_cache(id, kind, payload_json, cached_max_seq, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           kind = excluded.kind,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(conv.id, conv.kind, JSON.stringify(conv), cachedMaxSeq, Date.now())
  }

  replaceConversations(conversations: CoseatSocialConversation[]): void {
    const keepIds = new Set(conversations.map((c) => c.id))
    const existingRows = this.db.prepare('SELECT id FROM social_conversations_cache').all()
    for (const row of existingRows) {
      const id = String(row.id)
      if (!keepIds.has(id)) {
        this.db.prepare('DELETE FROM social_conversations_cache WHERE id = ?').run(id)
      }
    }
    for (const conv of conversations) {
      this.upsertConversation(conv)
    }
  }

  listConversations(): CoseatSocialConversation[] {
    const upgradesByCloud = new Map(
      this.listLocalGroupUpgrades().map((link) => [link.cloudConversationId, link])
    )
    const rows = this.db
      .prepare('SELECT payload_json FROM social_conversations_cache ORDER BY updated_at DESC')
      .all()
    const list: CoseatSocialConversation[] = []
    for (const row of rows) {
      try {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_conversations_cache payload_json is serialized exclusively from CoseatSocialConversation
        const parsed = JSON.parse(String(row.payload_json)) as CoseatSocialConversation
        const upgrade = upgradesByCloud.get(parsed.id)
        list.push({
          ...parsed,
          upgradedFromLocalGroupId: upgrade?.localGroupId ?? null,
          upgradedLastLocalSeq: upgrade?.lastLocalSequence ?? null
        })
      } catch {
        // Ignore malformed cache rows
      }
    }
    return list.sort((a, b) => {
      const ta = Date.parse(a.lastMessageAt ?? a.updatedAt) || 0
      const tb = Date.parse(b.lastMessageAt ?? b.updatedAt) || 0
      return tb - ta
    })
  }

  getConversation(conversationId: string): CoseatSocialConversation | null {
    const row = this.db
      .prepare('SELECT payload_json FROM social_conversations_cache WHERE id = ?')
      .get(conversationId)
    if (!row) {
      return null
    }
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_conversations_cache payload_json is serialized exclusively from CoseatSocialConversation
      const parsed = JSON.parse(String(row.payload_json)) as CoseatSocialConversation
      const upgrade = this.findUpgradeByCloudId(parsed.id)
      return {
        ...parsed,
        upgradedFromLocalGroupId: upgrade?.localGroupId ?? null,
        upgradedLastLocalSeq: upgrade?.lastLocalSequence ?? null
      }
    } catch {
      return null
    }
  }

  getCachedMaxSeq(conversationId: string): number {
    const row = this.db
      .prepare('SELECT cached_max_seq FROM social_conversations_cache WHERE id = ?')
      .get(conversationId)
    return row ? Number(row.cached_max_seq ?? 0) : 0
  }

  updateTopicReadCursor(
    conversationId: string,
    topicId: string | null | undefined,
    seq: number
  ): number {
    const conv = this.getConversation(conversationId)
    if (!conv) {
      return 0
    }
    return markConversationTopicRead(this.db, conv, {
      topicId,
      seq,
      meId: this.getMe()?.id ?? null,
      cachedMaxSeq: this.getCachedMaxSeq(conversationId),
      pendingApprovals: this.listPendingApprovals(),
      updateConversationReadSeq: (id, lastReadSeq) =>
        this.updateConversationReadSeq(id, lastReadSeq)
    })
  }

  getMessageTopicId = (conversationId: string, messageId: string | null | undefined) =>
    getCachedMessageTopicId(this.db, conversationId, messageId)

  listConversationsWithSummary = (): CoseatSocialConversation[] =>
    enrichConversationsWithTopicSummary(this.db, this.listConversations(), {
      meId: this.getMe()?.id ?? null,
      getCachedMaxSeq: (id) => this.getCachedMaxSeq(id),
      pendingApprovals: this.listPendingApprovals()
    })

  updateConversationReadSeq(conversationId: string, lastReadSeq: number): void {
    const conv = this.getConversation(conversationId)
    if (!conv || lastReadSeq <= conv.lastReadSeq) {
      return
    }
    conv.lastReadSeq = lastReadSeq
    this.upsertConversation(conv)
  }

  updateConversationStatus(
    conversationId: string,
    status: CoseatSocialConversation['status'],
    reason: string
  ): void {
    const conv = this.getConversation(conversationId)
    if (!conv) {
      return
    }
    conv.status = status
    conv.moderationReason = reason
    this.upsertConversation(conv)
  }

  upsertMessages(messages: readonly CoseatSocialMessage[]): void {
    if (messages.length === 0) {
      return
    }
    const maxSeqByConv = new Map<string, number>()
    const latestAtByConv = new Map<string, string>()
    const insertStmt = this.db.prepare(
      `INSERT INTO social_messages_cache(id, conversation_id, seq, client_message_id, payload_json, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(conversation_id, seq) DO UPDATE SET
         id = excluded.id,
         client_message_id = excluded.client_message_id,
         payload_json = excluded.payload_json`
    )
    for (const msg of messages) {
      insertStmt.run(
        msg.id,
        msg.conversationId,
        msg.seq,
        msg.clientMessageId,
        JSON.stringify(msg),
        Date.parse(msg.createdAt) || Date.now()
      )
      for (const del of msg.outgoingDelegations ?? []) {
        this.upsertDelegation(del)
      }
      if (msg.incomingDelegation) {
        this.upsertDelegation(msg.incomingDelegation)
      }
      if (msg.seq > (maxSeqByConv.get(msg.conversationId) ?? 0)) {
        maxSeqByConv.set(msg.conversationId, msg.seq)
        latestAtByConv.set(msg.conversationId, msg.createdAt)
      }
    }
    for (const [convId, seq] of maxSeqByConv) {
      this.db
        .prepare(
          'UPDATE social_conversations_cache SET cached_max_seq = MAX(cached_max_seq, ?), updated_at = ? WHERE id = ?'
        )
        .run(seq, Date.now(), convId)
      const conv = this.getConversation(convId)
      if (conv) {
        let dirty = false
        if (seq > conv.nextSeq) {
          conv.nextSeq = seq
          dirty = true
        }
        const latestAt = latestAtByConv.get(convId)
        if (latestAt && (!conv.lastMessageAt || latestAt > conv.lastMessageAt)) {
          conv.lastMessageAt = latestAt
          dirty = true
        }
        if (dirty) {
          this.upsertConversation(conv)
        }
      }
    }
  }
}
