import { createHash, randomBytes } from 'node:crypto'
import {
  EXTERNAL_AGENT_ROLE_MAX_LENGTH,
  ExternalAgentPlatformSchema,
  type ExternalAgentPlatform,
  type ExternalAgentRecord
} from '../../shared/external-agents/external-agent-types'
import type SyncDatabase from '../sqlite/sync-database'

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const PAIRING_ROLE_KEY_PREFIX = 'pairingRole:'
export const OWNER_ROLE_KEY_PREFIX = 'ownerRole:'

export type StoredPairingCode = {
  code: string
  platform: ExternalAgentPlatform
  suggestedName: string | null
  role: string | null
  expiresAt: number
  consumedAt: number | null
  consumedByAgentId: string | null
  createdAt: number
}

export function normalizeRoleText(role: string | null | undefined): string | null {
  const trimmed = role?.trim().slice(0, EXTERNAL_AGENT_ROLE_MAX_LENGTH) ?? ''
  return trimmed.length > 0 ? trimmed : null
}

export const AGENT_SELECT_COLUMNS = `
  id, name, platform, avatar, description, checkin_every_minutes, last_seen_at,
  wake_url, wake_secret_enc, wake_enabled, wake_consecutive_failures,
  wake_disabled_reason, wake_last_at, wake_last_test_ok, created_at
`

export function hashGatewayToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function generatePairingCode(): string {
  const bytes = randomBytes(8)
  const chars: string[] = []
  for (let index = 0; index < 8; index += 1) {
    chars.push(PAIRING_ALPHABET[bytes[index] % PAIRING_ALPHABET.length])
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`
}

export function normalizePairingCode(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (cleaned.length !== 8) {
    return raw.trim().toUpperCase()
  }
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`
}

export function parseExternalPlatform(value: unknown): ExternalAgentPlatform {
  const parsed = ExternalAgentPlatformSchema.safeParse(value)
  return parsed.success ? parsed.data : 'custom'
}

export function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function nullableInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null
}

export function nullableBool(value: unknown): boolean | null {
  if (typeof value === 'number') {
    return value !== 0
  }
  if (typeof value === 'boolean') {
    return value
  }
  return null
}

export function mapExternalAgentRow(
  row: Record<string, unknown>,
  sseConnected: boolean
): ExternalAgentRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    platform: parseExternalPlatform(row.platform),
    avatar: nullableString(row.avatar),
    description: nullableString(row.description),
    checkinEveryMinutes: nullableInt(row.checkin_every_minutes),
    lastSeenAt: nullableInt(row.last_seen_at),
    sseConnected,
    wake: {
      enabled: Number(row.wake_enabled) !== 0,
      url: nullableString(row.wake_url),
      hasSecret: nullableString(row.wake_secret_enc) !== null,
      consecutiveFailures: Number(row.wake_consecutive_failures ?? 0),
      disabledReason: nullableString(row.wake_disabled_reason),
      lastWakeAt: nullableInt(row.wake_last_at),
      lastTestOk: nullableBool(row.wake_last_test_ok)
    },
    createdAt: Number(row.created_at)
  }
}

export function initExternalGatewaySchema(db: SyncDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS external_agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      avatar TEXT,
      description TEXT,
      token_hash TEXT NOT NULL UNIQUE,
      checkin_every_minutes INTEGER,
      last_seen_at INTEGER,
      wake_url TEXT,
      wake_secret_enc TEXT,
      wake_enabled INTEGER NOT NULL DEFAULT 0,
      wake_consecutive_failures INTEGER NOT NULL DEFAULT 0,
      wake_disabled_reason TEXT,
      wake_last_at INTEGER,
      wake_last_test_ok INTEGER,
      created_at INTEGER NOT NULL,
      revoked_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS pairing_codes (
      code TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      suggested_name TEXT,
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER,
      consumed_by_agent_id TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS external_inbox_items (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      external_agent_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      thread_id TEXT,
      message_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      acked_at INTEGER,
      cancelled_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS external_inbox_agent_seq
      ON external_inbox_items(external_agent_id, seq);
    CREATE INDEX IF NOT EXISTS external_inbox_request
      ON external_inbox_items(request_id);
    CREATE TABLE IF NOT EXISTS external_op_keys (
      external_agent_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      op_key TEXT NOT NULL,
      message_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (external_agent_id, group_id, op_key)
    );
    CREATE TABLE IF NOT EXISTS gateway_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS external_group_workspace_permissions (
      group_id TEXT NOT NULL,
      external_agent_id TEXT NOT NULL,
      access_level TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (group_id, external_agent_id)
    );
    CREATE INDEX IF NOT EXISTS external_group_workspace_permissions_agent
      ON external_group_workspace_permissions(external_agent_id);
    CREATE TABLE IF NOT EXISTS external_workspace_changesets (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      external_agent_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      scope TEXT NOT NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      summary TEXT NOT NULL,
      operations_json TEXT NOT NULL,
      snapshot_json TEXT,
      error_message TEXT,
      created_at INTEGER NOT NULL,
      applied_at INTEGER,
      reverted_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS external_workspace_changesets_group_created
      ON external_workspace_changesets(group_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS external_workspace_changesets_request_created
      ON external_workspace_changesets(request_id, created_at DESC);
  `)
}
