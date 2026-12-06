import { randomBytes, randomUUID } from 'node:crypto'
import type {
  ExternalAgentPlatform,
  ExternalAgentRecord
} from '../../shared/external-agents/external-agent-types'
import type { SecretStore } from '../../shared/secure-storage/secret-store'
import SyncDatabase from '../sqlite/sync-database'
import { ExternalGatewayInboxStore } from './gateway-inbox-store'
import {
  AGENT_SELECT_COLUMNS,
  OWNER_ROLE_KEY_PREFIX,
  PAIRING_ROLE_KEY_PREFIX,
  generatePairingCode,
  hashGatewayToken,
  initExternalGatewaySchema,
  mapExternalAgentRow,
  normalizePairingCode,
  normalizeRoleText,
  nullableInt,
  nullableString,
  parseExternalPlatform,
  type StoredPairingCode
} from './gateway-store-schema'
import { ExternalGatewayWakeStore } from './gateway-wake-store'
import { RemoteWorkspaceStore } from './remote-workspace-store'

export { generatePairingCode, hashGatewayToken, normalizePairingCode } from './gateway-store-schema'
export type { ManagedRelayIdentity, StoredEdgeConfig, StoredInboxItem } from './gateway-inbox-store'
export { resolveEffectiveRelayMode } from './gateway-inbox-store'
export type { StoredWakeCredentials } from './gateway-wake-store'

export type { StoredPairingCode } from './gateway-store-schema'

export class ExternalAgentGatewayStore {
  readonly db: SyncDatabase
  readonly remoteWorkspace: RemoteWorkspaceStore
  readonly inbox: ExternalGatewayInboxStore
  private readonly wakeStore: ExternalGatewayWakeStore

  constructor(dbPath: string, secretStore?: SecretStore | null) {
    this.db = new SyncDatabase(dbPath)
    this.db.pragma('journal_mode = WAL')
    initExternalGatewaySchema(this.db)
    this.remoteWorkspace = new RemoteWorkspaceStore(this.db)
    this.inbox = new ExternalGatewayInboxStore(this.db, secretStore)
    this.wakeStore = new ExternalGatewayWakeStore(this.db, secretStore, (id) => this.getAgent(id))
  }

  close(): void {
    this.db.close()
  }

  private run(sql: string, ...args: Parameters<ReturnType<SyncDatabase['prepare']>['run']>) {
    return this.db.prepare(sql).run(...args)
  }

  private get(sql: string, ...args: Parameters<ReturnType<SyncDatabase['prepare']>['get']>) {
    return this.db.prepare(sql).get(...args)
  }

  private all(sql: string, ...args: Parameters<ReturnType<SyncDatabase['prepare']>['all']>) {
    return this.db.prepare(sql).all(...args)
  }

  createPairingCode(input: {
    platform: ExternalAgentPlatform
    suggestedName?: string | null
    role?: string | null
    ttlMs?: number
    now?: number
  }): StoredPairingCode {
    const now = input.now ?? Date.now()
    const expiresAt = now + (input.ttlMs ?? 30 * 60 * 1000)
    const code = generatePairingCode()
    const suggestedName = input.suggestedName?.trim() || null
    const role = normalizeRoleText(input.role)
    this.run(
      `INSERT INTO pairing_codes(code, platform, suggested_name, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      code,
      input.platform,
      suggestedName,
      expiresAt,
      now
    )
    if (role !== null) {
      this.setConfigValue(`${PAIRING_ROLE_KEY_PREFIX}${code}`, role)
    }
    return {
      code,
      platform: input.platform,
      suggestedName,
      role,
      expiresAt,
      consumedAt: null,
      consumedByAgentId: null,
      createdAt: now
    }
  }

  listActivePairingCodes(now = Date.now()): StoredPairingCode[] {
    return this.all(
      `SELECT code, platform, suggested_name, expires_at, consumed_at, consumed_by_agent_id, created_at
       FROM pairing_codes WHERE consumed_at IS NULL AND expires_at > ? ORDER BY created_at DESC`,
      now
    ).map((row) => {
      const code = String(row.code)
      return {
        code,
        platform: parseExternalPlatform(row.platform),
        suggestedName: nullableString(row.suggested_name),
        role: this.readRoleConfig(`${PAIRING_ROLE_KEY_PREFIX}${code}`),
        expiresAt: Number(row.expires_at),
        consumedAt: nullableInt(row.consumed_at),
        consumedByAgentId: nullableString(row.consumed_by_agent_id),
        createdAt: Number(row.created_at)
      }
    })
  }

  redeemPairingCode(input: {
    code: string
    name: string
    platform?: ExternalAgentPlatform
    avatar?: string | null
    description?: string | null
    now?: number
  }): { agent: ExternalAgentRecord; token: string } | null {
    const now = input.now ?? Date.now()
    const code = normalizePairingCode(input.code)
    this.db.exec('SAVEPOINT redeem_pairing')
    try {
      const row = this.get(
        'SELECT code, platform, suggested_name, expires_at, consumed_at FROM pairing_codes WHERE code = ?',
        code
      )
      if (!row || row.consumed_at !== null || Number(row.expires_at) <= now) {
        this.db.exec('ROLLBACK TO redeem_pairing; RELEASE redeem_pairing;')
        return null
      }
      const agentId = `ext-${randomUUID()}`
      const token = `coseat_ext_${randomBytes(24).toString('base64url')}`
      const platform = input.platform ?? parseExternalPlatform(row.platform)
      const name = nullableString(row.suggested_name) || input.name.trim() || platform
      const presetRole = this.readRoleConfig(`${PAIRING_ROLE_KEY_PREFIX}${code}`)
      const description = presetRole !== null ? presetRole : normalizeRoleText(input.description)
      const updated = this.run(
        'UPDATE pairing_codes SET consumed_at = ?, consumed_by_agent_id = ? WHERE code = ? AND consumed_at IS NULL AND expires_at > ?',
        now,
        agentId,
        code,
        now
      )
      if (Number(updated.changes) !== 1) {
        this.db.exec('ROLLBACK TO redeem_pairing; RELEASE redeem_pairing;')
        return null
      }
      this.run(
        'INSERT INTO external_agents(id, name, platform, avatar, description, token_hash, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        agentId,
        name,
        platform,
        input.avatar?.trim() || null,
        description,
        hashGatewayToken(token),
        now,
        now
      )
      if (presetRole !== null) {
        this.run('DELETE FROM gateway_config WHERE key = ?', `${PAIRING_ROLE_KEY_PREFIX}${code}`)
        this.setConfigValue(`${OWNER_ROLE_KEY_PREFIX}${agentId}`, true)
      }
      this.db.exec('RELEASE redeem_pairing;')
      const agent = this.getAgent(agentId)
      return agent ? { agent, token } : null
    } catch (error) {
      this.db.exec('ROLLBACK TO redeem_pairing; RELEASE redeem_pairing;')
      throw error
    }
  }

  authenticateToken(token: string): ExternalAgentRecord | null {
    if (!token.trim()) {
      return null
    }
    const row = this.get(
      `SELECT ${AGENT_SELECT_COLUMNS} FROM external_agents WHERE token_hash = ? AND revoked_at IS NULL`,
      hashGatewayToken(token.trim())
    )
    return row ? mapExternalAgentRow(row, false) : null
  }

  getAgent(agentId: string, sseConnected = false): ExternalAgentRecord | null {
    const row = this.get(
      `SELECT ${AGENT_SELECT_COLUMNS} FROM external_agents WHERE id = ? AND revoked_at IS NULL`,
      agentId
    )
    return row ? mapExternalAgentRow(row, sseConnected) : null
  }

  listAgents(connectedIds: ReadonlySet<string> = new Set()): ExternalAgentRecord[] {
    return this.all(
      `SELECT ${AGENT_SELECT_COLUMNS} FROM external_agents WHERE revoked_at IS NULL ORDER BY created_at ASC`
    ).map((row) => mapExternalAgentRow(row, connectedIds.has(String(row.id))))
  }

  listActiveTokenHashes(): { agentId: string; tokenHash: string }[] {
    return this.all('SELECT id, token_hash FROM external_agents WHERE revoked_at IS NULL').map(
      (row) => ({ agentId: String(row.id), tokenHash: String(row.token_hash) })
    )
  }

  revokeAgent(agentId: string, now = Date.now()): boolean {
    const res = this.run(
      'UPDATE external_agents SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL',
      now,
      agentId
    )
    this.remoteWorkspace.clearPermissionsForAgent(agentId)
    return Number(res.changes) > 0
  }

  updateAgentProfile(input: {
    agentId: string
    name?: string
    role?: string | null
  }): ExternalAgentRecord | null {
    if (!this.getAgent(input.agentId)) {
      return null
    }
    if (input.name !== undefined || input.role !== undefined) {
      const hasRole = input.role !== undefined
      this.run(
        `UPDATE external_agents
         SET name = coalesce(?, name),
             description = CASE WHEN ? THEN ? ELSE description END
         WHERE id = ? AND revoked_at IS NULL`,
        input.name !== undefined ? input.name.trim() : null,
        hasRole ? 1 : 0,
        hasRole ? normalizeRoleText(input.role) : null,
        input.agentId
      )
      if (hasRole) {
        this.setConfigValue(`${OWNER_ROLE_KEY_PREFIX}${input.agentId}`, true)
      }
    }
    return this.getAgent(input.agentId)
  }

  isOwnerManagedRole(agentId: string): boolean {
    return this.readConfigValue(`${OWNER_ROLE_KEY_PREFIX}${agentId}`) === true
  }

  applySelfReportedDescription(agentId: string, description: string | null): boolean {
    if (this.isOwnerManagedRole(agentId)) {
      return false
    }
    const result = this.run(
      'UPDATE external_agents SET description = ? WHERE id = ? AND revoked_at IS NULL',
      normalizeRoleText(description),
      agentId
    )
    return Number(result.changes) > 0
  }

  private readConfigValue(key: string): unknown {
    const row = this.get('SELECT value_json FROM gateway_config WHERE key = ?', key)
    return row ? JSON.parse(String(row.value_json)) : null
  }

  private readRoleConfig(key: string): string | null {
    const parsed = this.readConfigValue(key)
    return typeof parsed === 'string' && parsed.length > 0 ? parsed : null
  }

  private setConfigValue(key: string, value: unknown): void {
    this.run(
      'INSERT INTO gateway_config(key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json',
      key,
      JSON.stringify(value)
    )
  }

  recordCheckin(agentId: string, everyMinutes?: number | null, now = Date.now()): void {
    if (everyMinutes === undefined) {
      this.touchLastSeen(agentId, now)
      return
    }
    const stored = everyMinutes === null || everyMinutes <= 0 ? 0 : everyMinutes
    this.run(
      'UPDATE external_agents SET checkin_every_minutes = ?, last_seen_at = ? WHERE id = ? AND revoked_at IS NULL',
      stored,
      now,
      agentId
    )
  }

  touchLastSeen(agentId: string, now = Date.now()): void {
    this.run(
      'UPDATE external_agents SET last_seen_at = ? WHERE id = ? AND revoked_at IS NULL',
      now,
      agentId
    )
  }

  updateWakeConfig: ExternalGatewayWakeStore['updateWakeConfig'] = (i) =>
    this.wakeStore.updateWakeConfig(i)
  getWakeCredentials: ExternalGatewayWakeStore['getWakeCredentials'] = (id) =>
    this.wakeStore.getWakeCredentials(id)
  recordWakeResult: ExternalGatewayWakeStore['recordWakeResult'] = (i) =>
    this.wakeStore.recordWakeResult(i)
  enqueueInboxItem: ExternalGatewayInboxStore['enqueueInboxItem'] = (i) =>
    this.inbox.enqueueInboxItem(i)
  readInbox: ExternalGatewayInboxStore['readInbox'] = (id, s, l) => this.inbox.readInbox(id, s, l)
  cancelInboxRequests: ExternalGatewayInboxStore['cancelInboxRequests'] = (ids, now) =>
    this.inbox.cancelInboxRequests(ids, now)
  findOpKey: ExternalGatewayInboxStore['findOpKey'] = (a, g, k) => this.inbox.findOpKey(a, g, k)
  recordOpKey: ExternalGatewayInboxStore['recordOpKey'] = (a, g, k, m, n) =>
    this.inbox.recordOpKey(a, g, k, m, n)
  readEdgeConfig: ExternalGatewayInboxStore['readEdgeConfig'] = () => this.inbox.readEdgeConfig()
  saveEdgeConfig: ExternalGatewayInboxStore['saveEdgeConfig'] = (i) => this.inbox.saveEdgeConfig(i)
}
