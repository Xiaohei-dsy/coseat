import type { ExternalRelayMode } from '../../shared/external-agents/external-agent-types'
import type { SecretStore } from '../../shared/secure-storage/secret-store'
import type SyncDatabase from '../sqlite/sync-database'
import { sealGatewaySecret, unsealGatewaySecret } from './gateway-secret-seal'
import { nullableString } from './gateway-store-schema'
import { generateManagedTunnelSecret, generateManagedWorkspaceId } from './managed-relay-config'

export type StoredInboxItem = {
  seq: number
  externalAgentId: string
  groupId: string
  threadId: string | null
  messageId: string
  requestId: string
  payload: unknown
  createdAt: number
}

export type StoredEdgeConfig = {
  relayMode: ExternalRelayMode | null
  edgeBaseUrl: string | null
  edgeWorkspaceId: string | null
  edgeTunnelSecret: string | null
  managedWorkspaceId: string | null
  managedTunnelSecret: string | null
  managedRelayActivated: boolean
  localPort: number | null
}

export type ManagedRelayIdentity = {
  workspaceId: string
  tunnelSecret: string
}

export function resolveEffectiveRelayMode(
  config: StoredEdgeConfig,
  managedRelayAvailable: boolean
): ExternalRelayMode {
  if (managedRelayAvailable) {
    return 'managed'
  }
  if (config.relayMode) {
    return config.relayMode
  }
  if (config.edgeBaseUrl && config.edgeWorkspaceId && config.edgeTunnelSecret) {
    return 'custom'
  }
  return 'local'
}

export class ExternalGatewayInboxStore {
  constructor(
    private readonly db: SyncDatabase,
    private readonly secretStore?: SecretStore | null
  ) {}

  enqueueInboxItem(input: {
    externalAgentId: string
    groupId: string
    threadId?: string | null
    messageId: string
    requestId: string
    payload: unknown
    now?: number
  }): StoredInboxItem {
    const now = input.now ?? Date.now()
    const payloadJson = JSON.stringify(input.payload)
    const result = this.db
      .prepare(
        `INSERT INTO external_inbox_items(
          external_agent_id, group_id, thread_id, message_id, request_id, payload_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.externalAgentId,
        input.groupId,
        input.threadId ?? null,
        input.messageId,
        input.requestId,
        payloadJson,
        now
      )
    return {
      seq: Number(result.lastInsertRowid),
      externalAgentId: input.externalAgentId,
      groupId: input.groupId,
      threadId: input.threadId ?? null,
      messageId: input.messageId,
      requestId: input.requestId,
      payload: input.payload,
      createdAt: now
    }
  }

  readInbox(
    agentId: string,
    sinceSeq = 0,
    limit = 50
  ): { items: StoredInboxItem[]; cursor: number } {
    const rows = this.db
      .prepare(
        `SELECT seq, external_agent_id, group_id, thread_id, message_id, request_id, payload_json, created_at
         FROM external_inbox_items
         WHERE external_agent_id = ? AND seq > ? AND cancelled_at IS NULL
         ORDER BY seq ASC LIMIT ?`
      )
      .all(agentId, sinceSeq, limit)
    const items = rows.map((row) => ({
      seq: Number(row.seq),
      externalAgentId: String(row.external_agent_id),
      groupId: String(row.group_id),
      threadId: nullableString(row.thread_id),
      messageId: String(row.message_id),
      requestId: String(row.request_id),
      payload: JSON.parse(String(row.payload_json)),
      createdAt: Number(row.created_at)
    }))
    const maxRow = this.db
      .prepare(
        'SELECT coalesce(max(seq), 0) AS max_seq FROM external_inbox_items WHERE external_agent_id = ?'
      )
      .get(agentId)
    const latestSeq = Number(maxRow?.max_seq ?? 0)
    const lastItem = items.at(-1)
    const cursor = lastItem ? lastItem.seq : Math.max(sinceSeq, latestSeq)
    return { items, cursor }
  }

  cancelInboxRequests(requestIds: readonly string[], now = Date.now()): void {
    const stmt = this.db.prepare(
      'UPDATE external_inbox_items SET cancelled_at = ? WHERE request_id = ? AND cancelled_at IS NULL'
    )
    for (const requestId of requestIds) {
      stmt.run(now, requestId)
    }
  }

  findOpKey(agentId: string, groupId: string, opKey: string): string | null {
    const row = this.db
      .prepare(
        'SELECT message_id FROM external_op_keys WHERE external_agent_id = ? AND group_id = ? AND op_key = ?'
      )
      .get(agentId, groupId, opKey)
    return row ? String(row.message_id) : null
  }

  recordOpKey(
    agentId: string,
    groupId: string,
    opKey: string,
    messageId: string,
    now = Date.now()
  ): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO external_op_keys(external_agent_id, group_id, op_key, message_id, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(agentId, groupId, opKey, messageId, now)
  }

  private readJson(key: string): unknown {
    const row = this.db.prepare('SELECT value_json FROM gateway_config WHERE key = ?').get(key)
    return row ? JSON.parse(String(row.value_json)) : null
  }

  private writeJson(key: string, value: unknown): void {
    if (value === null) {
      this.db.prepare('DELETE FROM gateway_config WHERE key = ?').run(key)
      return
    }
    this.db
      .prepare(
        'INSERT INTO gateway_config(key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json'
      )
      .run(key, JSON.stringify(value))
  }

  readEdgeConfig(): StoredEdgeConfig {
    const readStr = (key: string): string | null => {
      const parsed = this.readJson(key)
      return typeof parsed === 'string' ? parsed : null
    }
    const rawMode = readStr('relayMode')
    const relayMode: ExternalRelayMode | null =
      rawMode === 'managed' || rawMode === 'custom' || rawMode === 'local' ? rawMode : null
    const rawPort = this.readJson('localPort')
    const localPort = typeof rawPort === 'number' && Number.isInteger(rawPort) ? rawPort : null
    return {
      relayMode,
      edgeBaseUrl: readStr('edgeBaseUrl'),
      edgeWorkspaceId: readStr('edgeWorkspaceId'),
      edgeTunnelSecret: unsealGatewaySecret(readStr('edgeTunnelSecretEnc'), this.secretStore),
      managedWorkspaceId: readStr('managedWorkspaceId'),
      managedTunnelSecret: unsealGatewaySecret(readStr('managedTunnelSecretEnc'), this.secretStore),
      managedRelayActivated: this.readJson('managedRelayActivated') === true,
      localPort
    }
  }

  saveEdgeConfig(input: {
    relayMode?: ExternalRelayMode
    edgeBaseUrl?: string | null
    edgeWorkspaceId?: string | null
    edgeTunnelSecret?: string | null
  }): StoredEdgeConfig {
    if (input.relayMode !== undefined) {
      this.writeJson('relayMode', input.relayMode)
    }
    if (input.edgeBaseUrl !== undefined) {
      this.writeJson('edgeBaseUrl', input.edgeBaseUrl)
    }
    if (input.edgeWorkspaceId !== undefined) {
      this.writeJson('edgeWorkspaceId', input.edgeWorkspaceId)
    }
    if (input.edgeTunnelSecret !== undefined) {
      this.writeJson(
        'edgeTunnelSecretEnc',
        input.edgeTunnelSecret ? sealGatewaySecret(input.edgeTunnelSecret, this.secretStore) : null
      )
    }
    return this.readEdgeConfig()
  }

  ensureManagedIdentity(): ManagedRelayIdentity {
    const current = this.readEdgeConfig()
    if (current.managedWorkspaceId && current.managedTunnelSecret) {
      return {
        workspaceId: current.managedWorkspaceId,
        tunnelSecret: current.managedTunnelSecret
      }
    }
    const workspaceId = generateManagedWorkspaceId()
    const tunnelSecret = generateManagedTunnelSecret()
    this.writeJson('managedWorkspaceId', workspaceId)
    this.writeJson('managedTunnelSecretEnc', sealGatewaySecret(tunnelSecret, this.secretStore))
    return { workspaceId, tunnelSecret }
  }

  rotateManagedIdentity(): {
    previous: ManagedRelayIdentity | null
    current: ManagedRelayIdentity
  } {
    const prevConfig = this.readEdgeConfig()
    const previous =
      prevConfig.managedWorkspaceId && prevConfig.managedTunnelSecret
        ? {
            workspaceId: prevConfig.managedWorkspaceId,
            tunnelSecret: prevConfig.managedTunnelSecret
          }
        : null
    const workspaceId = generateManagedWorkspaceId()
    const tunnelSecret = generateManagedTunnelSecret()
    this.writeJson('managedWorkspaceId', workspaceId)
    this.writeJson('managedTunnelSecretEnc', sealGatewaySecret(tunnelSecret, this.secretStore))
    this.writeJson('managedRelayActivated', true)
    return { previous, current: { workspaceId, tunnelSecret } }
  }

  setManagedRelayActivated(activated: boolean): void {
    this.writeJson('managedRelayActivated', activated)
  }
}
