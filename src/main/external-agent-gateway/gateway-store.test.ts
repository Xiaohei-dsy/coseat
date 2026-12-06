import { afterEach, describe, expect, it } from 'vitest'
import {
  ExternalAgentGatewayStore,
  hashGatewayToken,
  resolveEffectiveRelayMode
} from './gateway-store'
import { resolveManagedRelayBaseUrl } from './managed-relay-config'

describe('ExternalAgentGatewayStore security and persistence invariants', () => {
  const stores: ExternalAgentGatewayStore[] = []

  function openStore(): ExternalAgentGatewayStore {
    const store = new ExternalAgentGatewayStore(':memory:')
    stores.push(store)
    return store
  }

  afterEach(() => {
    while (stores.length > 0) {
      stores.pop()?.close()
    }
  })

  it('redeems a pairing code at most once, rejects expired codes, and stores only token hashes', () => {
    const store = openStore()
    const created = store.createPairingCode({
      platform: 'muse',
      suggestedName: 'Research Muse',
      ttlMs: 60_000,
      now: 1_000
    })

    // Expired code is rejected.
    expect(
      store.redeemPairingCode({ code: created.code, name: 'Late Muse', now: 61_000 })
    ).toBeNull()

    // First valid redemption succeeds, and owner's suggestedName takes precedence over default client name.
    const redeemed = store.redeemPairingCode({
      code: created.code.replace('-', '').toLowerCase(),
      name: 'Default Muse',
      now: 2_000
    })
    expect(redeemed).not.toBeNull()
    if (!redeemed) {
      return
    }
    expect(redeemed.agent.platform).toBe('muse')
    expect(redeemed.agent.name).toBe('Research Muse')

    // Second redemption with the same code is rejected.
    expect(
      store.redeemPairingCode({ code: created.code, name: 'Replay Muse', now: 2_500 })
    ).toBeNull()

    // Token authenticates by SHA-256 hash; raw token is never persisted in external_agents.
    expect(store.authenticateToken(redeemed.token)?.id).toBe(redeemed.agent.id)
    const hashRow = store.db
      .prepare('SELECT token_hash FROM external_agents WHERE id = ?')
      .get(redeemed.agent.id)
    expect(String(hashRow?.token_hash)).toBe(hashGatewayToken(redeemed.token))
    expect(String(hashRow?.token_hash)).not.toContain(redeemed.token)

    // Revoking immediately rejects authentication.
    expect(store.revokeAgent(redeemed.agent.id, 3_000)).toBe(true)
    expect(store.authenticateToken(redeemed.token)).toBeNull()
  })

  it('enforces opKey idempotency, inbox cursor progression, cancellation, and wake failures', () => {
    const store = openStore()
    const pairing = store.createPairingCode({ platform: 'grok', now: 1_000 })
    const redeemed = store.redeemPairingCode({ code: pairing.code, name: 'Grok Bot', now: 1_500 })
    expect(redeemed).not.toBeNull()
    if (!redeemed) {
      return
    }
    const agentId = redeemed.agent.id

    // Inbox progression and cancellation.
    const item1 = store.enqueueInboxItem({
      externalAgentId: agentId,
      groupId: 'g1',
      messageId: 'm1',
      requestId: 'req-1',
      payload: { text: 'hello' },
      now: 2_000
    })
    const item2 = store.enqueueInboxItem({
      externalAgentId: agentId,
      groupId: 'g1',
      messageId: 'm2',
      requestId: 'req-2',
      payload: { text: 'cancel me' },
      now: 2_100
    })
    store.cancelInboxRequests([item2.requestId], 2_200)

    const batch = store.readInbox(agentId, 0)
    expect(batch.items.map((item) => item.requestId)).toEqual(['req-1'])
    expect(batch.cursor).toBe(item1.seq)

    const idleBatch = store.readInbox(agentId, item2.seq)
    expect(idleBatch.items).toEqual([])
    expect(idleBatch.cursor).toBe(item2.seq)

    // Idempotent opKey persistence.
    store.recordOpKey(agentId, 'g1', 'op-123', 'msg-abc', 2_300)
    store.recordOpKey(agentId, 'g1', 'op-123', 'msg-other', 2_400)
    expect(store.findOpKey(agentId, 'g1', 'op-123')).toBe('msg-abc')

    // Wake config + circuit-breaker persistence.
    store.updateWakeConfig({
      agentId,
      url: 'https://grok.example/webhook',
      secret: 'sec-123',
      enabled: true
    })
    expect(store.getWakeCredentials(agentId)?.secret).toBe('sec-123')
    store.recordWakeResult({ agentId, ok: false, disableReason: 'HTTP 401', now: 3_000 })
    const updated = store.getAgent(agentId)
    expect(updated?.wake.enabled).toBe(false)
    expect(updated?.wake.consecutiveFailures).toBe(1)
    expect(updated?.wake.disabledReason).toBe('HTTP 401')
  })

  it('supports renaming, owner role persistence up to 500 chars, and prevents self-report overwrite', () => {
    const store = openStore()
    const presetRole = `负责后端架构审查与性能分析。${'a'.repeat(450)}`
    const pairingWithRole = store.createPairingCode({
      platform: 'codex',
      suggestedName: 'Review Codex',
      role: presetRole,
      now: 1_000
    })

    // Client self-reported description during pairing must not overwrite owner's preset role.
    const redeemedWithRole = store.redeemPairingCode({
      code: pairingWithRole.code,
      name: 'Client Name',
      description: 'Self-reported description that should be ignored',
      now: 1_500
    })
    expect(redeemedWithRole).not.toBeNull()
    if (!redeemedWithRole) {
      return
    }
    expect(redeemedWithRole.agent.name).toBe('Review Codex')
    expect(redeemedWithRole.agent.description).toBe(presetRole)
    expect(store.isOwnerManagedRole(redeemedWithRole.agent.id)).toBe(true)
    expect(store.applySelfReportedDescription(redeemedWithRole.agent.id, 'Late self-report')).toBe(
      false
    )
    expect(store.getAgent(redeemedWithRole.agent.id)?.description).toBe(presetRole)

    // Without preset role, self-reported description is accepted until owner edits it.
    const pairingPlain = store.createPairingCode({ platform: 'grok', now: 2_000 })
    const redeemedPlain = store.redeemPairingCode({
      code: pairingPlain.code,
      name: 'Grok Original',
      description: 'Initial self bio',
      now: 2_500
    })
    expect(redeemedPlain).not.toBeNull()
    if (!redeemedPlain) {
      return
    }
    expect(redeemedPlain.agent.description).toBe('Initial self bio')
    expect(store.isOwnerManagedRole(redeemedPlain.agent.id)).toBe(false)
    expect(store.applySelfReportedDescription(redeemedPlain.agent.id, 'Updated self bio')).toBe(
      true
    )
    expect(store.getAgent(redeemedPlain.agent.id)?.description).toBe('Updated self bio')

    // Owner rename + role update locks description against subsequent self-reports.
    const ownerRole = '负责竞品调研与周报整理'
    const updated = store.updateAgentProfile({
      agentId: redeemedPlain.agent.id,
      name: 'Grok Research',
      role: ownerRole
    })
    expect(updated?.name).toBe('Grok Research')
    expect(updated?.description).toBe(ownerRole)
    expect(store.isOwnerManagedRole(redeemedPlain.agent.id)).toBe(true)
    expect(store.applySelfReportedDescription(redeemedPlain.agent.id, 'Overwrite attempt')).toBe(
      false
    )
    expect(store.getAgent(redeemedPlain.agent.id)?.description).toBe(ownerRole)

    // Clearing role keeps owner lock.
    const cleared = store.updateAgentProfile({
      agentId: redeemedPlain.agent.id,
      role: '   '
    })
    expect(cleared?.description).toBeNull()
    expect(
      store.applySelfReportedDescription(redeemedPlain.agent.id, 'Overwrite after clear')
    ).toBe(false)
    expect(store.getAgent(redeemedPlain.agent.id)?.description).toBeNull()
  })

  it('infers custom mode for legacy configs, isolates managed/custom credentials, and rotates identity', () => {
    const freshStore = openStore()
    expect(resolveEffectiveRelayMode(freshStore.readEdgeConfig(), true)).toBe('managed')
    expect(resolveEffectiveRelayMode(freshStore.readEdgeConfig(), false)).toBe('local')

    // Managed URL resolver respects explicit env override and disables real URL in test env.
    expect(resolveManagedRelayBaseUrl({ VITEST: 'true' })).toBeNull()
    expect(resolveManagedRelayBaseUrl({ COSEAT_MANAGED_RELAY_URL: '' })).toBeNull()
    expect(
      resolveManagedRelayBaseUrl({ COSEAT_MANAGED_RELAY_URL: 'https://relay.example.com///' })
    ).toBe('https://relay.example.com')

    // When managed relay is enabled, desktop always resolves to managed mode so users cannot get stuck in legacy/local modes.
    const legacyStore = openStore()
    legacyStore.saveEdgeConfig({
      edgeBaseUrl: 'https://custom-worker.example.workers.dev',
      edgeWorkspaceId: 'legacy-mac',
      edgeTunnelSecret: 'legacy-secret-123'
    })
    expect(resolveEffectiveRelayMode(legacyStore.readEdgeConfig(), true)).toBe('managed')
    expect(resolveEffectiveRelayMode(legacyStore.readEdgeConfig(), false)).toBe('custom')

    // Provisioning managed identity generates high-entropy ws_ ID and >= 32-char secret.
    const identity1 = legacyStore.inbox.ensureManagedIdentity()
    expect(identity1.workspaceId).toMatch(/^ws_[A-Za-z0-9_-]{20,64}$/)
    expect(identity1.tunnelSecret.length).toBeGreaterThanOrEqual(32)
    expect(legacyStore.inbox.ensureManagedIdentity()).toEqual(identity1)

    // Switching across managed -> local -> custom preserves both custom and managed credentials.
    legacyStore.saveEdgeConfig({ relayMode: 'managed' })
    legacyStore.saveEdgeConfig({ relayMode: 'local' })
    const afterSwitch = legacyStore.readEdgeConfig()
    expect(afterSwitch.relayMode).toBe('local')
    expect(afterSwitch.edgeBaseUrl).toBe('https://custom-worker.example.workers.dev')
    expect(afterSwitch.edgeWorkspaceId).toBe('legacy-mac')
    expect(afterSwitch.edgeTunnelSecret).toBe('legacy-secret-123')
    expect(afterSwitch.managedWorkspaceId).toBe(identity1.workspaceId)
    expect(afterSwitch.managedTunnelSecret).toBe(identity1.tunnelSecret)

    // Rotating managed identity returns previous credentials and mints a fresh pair.
    const rotated = legacyStore.inbox.rotateManagedIdentity()
    expect(rotated.previous).toEqual(identity1)
    expect(rotated.current.workspaceId).toMatch(/^ws_[A-Za-z0-9_-]{20,64}$/)
    expect(rotated.current.workspaceId).not.toBe(identity1.workspaceId)
    expect(rotated.current.tunnelSecret).not.toBe(identity1.tunnelSecret)
    expect(legacyStore.readEdgeConfig().managedRelayActivated).toBe(true)
  })
})
