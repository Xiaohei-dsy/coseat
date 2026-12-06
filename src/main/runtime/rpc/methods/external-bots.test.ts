import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetCoseatCloudAuthCacheForTests } from '../../../external-agent-gateway/coseat-cloud-auth'
import * as externalAgentGatewayService from '../../../external-agent-gateway/external-agent-gateway-service'
import type { RpcContext } from '../core'
import { EXTERNAL_BOT_METHODS } from './external-bots'

const [listMethod, createMethod, , , , removeMethod] = EXTERNAL_BOT_METHODS

const tempDirs: string[] = []
const originalSessionPath = process.env.COSEAT_CLOUD_SESSION_PATH

function makeTempSessionPath(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'coseat-external-bots-rpc-'))
  tempDirs.push(dir)
  return path.join(dir, 'cloud-session.json')
}

afterEach(() => {
  vi.restoreAllMocks()
  resetCoseatCloudAuthCacheForTests()
  if (originalSessionPath === undefined) {
    delete process.env.COSEAT_CLOUD_SESSION_PATH
  } else {
    process.env.COSEAT_CLOUD_SESSION_PATH = originalSessionPath
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('bots.external.createPairingCode auth gate', () => {
  it('blocks pairing when signed out while preserving list and remove, and permits pairing once signed in', async () => {
    const sessionPath = makeTempSessionPath()
    process.env.COSEAT_CLOUD_SESSION_PATH = sessionPath
    resetCoseatCloudAuthCacheForTests()

    const pairing = {
      code: 'ABCD-1234',
      platform: 'codex' as const,
      suggestedName: null,
      expiresAt: 1_800_000_000_000,
      installUrl: 'https://relay.coseat.chat/install/codex',
      setupPrompt: 'Pair with ABCD-1234'
    }
    const fakeGateway = {
      createPairingCode: vi.fn(async () => pairing),
      listAgents: vi.fn(async () => []),
      removeAgent: vi.fn(async () => ({ removed: true }))
    }
    vi.spyOn(externalAgentGatewayService, 'runtimeExternalAgentGateway').mockReturnValue(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: tests exercise only createPairingCode, listAgents, and removeAgent.
      fakeGateway as unknown as externalAgentGatewayService.ExternalAgentGatewayService
    )
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the RPC handlers inspect only caller and runtime.
    const context = { runtime: {}, caller: { kind: 'desktop' } } as unknown as RpcContext

    await expect(createMethod.handler({ platform: 'codex' }, context)).rejects.toThrow(
      'Sign in to Coseat to pair external assistants.'
    )
    expect(fakeGateway.createPairingCode).not.toHaveBeenCalled()

    await expect(listMethod.handler(undefined, context)).resolves.toEqual({ agents: [] })
    await expect(removeMethod.handler({ agentId: 'ext-1' }, context)).resolves.toEqual({
      removed: true
    })

    writeFileSync(
      sessionPath,
      JSON.stringify({
        apiBaseUrl: 'https://api.coseat.chat',
        plaintextRefreshToken: 'rt-test-token',
        user: {
          id: 'u-1',
          email: 'dev@coseat.chat',
          displayName: 'Dev',
          avatarUrl: null,
          role: 'user',
          status: 'active'
        },
        quota: null
      }),
      'utf8'
    )
    resetCoseatCloudAuthCacheForTests()

    await expect(createMethod.handler({ platform: 'codex' }, context)).resolves.toEqual({
      pairing
    })
    expect(fakeGateway.createPairingCode).toHaveBeenCalledOnce()
  })
})
