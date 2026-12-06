import type {
  CoseatPendingAssistantApproval,
  CoseatSocialConversation,
  CoseatSocialLatestPreview,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import type SyncDatabase from '../sqlite/sync-database'

export const SOCIAL_MAIN_TOPIC_KEY = 'main'

export function toSocialTopicKey(topicId: string | null | undefined): string {
  const trimmed = topicId?.trim()
  return trimmed ? trimmed : SOCIAL_MAIN_TOPIC_KEY
}

function stripPreviewMarkdown(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, '[代码]')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[图片]')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[#>*\-\s]+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

function parseCachedMessage(raw: unknown): CoseatSocialMessage | null {
  if (typeof raw !== 'string') {
    return null
  }
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: social_messages_cache payload_json is serialized exclusively from CoseatSocialMessage
    return JSON.parse(raw) as CoseatSocialMessage
  } catch {
    return null
  }
}

export function getTopicReadCursors(
  db: SyncDatabase,
  conversationId: string
): Record<string, number> {
  const rows = db
    .prepare(
      'SELECT topic_key, last_read_seq FROM social_topic_read_cursors WHERE conversation_id = ?'
    )
    .all(conversationId)
  const map: Record<string, number> = {}
  for (const row of rows) {
    map[String(row.topic_key)] = Number(row.last_read_seq ?? 0)
  }
  return map
}

export function advanceTopicReadCursor(
  db: SyncDatabase,
  conversationId: string,
  topicId: string | null | undefined,
  seq: number
): boolean {
  const safeSeq = Math.floor(seq)
  if (!Number.isFinite(safeSeq) || safeSeq < 0) {
    return false
  }
  const topicKey = toSocialTopicKey(topicId)
  const result = db
    .prepare(
      `INSERT INTO social_topic_read_cursors(conversation_id, topic_key, last_read_seq, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(conversation_id, topic_key) DO UPDATE SET
         last_read_seq = excluded.last_read_seq,
         updated_at = excluded.updated_at
       WHERE excluded.last_read_seq > social_topic_read_cursors.last_read_seq`
    )
    .run(conversationId, topicKey, safeSeq, Date.now())
  return Number(result.changes) > 0
}

export function deleteTopicReadCursor(
  db: SyncDatabase,
  conversationId: string,
  topicId: string
): void {
  const topicKey = toSocialTopicKey(topicId)
  if (topicKey === SOCIAL_MAIN_TOPIC_KEY) {
    return
  }
  db.prepare(
    'DELETE FROM social_topic_read_cursors WHERE conversation_id = ? AND topic_key = ?'
  ).run(conversationId, topicKey)
}

export function getCachedMessageTopicId(
  db: SyncDatabase,
  conversationId: string,
  messageId: string | null | undefined
): string | null {
  if (!messageId) {
    return null
  }
  const row = db
    .prepare('SELECT payload_json FROM social_messages_cache WHERE id = ? AND conversation_id = ?')
    .get(messageId, conversationId)
  const parsed = parseCachedMessage(row?.payload_json)
  return parsed?.topicId ?? null
}

function buildLatestPreview(
  conv: CoseatSocialConversation,
  msg: CoseatSocialMessage | null,
  meId: string | null
): CoseatSocialLatestPreview | null {
  if (!msg) {
    return null
  }
  const topicId = conv.kind === 'collab_group' ? (msg.topicId ?? null) : null
  const topicTitle = topicId
    ? (conv.topics?.find((topic) => topic.id === topicId)?.title ?? null)
    : null

  let senderName = ''
  if (msg.senderType === 'assistant') {
    senderName = msg.assistantSnapshot?.displayName ?? 'Assistant'
  } else if (msg.senderType === 'user' && msg.senderUserId && msg.senderUserId !== meId) {
    const member = conv.members.find((m) => m.userId === msg.senderUserId)
    senderName =
      member?.user?.displayName ?? (conv.peer?.id === msg.senderUserId ? conv.peer.displayName : '')
  }

  let text = stripPreviewMarkdown(msg.contentMd)
  if (!text && msg.attachments.length > 0) {
    const first = msg.attachments[0]
    text = first.fileName ? `[${first.fileName}]` : '[Attachment]'
  }

  return {
    topicId,
    topicTitle,
    senderName,
    text,
    seq: msg.seq,
    createdAt: msg.createdAt
  }
}

export type SocialConversationTopicSummary = {
  unreadByTopic: Record<string, number>
  mentionByTopic: Record<string, boolean>
  totalUnreadCount: number
  latestPreview: CoseatSocialLatestPreview | null
  safeServerReadSeq: number
}

export function computeConversationTopicSummary(
  db: SyncDatabase,
  conv: CoseatSocialConversation,
  options: {
    meId: string | null
    cachedMaxSeq: number
    pendingApprovals: readonly CoseatPendingAssistantApproval[]
  }
): SocialConversationTopicSummary {
  const latestRow = db
    .prepare(
      'SELECT payload_json FROM social_messages_cache WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1'
    )
    .get(conv.id)
  const latestMsg = parseCachedMessage(latestRow?.payload_json)
  const latestPreview = buildLatestPreview(conv, latestMsg, options.meId)

  if (conv.kind !== 'collab_group') {
    const totalUnreadCount = Math.max(0, conv.nextSeq - conv.lastReadSeq)
    return {
      unreadByTopic: totalUnreadCount > 0 ? { [SOCIAL_MAIN_TOPIC_KEY]: totalUnreadCount } : {},
      mentionByTopic: {},
      totalUnreadCount,
      latestPreview,
      safeServerReadSeq: conv.lastReadSeq
    }
  }

  const cursors = getTopicReadCursors(db, conv.id)
  const baseline = conv.lastReadSeq
  const cursorValues = Object.values(cursors)
  const scanFloor = cursorValues.length > 0 ? Math.min(baseline, ...cursorValues) : baseline

  const rows = db
    .prepare(
      'SELECT payload_json FROM social_messages_cache WHERE conversation_id = ? AND seq > ? ORDER BY seq ASC'
    )
    .all(conv.id, scanFloor)

  const myAssistantIds = new Set(
    conv.assistants.filter((a) => options.meId && a.ownerUserId === options.meId).map((a) => a.id)
  )
  const unreadByTopic: Record<string, number> = {}
  const mentionByTopic: Record<string, boolean> = {}
  let minUnreadSeq = Number.POSITIVE_INFINITY

  for (const row of rows) {
    const msg = parseCachedMessage(row.payload_json)
    if (!msg) {
      continue
    }
    const key = toSocialTopicKey(msg.topicId)
    const effectiveCursor = cursors[key] ?? baseline
    if (msg.seq <= effectiveCursor) {
      continue
    }
    if (msg.senderType === 'user' && options.meId && msg.senderUserId === options.meId) {
      continue
    }
    unreadByTopic[key] = (unreadByTopic[key] ?? 0) + 1
    if (msg.seq < minUnreadSeq) {
      minUnreadSeq = msg.seq
    }
    const mentionsMe = Boolean(options.meId && msg.mentions.includes(options.meId))
    const mentionsMyAssistant = msg.mentions.some((id) => myAssistantIds.has(id))
    if (mentionsMe || mentionsMyAssistant) {
      mentionByTopic[key] = true
    }
  }

  for (const approval of options.pendingApprovals) {
    if (approval.conversationId === conv.id && approval.status === 'pending') {
      mentionByTopic[toSocialTopicKey(approval.topicId)] = true
    }
  }

  const cachedUnreadSum = Object.values(unreadByTopic).reduce((sum, count) => sum + count, 0)
  const uncachedDelta = Math.max(0, conv.nextSeq - Math.max(options.cachedMaxSeq, conv.lastReadSeq))
  const totalUnreadCount = cachedUnreadSum + uncachedDelta

  let safeServerReadSeq = conv.lastReadSeq
  if (minUnreadSeq < Number.POSITIVE_INFINITY) {
    safeServerReadSeq = Math.max(conv.lastReadSeq, minUnreadSeq - 1)
  } else if (options.cachedMaxSeq >= conv.nextSeq) {
    safeServerReadSeq = Math.max(conv.lastReadSeq, conv.nextSeq)
  }

  return {
    unreadByTopic,
    mentionByTopic,
    totalUnreadCount,
    latestPreview,
    safeServerReadSeq
  }
}

export function enrichConversationsWithTopicSummary(
  db: SyncDatabase,
  conversations: readonly CoseatSocialConversation[],
  options: {
    meId: string | null
    getCachedMaxSeq: (conversationId: string) => number
    pendingApprovals: readonly CoseatPendingAssistantApproval[]
  }
): CoseatSocialConversation[] {
  return conversations.map((conv) => {
    const summary = computeConversationTopicSummary(db, conv, {
      meId: options.meId,
      cachedMaxSeq: options.getCachedMaxSeq(conv.id),
      pendingApprovals: options.pendingApprovals
    })
    return {
      ...conv,
      unreadByTopic: summary.unreadByTopic,
      mentionByTopic: summary.mentionByTopic,
      totalUnreadCount: summary.totalUnreadCount,
      latestPreview: summary.latestPreview
    }
  })
}

export function markConversationTopicRead(
  db: SyncDatabase,
  conv: CoseatSocialConversation,
  input: {
    topicId: string | null | undefined
    seq: number
    meId: string | null
    cachedMaxSeq: number
    pendingApprovals: readonly CoseatPendingAssistantApproval[]
    updateConversationReadSeq: (conversationId: string, lastReadSeq: number) => void
  }
): number {
  if (conv.kind !== 'collab_group') {
    input.updateConversationReadSeq(conv.id, input.seq)
    return Math.max(conv.lastReadSeq, input.seq)
  }
  advanceTopicReadCursor(db, conv.id, input.topicId, input.seq)
  const summary = computeConversationTopicSummary(db, conv, {
    meId: input.meId,
    cachedMaxSeq: input.cachedMaxSeq,
    pendingApprovals: input.pendingApprovals
  })
  if (summary.safeServerReadSeq > conv.lastReadSeq) {
    input.updateConversationReadSeq(conv.id, summary.safeServerReadSeq)
  }
  return summary.safeServerReadSeq
}
