import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CLOUD_TOKEN_HEADER } from './cloud-jwt-verify'
import { EdgeSseHub, MAX_SSE_PER_AGENT, sha256Hex } from './edge-sse-hub'
import worker from './index'
import { STORAGE_OWNER_USER_ID_KEY } from './relay-auth-policy'
import {
  MAX_PROXY_BODY_BYTES,
  PUBLIC_RATE_LIMIT_MAX_REQUESTS,
  WorkspaceRelayDO,
  resolveRelayMode,
  type Env
} from './workspace-relay-do'

function signTestHs256Jwt(
  payload: Record<string, unknown>,
  secret: string,
  header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }
): string {
  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url')
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sigB64 = createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url')
  return `${headerB64}.${payloadB64}.${sigB64}`
}

type Listener = (event: { data?: unknown }) => void

class FakeWorkerSocket {
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3

  readyState = FakeWorkerSocket.OPEN
  sent: string[] = []
  closedCode: number | null = null
  closedReason: string | null = null
  onSend: ((data: string) => void) | null = null
  private listeners = new Map<string, Set<Listener>>()

  accept(): void {
    this.readyState = FakeWorkerSocket.OPEN
  }

  send(data: string): void {
    this.sent.push(data)
    this.onSend?.(data)
  }

  close(code = 1000, reason = ''): void {
    if (this.readyState >= FakeWorkerSocket.CLOSING) {
      return
    }
    this.readyState = FakeWorkerSocket.CLOSED
    this.closedCode = code
    this.closedReason = reason
    this.emit('close', {})
  }

  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>()
    this.listeners.set(type, set)
    set.add(listener)
  }

  emit(type: string, event: { data?: unknown }): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event)
    }
  }
}

function createFakeDoState(): DurableObjectState {
  const map = new Map<string, unknown>()
  const hibernated: { ws: FakeWorkerSocket; tags: string[] }[] = []
  const storage = {
    get: async <T>(key: string): Promise<T | undefined> =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test storage returns exact values stored for each key
      map.get(key) as T | undefined,
    put: async (key: string, value: unknown): Promise<void> => {
      map.set(key, value)
    },
    delete: async (keyOrKeys: string | string[]): Promise<boolean | number> => {
      if (Array.isArray(keyOrKeys)) {
        let deleted = 0
        for (const k of keyOrKeys) {
          if (map.delete(k)) {
            deleted += 1
          }
        }
        return deleted
      }
      return map.delete(keyOrKeys)
    }
  }
  const acceptWebSocket = (ws: FakeWorkerSocket, tags: string[] = []): void => {
    ws.accept()
    hibernated.push({ ws, tags })
  }
  const getWebSockets = (tag?: string): FakeWorkerSocket[] =>
    hibernated
      .filter((entry) => entry.ws.readyState === FakeWorkerSocket.OPEN)
      .filter((entry) => !tag || entry.tags.includes(tag))
      .map((entry) => entry.ws)
  const setWebSocketAutoResponse = (): void => undefined
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: WorkspaceRelayDO only accesses state.storage and hibernation WS methods in unit tests
  return {
    storage,
    acceptWebSocket,
    getWebSockets,
    setWebSocketAutoResponse
  } as unknown as DurableObjectState
}

function makeTestEnv(overrides: Partial<Pick<Env, 'RELAY_MODE' | 'TUNNEL_SECRET'>> = {}): Env {
  return {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: WorkspaceRelayDO does not dereference WORKSPACE_RELAY namespace directly
    WORKSPACE_RELAY: {} as DurableObjectNamespace,
    ...overrides
  }
}

const VALID_WS_ID = 'ws_AbCdEfGhIjKlMnOpQrStUvWx'
const OWNER_SECRET = 'sec_owner_0123456789abcdefghijklmnopqrstuvwxyz'
const ATTACKER_SECRET = 'sec_other_9876543210zyxwvutsrqponmlkjihgfedcba'

describe('WorkspaceRelayDO security boundaries', () => {
  const createdPairs: [FakeWorkerSocket, FakeWorkerSocket][] = []
  const origWebSocketPair = Reflect.get(globalThis, 'WebSocketPair')
  const origResponse = globalThis.Response

  beforeEach(() => {
    createdPairs.length = 0
    Reflect.set(
      globalThis,
      'WebSocketPair',
      class {
        0: FakeWorkerSocket
        1: FakeWorkerSocket
        constructor() {
          const client = new FakeWorkerSocket()
          const server = new FakeWorkerSocket()
          this[0] = client
          this[1] = server
          createdPairs.push([client, server])
        }
      }
    )
    // Node's Response rejects status 101; allow Cloudflare Workers 101 WebSocket upgrade responses in test.
    class WorkersCompatibleResponse extends origResponse {
      readonly webSocket?: unknown
      constructor(body?: BodyInit | null, init?: ResponseInit & { webSocket?: unknown }) {
        if (init?.status === 101) {
          super(null, { status: 200 })
          Object.defineProperty(this, 'status', { value: 101 })
          this.webSocket = init.webSocket
          return
        }
        super(body, init)
      }
    }
    Reflect.set(globalThis, 'Response', WorkersCompatibleResponse)
  })

  afterEach(() => {
    Reflect.set(globalThis, 'WebSocketPair', origWebSocketPair)
    Reflect.set(globalThis, 'Response', origResponse)
  })

  it('fails closed when neither RELAY_MODE=managed nor TUNNEL_SECRET is configured', async () => {
    expect(resolveRelayMode({})).toBe('unconfigured')
    const relay = new WorkspaceRelayDO(createFakeDoState(), makeTestEnv())
    const res = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket' }
      })
    )
    expect(res.status).toBe(503)
  })

  it('rejects weak workspace IDs, query secrets, and short secrets in managed mode', async () => {
    const relay = new WorkspaceRelayDO(createFakeDoState(), makeTestEnv({ RELAY_MODE: 'managed' }))

    const badId = await relay.fetch(
      new Request('https://relay.example/tunnel/my-workspace', {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(badId.status).toBe(400)

    const querySecretOnly = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}?secret=${OWNER_SECRET}`, {
        headers: { Upgrade: 'websocket' }
      })
    )
    expect(querySecretOnly.status).toBe(401)

    const shortSecret = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: 'Bearer too-short' }
      })
    )
    expect(shortSecret.status).toBe(400)
  })

  it('binds owner secret on first claim and rejects hijackers without disconnecting active tunnel', async () => {
    const relay = new WorkspaceRelayDO(createFakeDoState(), makeTestEnv({ RELAY_MODE: 'managed' }))

    const first = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(first.status).toBe(101)
    expect(createdPairs).toHaveLength(1)
    const ownerServerSocket = createdPairs[0][1]

    const hijack = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${ATTACKER_SECRET}` }
      })
    )
    expect(hijack.status).toBe(401)
    expect(ownerServerSocket.readyState).toBe(FakeWorkerSocket.OPEN)
    expect(createdPairs).toHaveLength(1)

    const reconnect = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(reconnect.status).toBe(101)
    expect(ownerServerSocket.readyState).toBe(FakeWorkerSocket.CLOSED)
  })

  it('tombstones revoked managed workspaces with 410 Gone', async () => {
    const relay = new WorkspaceRelayDO(createFakeDoState(), makeTestEnv({ RELAY_MODE: 'managed' }))

    const claimed = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(claimed.status).toBe(101)
    const activeSocket = createdPairs[0][1]

    const wrongRevoke = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ATTACKER_SECRET}` }
      })
    )
    expect(wrongRevoke.status).toBe(401)
    expect(activeSocket.readyState).toBe(FakeWorkerSocket.OPEN)

    const revoked = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(revoked.status).toBe(200)
    expect(activeSocket.readyState).toBe(FakeWorkerSocket.CLOSED)

    const reclaim = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(reclaim.status).toBe(410)

    const externalCall = await relay.fetch(
      new Request(`https://relay.example/w/${VALID_WS_ID}/install/grok.md`)
    )
    expect(externalCall.status).toBe(410)
  })

  it('enforces 5 MiB payload limit, public rate limit, and SSE concurrency caps', async () => {
    const state = createFakeDoState()
    const relay = new WorkspaceRelayDO(state, makeTestEnv({ RELAY_MODE: 'managed' }))
    const token = 'coseat_ext_test_token'
    await state.storage.put('active_tokens', [
      { agentId: 'ext-1', tokenHash: await sha256Hex(token) }
    ])

    const oversized = await relay.fetch(
      new Request(`https://relay.example/w/${VALID_WS_ID}/api/v1/groups/g1/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Length': String(MAX_PROXY_BODY_BYTES + 1)
        },
        body: 'x'
      })
    )
    expect(oversized.status).toBe(413)

    let rateLimitedStatus = 0
    for (let i = 0; i <= PUBLIC_RATE_LIMIT_MAX_REQUESTS; i += 1) {
      const res = await relay.fetch(
        new Request(`https://relay.example/w/${VALID_WS_ID}/install/grok.md`)
      )
      rateLimitedStatus = res.status
    }
    expect(rateLimitedStatus).toBe(429)

    const hub = new EdgeSseHub()
    const controllers: AbortController[] = []
    for (let i = 0; i < MAX_SSE_PER_AGENT; i += 1) {
      const ac = new AbortController()
      controllers.push(ac)
      const res = hub.attach('ext-1', ac.signal, () => undefined)
      expect(res.status).toBe(200)
    }
    const overflow = hub.attach('ext-1', new AbortController().signal, () => undefined)
    expect(overflow.status).toBe(429)
    for (const ac of controllers) {
      ac.abort()
    }
  })

  it('preserves single-tenant legacy query secret authentication', async () => {
    const relay = new WorkspaceRelayDO(
      createFakeDoState(),
      makeTestEnv({ TUNNEL_SECRET: 'legacy-shared-secret' })
    )

    const bad = await relay.fetch(
      new Request('https://relay.example/tunnel/my-workspace?secret=wrong', {
        headers: { Upgrade: 'websocket' }
      })
    )
    expect(bad.status).toBe(401)

    const ok = await relay.fetch(
      new Request('https://relay.example/tunnel/my-workspace?secret=legacy-shared-secret', {
        headers: { Upgrade: 'websocket' }
      })
    )
    expect(ok.status).toBe(101)
  })

  it('recovers hibernated desktop sockets across Durable Object re-instantiation', async () => {
    const sharedState = createFakeDoState()
    const env = makeTestEnv({ RELAY_MODE: 'managed' })
    const relayBeforeHibernation = new WorkspaceRelayDO(sharedState, env)

    const claimed = await relayBeforeHibernation.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(claimed.status).toBe(101)
    const serverSocket = createdPairs[0][1]

    // Simulate DO waking up from hibernation into a brand-new class instance with empty in-memory state.
    const relayAfterWake = new WorkspaceRelayDO(sharedState, env)
    const proxyFramePromise = new Promise<{ id: string }>((resolve) => {
      serverSocket.onSend = (raw) => {
        const parsed = JSON.parse(raw)
        if (parsed.type === 'proxy.request') {
          resolve(parsed)
        }
      }
    })
    const proxyPromise = relayAfterWake.fetch(
      new Request(`https://relay.example/w/${VALID_WS_ID}/install/grok.md`)
    )

    const proxyFrame = await proxyFramePromise
    expect(proxyFrame.id).toBeTruthy()

    // Deliver desktop response through Hibernation webSocketMessage handler.
    await relayAfterWake.webSocketMessage(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: FakeWorkerSocket stands in for Workers WebSocket in test
      serverSocket as unknown as WebSocket,
      JSON.stringify({
        type: 'proxy.response',
        id: proxyFrame.id,
        status: 200,
        headers: { 'content-type': 'text/markdown; charset=utf-8' },
        body: '# Recovered after hibernation'
      })
    )

    const proxiedResponse = await proxyPromise
    expect(proxiedResponse.status).toBe(200)
    expect(await proxiedResponse.text()).toBe('# Recovered after hibernation')
  })

  it('rejects unauthenticated or invalid Cloud JWTs at Worker entry before instantiating any DO', async () => {
    const jwtSecret = 'test-shared-cloud-jwt-secret-0123456789'
    let doLookupCount = 0
    const env: Env = {
      RELAY_MODE: 'managed',
      CLOUD_AUTH_JWT_SECRET: jwtSecret,
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: stub DurableObjectNamespace counts lookups to prove zero DO instantiation
      WORKSPACE_RELAY: {
        idFromName: () => {
          doLookupCount += 1
          throw new Error('Unexpected Durable Object idFromName lookup')
        },
        get: () => {
          doLookupCount += 1
          throw new Error('Unexpected Durable Object get lookup')
        }
      } as unknown as DurableObjectNamespace
    }

    const missing = await worker.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      }),
      env
    )
    expect(missing.status).toBe(401)
    expect(await missing.json()).toMatchObject({ code: 'cloud_auth_required' })

    const wrongSigJwt = signTestHs256Jwt(
      { sub: 'user-a', exp: Math.floor(Date.now() / 1000) + 600 },
      'wrong-secret'
    )
    const wrongSig = await worker.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: {
          Upgrade: 'websocket',
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: wrongSigJwt
        }
      }),
      env
    )
    expect(wrongSig.status).toBe(401)
    expect(await wrongSig.json()).toMatchObject({ code: 'cloud_auth_invalid' })

    const expiredJwt = signTestHs256Jwt(
      { sub: 'user-a', exp: Math.floor(Date.now() / 1000) - 10 },
      jwtSecret
    )
    const expiredDelete = await worker.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: expiredJwt
        }
      }),
      env
    )
    expect(expiredDelete.status).toBe(401)
    expect(await expiredDelete.json()).toMatchObject({ code: 'cloud_auth_invalid' })

    const algNoneJwt = signTestHs256Jwt(
      { sub: 'user-a', exp: Math.floor(Date.now() / 1000) + 600 },
      jwtSecret,
      { alg: 'none', typ: 'JWT' }
    )
    const algNone = await worker.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: {
          Upgrade: 'websocket',
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: algNoneJwt
        }
      }),
      env
    )
    expect(algNone.status).toBe(401)
    expect(doLookupCount).toBe(0)
  })

  it('binds workspace owner_user_id on claim, backfills legacy workspaces, and blocks cross-account access', async () => {
    const jwtSecret = 'test-shared-cloud-jwt-secret-0123456789'
    const nowSec = Math.floor(Date.now() / 1000)
    const userAJwt = signTestHs256Jwt(
      { sub: 'user-a', sid: 'sess-1', role: 'user', iat: nowSec, exp: nowSec + 600 },
      jwtSecret
    )
    const userBJwt = signTestHs256Jwt(
      { sub: 'user-b', sid: 'sess-2', role: 'user', iat: nowSec, exp: nowSec + 600 },
      jwtSecret
    )

    // 1) Claim with JWT binds owner_user_id and blocks cross-account reconnect/revoke with 403.
    const state = createFakeDoState()
    const env = makeTestEnv({ RELAY_MODE: 'managed', CLOUD_AUTH_JWT_SECRET: jwtSecret })
    const relay = new WorkspaceRelayDO(state, env)

    const claimed = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: {
          Upgrade: 'websocket',
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: userAJwt
        }
      })
    )
    expect(claimed.status).toBe(101)
    expect(await state.storage.get<string>(STORAGE_OWNER_USER_ID_KEY)).toBe('user-a')

    const crossAccountConnect = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: {
          Upgrade: 'websocket',
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: userBJwt
        }
      })
    )
    expect(crossAccountConnect.status).toBe(403)
    expect(await crossAccountConnect.json()).toMatchObject({ code: 'cloud_account_mismatch' })

    const crossAccountRevoke = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: userBJwt
        }
      })
    )
    expect(crossAccountRevoke.status).toBe(403)

    const ownerRevoke = await relay.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: userAJwt
        }
      })
    )
    expect(ownerRevoke.status).toBe(200)

    // 2) Legacy workspace claimed without CLOUD_AUTH_JWT_SECRET backfills owner_user_id on next reconnect.
    const legacyState = createFakeDoState()
    const legacyRelayNoJwt = new WorkspaceRelayDO(
      legacyState,
      makeTestEnv({ RELAY_MODE: 'managed' })
    )
    const legacyClaim = await legacyRelayNoJwt.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: { Upgrade: 'websocket', Authorization: `Bearer ${OWNER_SECRET}` }
      })
    )
    expect(legacyClaim.status).toBe(101)
    expect(await legacyState.storage.get<string>(STORAGE_OWNER_USER_ID_KEY)).toBeUndefined()

    const legacyRelayWithJwt = new WorkspaceRelayDO(legacyState, env)
    const backfilled = await legacyRelayWithJwt.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: {
          Upgrade: 'websocket',
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: userAJwt
        }
      })
    )
    expect(backfilled.status).toBe(101)
    expect(await legacyState.storage.get<string>(STORAGE_OWNER_USER_ID_KEY)).toBe('user-a')

    const blockedAfterBackfill = await legacyRelayWithJwt.fetch(
      new Request(`https://relay.example/tunnel/${VALID_WS_ID}`, {
        headers: {
          Upgrade: 'websocket',
          Authorization: `Bearer ${OWNER_SECRET}`,
          [CLOUD_TOKEN_HEADER]: userBJwt
        }
      })
    )
    expect(blockedAfterBackfill.status).toBe(403)
  })
})
