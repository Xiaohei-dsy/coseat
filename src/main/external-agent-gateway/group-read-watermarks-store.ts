import type { BotGroupMessage } from '../../shared/bots/bot-group'
import type { BotGroupReactionSummary } from '../../shared/bots/bot-group-transcript'
import { externalMemberKey } from '../../shared/external-agents/external-agent-types'
import type Database from '../sqlite/sync-database'

export function getGroupRosterDigest(db: Database, sessionId: string): string | null {
  const row = db
    .prepare('SELECT digest FROM bot_group_roster_digests WHERE session_id = ?')
    .get(sessionId)
  return row ? String(row.digest) : null
}

export function setGroupRosterDigest(
  db: Database,
  sessionId: string,
  groupId: string,
  digest: string
): void {
  db.prepare(
    `INSERT INTO bot_group_roster_digests(session_id, group_id, digest) VALUES (?, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET group_id = excluded.group_id, digest = excluded.digest`
  ).run(sessionId, groupId, digest)
}

export function seedGroupReadWatermarkIfAbsent(
  db: Database,
  groupId: string,
  threadId: string | undefined,
  memberKey: string,
  sequence = 0
): boolean {
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO bot_group_read_watermarks(group_id, thread_id, member_key, last_read_sequence, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(groupId, threadId ?? '', memberKey, Math.max(0, Math.floor(sequence)), Date.now())
  return Number(result.changes) > 0
}

export function advanceGroupReadWatermark(
  db: Database,
  groupId: string,
  threadId: string | undefined,
  memberKey: string,
  sequence: number
): boolean {
  if (!Number.isFinite(sequence) || sequence <= 0) {
    return false
  }
  const result = db
    .prepare(
      `INSERT INTO bot_group_read_watermarks(group_id, thread_id, member_key, last_read_sequence, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(group_id, thread_id, member_key) DO UPDATE SET
         last_read_sequence = excluded.last_read_sequence,
         updated_at = excluded.updated_at
       WHERE excluded.last_read_sequence > bot_group_read_watermarks.last_read_sequence`
    )
    .run(groupId, threadId ?? '', memberKey, Math.floor(sequence), Date.now())
  return Number(result.changes) > 0
}

export function listGroupReadWatermarks(
  db: Database,
  groupId: string,
  threadId: string | undefined
): Record<string, number> {
  const rows = db
    .prepare(
      'SELECT member_key, last_read_sequence FROM bot_group_read_watermarks WHERE group_id = ? AND thread_id = ?'
    )
    .all(groupId, threadId ?? '')
  const map: Record<string, number> = {}
  for (const row of rows) {
    map[String(row.member_key)] = Number(row.last_read_sequence)
  }
  return map
}

export function toggleGroupReaction(
  db: Database,
  groupId: string,
  threadId: string | undefined,
  targetId: string,
  emoji: string,
  actorKey: string
): boolean {
  const tid = threadId ?? ''
  const existing = db
    .prepare(
      'SELECT 1 FROM bot_group_reactions WHERE group_id = ? AND thread_id = ? AND target_id = ? AND emoji = ? AND actor_key = ?'
    )
    .get(groupId, tid, targetId, emoji, actorKey)
  if (existing) {
    db.prepare(
      'DELETE FROM bot_group_reactions WHERE group_id = ? AND thread_id = ? AND target_id = ? AND emoji = ? AND actor_key = ?'
    ).run(groupId, tid, targetId, emoji, actorKey)
    return false
  }
  db.prepare(
    'INSERT INTO bot_group_reactions(group_id, thread_id, target_id, emoji, actor_key, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(groupId, tid, targetId, emoji, actorKey, Date.now())
  return true
}

export function listGroupReactions(
  db: Database,
  groupId: string,
  threadId: string | undefined,
  viewerKey = 'owner'
): Record<string, BotGroupReactionSummary[]> {
  const rows = db
    .prepare(
      'SELECT target_id, emoji, actor_key FROM bot_group_reactions WHERE group_id = ? AND thread_id = ? ORDER BY created_at ASC'
    )
    .all(groupId, threadId ?? '')
  const byTarget = new Map<string, Map<string, { count: number; reactedByMe: boolean }>>()
  for (const row of rows) {
    const targetId = String(row.target_id)
    const emoji = String(row.emoji)
    const actor = String(row.actor_key)
    let emojis = byTarget.get(targetId)
    if (!emojis) {
      emojis = new Map()
      byTarget.set(targetId, emojis)
    }
    const prev = emojis.get(emoji) ?? { count: 0, reactedByMe: false }
    emojis.set(emoji, {
      count: prev.count + 1,
      reactedByMe: prev.reactedByMe || actor === viewerKey
    })
  }
  const result: Record<string, BotGroupReactionSummary[]> = {}
  for (const [targetId, emojis] of byTarget.entries()) {
    result[targetId] = [...emojis.entries()].map(([emoji, info]) => ({ emoji, ...info }))
  }
  return result
}

export type OwnerGroupThreadSummary = {
  unreadCount: number
  unreadByThread: Record<string, number>
  latestThreadId: string | null
}

export function listGroupThreadSummariesForOwner(
  db: Database
): Record<string, OwnerGroupThreadSummary> {
  const unreadRows = db
    .prepare(
      `SELECT m.group_id,
              coalesce(json_extract(m.record, '$.threadId'), '') AS thread_key,
              COUNT(*) AS unread_count
       FROM bot_group_messages m
       INNER JOIN bot_group_read_watermarks w
         ON w.group_id = m.group_id
        AND w.thread_id = coalesce(json_extract(m.record, '$.threadId'), '')
        AND w.member_key = 'owner'
       WHERE m.sequence > w.last_read_sequence
       GROUP BY m.group_id, thread_key`
    )
    .all()

  const latestRows = db
    .prepare(
      `SELECT m.group_id,
              coalesce(json_extract(m.record, '$.threadId'), '') AS thread_key
       FROM bot_group_messages m
       INNER JOIN (
         SELECT group_id, MAX(sequence) AS max_seq
         FROM bot_group_messages
         GROUP BY group_id
       ) latest ON latest.group_id = m.group_id AND latest.max_seq = m.sequence`
    )
    .all()

  const map: Record<string, OwnerGroupThreadSummary> = {}
  const ensure = (groupId: string): OwnerGroupThreadSummary => {
    if (!map[groupId]) {
      map[groupId] = { unreadCount: 0, unreadByThread: {}, latestThreadId: null }
    }
    return map[groupId]
  }

  for (const row of unreadRows) {
    const groupId = String(row.group_id)
    const threadKey = String(row.thread_key ?? '')
    const count = Number(row.unread_count)
    if (count > 0) {
      const entry = ensure(groupId)
      entry.unreadByThread[threadKey] = count
      entry.unreadCount += count
    }
  }

  for (const row of latestRows) {
    const groupId = String(row.group_id)
    const threadKey = String(row.thread_key ?? '')
    const entry = ensure(groupId)
    entry.latestThreadId = threadKey || null
  }

  return map
}

export function listGroupUnreadCountsForOwner(db: Database): Record<string, number> {
  const rows = db
    .prepare(
      `SELECT m.group_id, COUNT(*) AS unread_count
       FROM bot_group_messages m
       INNER JOIN bot_group_read_watermarks w
         ON w.group_id = m.group_id AND w.thread_id = '' AND w.member_key = 'owner'
       WHERE coalesce(json_extract(m.record, '$.threadId'), '') = ''
         AND m.sequence > w.last_read_sequence
       GROUP BY m.group_id`
    )
    .all()
  const map: Record<string, number> = {}
  for (const row of rows) {
    const count = Number(row.unread_count)
    if (count > 0) {
      map[String(row.group_id)] = count
    }
  }
  return map
}

export function listGroupRoomMeta(
  db: Database,
  groupId: string,
  threadId: string | undefined,
  messages?: readonly BotGroupMessage[]
) {
  const readWatermarks = listGroupReadWatermarks(db, groupId, threadId)
  if (messages) {
    for (const message of messages) {
      for (const turn of message.turns) {
        if (!turn.error && !turn.revoked) {
          const key = `local:${turn.botId}`
          if ((readWatermarks[key] ?? 0) < message.sequence) {
            readWatermarks[key] = message.sequence
          }
        }
      }
      for (const ask of message.externalAsks ?? []) {
        if (ask.reply || ask.state === 'sent') {
          const key = externalMemberKey(ask.externalAgentId)
          if ((readWatermarks[key] ?? 0) < message.sequence) {
            readWatermarks[key] = message.sequence
          }
        }
      }
    }
  }
  return {
    readWatermarks,
    reactions: listGroupReactions(db, groupId, threadId)
  }
}
