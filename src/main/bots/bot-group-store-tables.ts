import type Database from '../sqlite/sync-database'
import type { BotGroup } from '../../shared/bots/bot-group'

// The group store's tables, and what keeps their records whole across builds.

/**
 * Fields an older build drops when it writes a record back, since its schema strips keys it
 * doesn't know: a rollback, then an edit, a new thread or a turn update, would lose the paired
 * roster, the remote answers and the image refs. The database keeps them, so the trigger runs in
 * whichever build writes. A build that knows a field clears it by writing an empty list.
 */
const KEPT_FIELDS = [
  ['bot_groups', 'remoteMembers'],
  ['bot_groups', 'externalMembers'],
  ['bot_group_messages', 'images'],
  ['bot_group_messages', 'replyTo'],
  ['bot_group_messages', 'remoteAsks'],
  ['bot_group_messages', 'externalAsks'],
  ['bot_group_messages', 'smartRoute'],
  ['bot_group_messages', 'mentionStages']
] as const

function keepFieldTrigger(table: string, field: string): string {
  const path = `'$.${field}'`
  return `CREATE TRIGGER IF NOT EXISTS ${table}_keep_${field} AFTER UPDATE OF record ON ${table}
    WHEN json_type(NEW.record, ${path}) IS NULL AND json_type(OLD.record, ${path}) IS NOT NULL
    BEGIN
      UPDATE ${table} SET record = json_set(record, ${path}, OLD.record -> ${path}) WHERE rowid = NEW.rowid;
    END;`
}

/** `put` stores no remote/external members as empty lists; they read as none. */
export function withoutClearedRoster(group: BotGroup): BotGroup {
  let next = group
  if (next.remoteMembers?.length === 0) {
    const { remoteMembers: _cleared, ...rest } = next
    next = rest
  }
  if (next.externalMembers?.length === 0) {
    const { externalMembers: _clearedExt, ...rest } = next
    next = rest
  }
  return next
}

/**
 * Indexes the questions of posts added since the last pass: those from before this table existed,
 * and those a build that asks without indexing added since. The scan goes by sequence, which only
 * grows, so each startup reads only new posts. A damaged record is skipped, and the pass never
 * stops the store from opening. A trigger drops a post's rows when any build deletes the post;
 * rows left from before the trigger existed are dropped once, when it is created.
 */
function indexRemoteAsks(db: Database): boolean {
  db.exec('SAVEPOINT bot_group_remote_asks')
  try {
    const dropsRows = db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'trigger' AND name = 'bot_group_messages_drop_remote_asks'"
      )
      .get()
    if (!dropsRows) {
      db.exec(`CREATE TRIGGER bot_group_messages_drop_remote_asks AFTER DELETE ON bot_group_messages
          BEGIN DELETE FROM bot_group_remote_asks WHERE message_id = OLD.id; END;
        DELETE FROM bot_group_remote_asks WHERE message_id NOT IN (SELECT id FROM bot_group_messages);`)
    }
    const scanned = db
      .prepare('SELECT sequence FROM bot_group_remote_asks_scanned WHERE id = 1')
      .get()
    db.prepare(
      `WITH m AS (
        SELECT id, CASE WHEN json_valid(record) THEN record ELSE '{}' END AS record
        FROM bot_group_messages WHERE sequence > ?)
      INSERT OR IGNORE INTO bot_group_remote_asks(request_id, message_id)
      SELECT json_extract(m.record, ask.fullkey || '.requestId'), m.id
      FROM m, json_each(m.record, '$.remoteAsks') ask
      WHERE json_type(m.record, ask.fullkey || '.requestId') = 'text'`
    ).run(Number(scanned?.sequence ?? 0))
    db.exec(`INSERT OR REPLACE INTO bot_group_remote_asks_scanned(id, sequence)
        SELECT 1, coalesce(max(sequence), 0) FROM bot_group_messages;
      RELEASE bot_group_remote_asks;`)
    return true
  } catch (error) {
    db.exec('ROLLBACK TO bot_group_remote_asks')
    db.exec('RELEASE bot_group_remote_asks')
    console.warn('[bot-groups] could not index remote questions', error)
    return false
  }
}

/** Coseat extension tables & triggers for external asks, read watermarks, reactions, and group workspaces. */
export function ensureCoseatBotGroupExtensionTables(db: Database): void {
  db.exec(`-- External personal assistant ask lookup index (O(1) reply ingestion and restart recovery).
    CREATE TABLE IF NOT EXISTS bot_group_external_asks (request_id TEXT PRIMARY KEY, message_id TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS bot_group_external_asks_message ON bot_group_external_asks(message_id);
    CREATE TRIGGER IF NOT EXISTS bot_group_messages_index_external_asks AFTER INSERT ON bot_group_messages
      WHEN json_type(NEW.record, '$.externalAsks') = 'array'
      BEGIN
        INSERT OR IGNORE INTO bot_group_external_asks(request_id, message_id)
        SELECT json_extract(ask.value, '$.requestId'), NEW.id
        FROM json_each(NEW.record, '$.externalAsks') ask
        WHERE json_type(ask.value, '$.requestId') = 'text';
      END;
    CREATE TRIGGER IF NOT EXISTS bot_group_messages_reindex_external_asks AFTER UPDATE OF record ON bot_group_messages
      WHEN json_type(NEW.record, '$.externalAsks') = 'array'
      BEGIN
        INSERT OR IGNORE INTO bot_group_external_asks(request_id, message_id)
        SELECT json_extract(ask.value, '$.requestId'), NEW.id
        FROM json_each(NEW.record, '$.externalAsks') ask
        WHERE json_type(ask.value, '$.requestId') = 'text';
      END;
    CREATE TRIGGER IF NOT EXISTS bot_group_messages_drop_external_asks AFTER DELETE ON bot_group_messages
      BEGIN DELETE FROM bot_group_external_asks WHERE message_id = OLD.id; END;
    CREATE TABLE IF NOT EXISTS bot_group_roster_digests (
      session_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      digest TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS bot_group_roster_digests_group ON bot_group_roster_digests(group_id);
    CREATE TABLE IF NOT EXISTS bot_group_read_watermarks (
      group_id TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      member_key TEXT NOT NULL,
      last_read_sequence INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (group_id, thread_id, member_key)
    );
    CREATE TABLE IF NOT EXISTS bot_group_reactions (
      group_id TEXT NOT NULL,
      thread_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      actor_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (group_id, thread_id, target_id, emoji, actor_key)
    );
    CREATE TABLE IF NOT EXISTS bot_group_workspaces (
      group_id TEXT PRIMARY KEY,
      linked_project_path TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bot_group_workspace_digests (
      session_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      digest TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS bot_group_workspace_digests_group ON bot_group_workspace_digests(group_id);
    CREATE TRIGGER IF NOT EXISTS bot_groups_drop_roster_and_reads AFTER DELETE ON bot_groups
      BEGIN
        DELETE FROM bot_group_roster_digests WHERE group_id = OLD.id;
        DELETE FROM bot_group_read_watermarks WHERE group_id = OLD.id;
        DELETE FROM bot_group_reactions WHERE group_id = OLD.id;
      END;
    CREATE TRIGGER IF NOT EXISTS bot_groups_drop_workspaces AFTER DELETE ON bot_groups
      BEGIN
        DELETE FROM bot_group_workspaces WHERE group_id = OLD.id;
        DELETE FROM bot_group_workspace_digests WHERE group_id = OLD.id;
      END;`)
  for (const [table, field] of [
    ['bot_groups', 'externalMembers'],
    ['bot_group_messages', 'replyTo'],
    ['bot_group_messages', 'externalAsks'],
    ['bot_group_messages', 'smartRoute'],
    ['bot_group_messages', 'mentionStages']
  ] as const) {
    db.exec(keepFieldTrigger(table, field))
  }
}

/** Whether older posts' questions are all indexed. */
export function createBotGroupTables(db: Database): boolean {
  db.exec(`CREATE TABLE IF NOT EXISTS bot_groups (id TEXT PRIMARY KEY, record TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bot_group_messages (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
      group_id TEXT NOT NULL, record TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bot_group_operations (operation_id TEXT PRIMARY KEY, message_id TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bot_group_pending (operation_id TEXT PRIMARY KEY, group_id TEXT NOT NULL, context TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bot_group_worker_operations (dispatch_id TEXT PRIMARY KEY, operation_id TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS bot_group_worker_operation ON bot_group_worker_operations(operation_id);
    CREATE INDEX IF NOT EXISTS bot_group_messages_room ON bot_group_messages(group_id, sequence);
    -- Same expression as roomMessages, so a room page reads only its own thread's rows; any build's writes keep it current.
    CREATE INDEX IF NOT EXISTS bot_group_messages_thread
      ON bot_group_messages(group_id, coalesce(json_extract(record, '$.threadId'), ''), sequence);
    CREATE TABLE IF NOT EXISTS bot_group_sidebar (group_id TEXT PRIMARY KEY, sidebar_order INTEGER, latest TEXT);
    -- The post each remote question went with, so its answer's mail finds it without reading rooms.
    CREATE TABLE IF NOT EXISTS bot_group_remote_asks (request_id TEXT PRIMARY KEY, message_id TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS bot_group_remote_asks_message ON bot_group_remote_asks(message_id);
    CREATE TABLE IF NOT EXISTS bot_group_remote_asks_scanned (id INTEGER PRIMARY KEY CHECK (id = 1), sequence INTEGER NOT NULL);`)
  ensureCoseatBotGroupExtensionTables(db)
  for (const [table, field] of KEPT_FIELDS) {
    db.exec(keepFieldTrigger(table, field))
  }
  return indexRemoteAsks(db)
}
