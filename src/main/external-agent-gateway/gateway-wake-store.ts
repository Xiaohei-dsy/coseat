import type { ExternalAgentRecord } from '../../shared/external-agents/external-agent-types'
import type { SecretStore } from '../../shared/secure-storage/secret-store'
import type SyncDatabase from '../sqlite/sync-database'
import { sealGatewaySecret, unsealGatewaySecret } from './gateway-secret-seal'
import { nullableBool, nullableInt, nullableString } from './gateway-store-schema'

export type StoredWakeCredentials = {
  agentId: string
  enabled: boolean
  url: string | null
  secret: string | null
  consecutiveFailures: number
  disabledReason: string | null
  lastWakeAt: number | null
  lastTestOk: boolean | null
}

export class ExternalGatewayWakeStore {
  constructor(
    private readonly db: SyncDatabase,
    private readonly secretStore: SecretStore | null | undefined,
    private readonly getAgent: (agentId: string) => ExternalAgentRecord | null
  ) {}

  updateWakeConfig(input: {
    agentId: string
    url: string | null
    secret?: string
    enabled?: boolean
  }): ExternalAgentRecord | null {
    if (!this.getWakeCredentials(input.agentId)) {
      return null
    }
    const nextEnabled = input.url ? (input.enabled ?? true) : false
    if (input.secret !== undefined) {
      const secretEnc =
        input.secret.length > 0 ? sealGatewaySecret(input.secret, this.secretStore) : null
      this.db
        .prepare(
          `UPDATE external_agents
           SET wake_url = ?, wake_secret_enc = ?, wake_enabled = ?,
               wake_consecutive_failures = 0, wake_disabled_reason = NULL
           WHERE id = ? AND revoked_at IS NULL`
        )
        .run(input.url, secretEnc, nextEnabled ? 1 : 0, input.agentId)
    } else {
      this.db
        .prepare(
          `UPDATE external_agents
           SET wake_url = ?, wake_enabled = ?,
               wake_consecutive_failures = 0, wake_disabled_reason = NULL
           WHERE id = ? AND revoked_at IS NULL`
        )
        .run(input.url, nextEnabled ? 1 : 0, input.agentId)
    }
    return this.getAgent(input.agentId)
  }

  getWakeCredentials(agentId: string): StoredWakeCredentials | null {
    const row = this.db
      .prepare(
        `SELECT id, wake_url, wake_secret_enc, wake_enabled, wake_consecutive_failures,
                wake_disabled_reason, wake_last_at, wake_last_test_ok
         FROM external_agents WHERE id = ? AND revoked_at IS NULL`
      )
      .get(agentId)
    if (!row) {
      return null
    }
    return {
      agentId: String(row.id),
      enabled: Number(row.wake_enabled) !== 0,
      url: nullableString(row.wake_url),
      secret: unsealGatewaySecret(nullableString(row.wake_secret_enc), this.secretStore),
      consecutiveFailures: Number(row.wake_consecutive_failures ?? 0),
      disabledReason: nullableString(row.wake_disabled_reason),
      lastWakeAt: nullableInt(row.wake_last_at),
      lastTestOk: nullableBool(row.wake_last_test_ok)
    }
  }

  recordWakeResult(input: {
    agentId: string
    ok: boolean
    isTest?: boolean
    disableReason?: string | null
    now?: number
  }): void {
    const now = input.now ?? Date.now()
    if (input.ok) {
      this.db
        .prepare(
          `UPDATE external_agents
           SET wake_consecutive_failures = 0, wake_disabled_reason = NULL, wake_last_at = ?,
               wake_last_test_ok = CASE WHEN ? THEN 1 ELSE wake_last_test_ok END
           WHERE id = ? AND revoked_at IS NULL`
        )
        .run(now, input.isTest ? 1 : 0, input.agentId)
      return
    }
    this.db
      .prepare(
        `UPDATE external_agents
         SET wake_consecutive_failures = wake_consecutive_failures + 1,
             wake_enabled = CASE WHEN ? IS NOT NULL THEN 0 ELSE wake_enabled END,
             wake_disabled_reason = coalesce(?, wake_disabled_reason),
             wake_last_at = ?,
             wake_last_test_ok = CASE WHEN ? THEN 0 ELSE wake_last_test_ok END
         WHERE id = ? AND revoked_at IS NULL`
      )
      .run(
        input.disableReason ?? null,
        input.disableReason ?? null,
        now,
        input.isTest ? 1 : 0,
        input.agentId
      )
  }
}
