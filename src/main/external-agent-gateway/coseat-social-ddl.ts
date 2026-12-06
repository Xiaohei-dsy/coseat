import type SyncDatabase from '../sqlite/sync-database'

export function initCoseatSocialSchema(db: SyncDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS social_kv (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS social_conversations_cache (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      cached_max_seq INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS social_messages_cache (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      client_message_id TEXT,
      payload_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_social_messages_cache_conv_seq
      ON social_messages_cache(conversation_id, seq);
    CREATE INDEX IF NOT EXISTS idx_social_messages_cache_client_id
      ON social_messages_cache(conversation_id, client_message_id);
    CREATE TABLE IF NOT EXISTS local_group_upgrades (
      local_group_id TEXT PRIMARY KEY,
      cloud_conversation_id TEXT NOT NULL UNIQUE,
      last_local_sequence INTEGER NOT NULL DEFAULT 0,
      upgraded_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collab_assistant_policies (
      conversation_id TEXT NOT NULL,
      assistant_id TEXT NOT NULL,
      policy TEXT NOT NULL DEFAULT 'owner_only',
      sandbox_dir TEXT,
      custom_workspace_path TEXT,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (conversation_id, assistant_id)
    );
    CREATE TABLE IF NOT EXISTS collab_assistant_sessions (
      conversation_id TEXT NOT NULL,
      assistant_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      folder_workspace_id TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (conversation_id, assistant_id)
    );
    CREATE TABLE IF NOT EXISTS collab_pending_approvals (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      assistant_id TEXT NOT NULL,
      assistant_name TEXT NOT NULL,
      requester_user_id TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      prompt_text TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_collab_pending_approvals_status
      ON collab_pending_approvals(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS social_attachment_files (
      attachment_id TEXT PRIMARY KEY,
      local_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      cached_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collab_local_project_links (
      conversation_id TEXT PRIMARY KEY,
      folder_path TEXT NOT NULL,
      allow_owner_assistants INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collab_assistant_topic_sessions (
      conversation_id TEXT NOT NULL,
      assistant_id TEXT NOT NULL,
      topic_key TEXT NOT NULL,
      session_id TEXT NOT NULL,
      folder_workspace_id TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (conversation_id, assistant_id, topic_key)
    );
    CREATE TABLE IF NOT EXISTS social_topic_read_cursors (
      conversation_id TEXT NOT NULL,
      topic_key TEXT NOT NULL,
      last_read_seq INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (conversation_id, topic_key)
    );
    CREATE TABLE IF NOT EXISTS collab_assistant_scoped_sessions (
      conversation_id TEXT NOT NULL,
      assistant_id TEXT NOT NULL,
      topic_key TEXT NOT NULL,
      trust_scope TEXT NOT NULL DEFAULT 'sandbox',
      session_id TEXT NOT NULL,
      folder_workspace_id TEXT,
      roster_digest TEXT,
      last_roster_status_json TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (conversation_id, assistant_id, topic_key, trust_scope)
    );
    INSERT OR IGNORE INTO collab_assistant_scoped_sessions(
      conversation_id, assistant_id, topic_key, trust_scope, session_id, folder_workspace_id, created_at
    )
    SELECT conversation_id, assistant_id, topic_key, 'sandbox', session_id, folder_workspace_id, created_at
    FROM collab_assistant_topic_sessions;
    CREATE TABLE IF NOT EXISTS social_delegations_cache (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      parent_message_id TEXT NOT NULL,
      root_message_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_social_delegations_cache_parent
      ON social_delegations_cache(parent_message_id);
    CREATE INDEX IF NOT EXISTS idx_social_delegations_cache_root
      ON social_delegations_cache(conversation_id, root_message_id);
  `)
  const policyCols = db.prepare('PRAGMA table_info(collab_assistant_policies)').all()
  if (!policyCols.some((col) => String(col.name) === 'delegation_policy')) {
    db.exec(
      "ALTER TABLE collab_assistant_policies ADD COLUMN delegation_policy TEXT NOT NULL DEFAULT 'same_owner'"
    )
  }
  const approvalCols = db.prepare('PRAGMA table_info(collab_pending_approvals)').all()
  const approvalColNames = new Set(approvalCols.map((col) => String(col.name)))
  if (!approvalColNames.has('topic_id')) {
    db.exec('ALTER TABLE collab_pending_approvals ADD COLUMN topic_id TEXT')
  }
  if (!approvalColNames.has('delegation_id')) {
    db.exec('ALTER TABLE collab_pending_approvals ADD COLUMN delegation_id TEXT')
  }
  if (!approvalColNames.has('origin_user_id')) {
    db.exec('ALTER TABLE collab_pending_approvals ADD COLUMN origin_user_id TEXT')
  }
  if (!approvalColNames.has('origin_user_name')) {
    db.exec('ALTER TABLE collab_pending_approvals ADD COLUMN origin_user_name TEXT')
  }
  if (!approvalColNames.has('origin_prompt_preview')) {
    db.exec('ALTER TABLE collab_pending_approvals ADD COLUMN origin_prompt_preview TEXT')
  }
  if (!approvalColNames.has('delegation_chain_json')) {
    db.exec('ALTER TABLE collab_pending_approvals ADD COLUMN delegation_chain_json TEXT')
  }
}
