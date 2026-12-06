import http from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { WebSocketServer } from 'ws'
import * as z from 'zod'
import type { ExternalGroupRuntimeHandle } from './external-group-reply-commit'
import { BotGroupStore } from '../bots/bot-group-store'
import SyncDatabase from '../sqlite/sync-database'
import { ExternalEdgeTunnelClient } from './edge-tunnel-client'
import { COSEAT_CLOUD_TOKEN_HEADER } from './edge-tunnel-protocol'
import { ExternalGroupBridge } from './external-group-bridge'
import { ExternalGatewayHttpServer } from './gateway-http-server'
import { ExternalAgentGatewayStore } from './gateway-store'
import { revokeManagedWorkspace } from './managed-relay-config'
import { ExternalWakeDispatcher } from './wake-dispatcher'

const FrameSchema = z.record(z.string(), z.unknown())

function wsPortOf(wss: WebSocketServer): number {
  const addr = wss.address()
  if (!addr || typeof addr === 'string') {
    throw new Error('WebSocketServer did not bind a TCP port')
  }
  return addr.port
}

describe('ExternalEdgeTunnelClient proxy and offline replay', () => {
  const cleanups: (() => Promise<void> | void)[] = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.()
    }
  })

  it('syncs metadata, proxies edge requests to local HTTP gateway, and acknowledges replayed offline events', async () => {
    const store = new ExternalAgentGatewayStore(':memory:')
    const groupDb = new SyncDatabase(':memory:')
    const groupStore = new BotGroupStore(groupDb)
    cleanups.push(() => {
      store.close()
      groupDb.close()
    })

    const groups: ExternalGroupRuntimeHandle = {
      store: groupStore,
      queues: new Map<string, Promise<void>>(),
      changed: () => undefined,
      markUnread: () => undefined,
      handOffMentions: async () => ({ wokenMessages: [], capped: false })
    }

    const wakeDispatcher = new ExternalWakeDispatcher(store, fetch)
    let httpServer!: ExternalGatewayHttpServer
    const bridge = new ExternalGroupBridge(
      store,
      () => groups,
      wakeDispatcher,
      (item) => httpServer.notifyInboxItem(item),
      () => undefined,
      () => undefined
    )
    httpServer = new ExternalGatewayHttpServer(
      store,
      bridge,
      wakeDispatcher,
      () => httpServer.baseUrl(),
      () => undefined
    )
    const localBaseUrl = await httpServer.start(0)
    cleanups.push(async () => {
      bridge.dispose()
      await httpServer.stop()
    })

    const pairing = store.createPairingCode({ platform: 'grok' })
    const redeemed = store.redeemPairingCode({ code: pairing.code, name: 'Grok Bot' })
    expect(redeemed).not.toBeNull()
    if (!redeemed) {
      return
    }

    const receivedFromDesktop: Record<string, unknown>[] = []
    const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' })
    await new Promise<void>((resolve) => wss.once('listening', () => resolve()))
    const wsPort = wsPortOf(wss)
    cleanups.push(() => new Promise<void>((resolve) => wss.close(() => resolve())))

    const donePromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Tunnel test timed out')), 5000)
      wss.on('connection', (socket) => {
        socket.on('message', (data) => {
          const msg = FrameSchema.parse(JSON.parse(data.toString('utf8')))
          receivedFromDesktop.push(msg)
          if (msg.type === 'sync.metadata') {
            socket.send(
              JSON.stringify({
                type: 'sse.presence',
                connectedAgentIds: [redeemed.agent.id]
              })
            )
            socket.send(
              JSON.stringify({
                type: 'proxy.request',
                id: 'px-1',
                method: 'GET',
                path: '/api/v1/inbox',
                headers: { authorization: `Bearer ${redeemed.token}` }
              })
            )
            socket.send(
              JSON.stringify({
                type: 'proxy.request',
                id: 'px-sse',
                method: 'GET',
                path: '/api/v1/events',
                headers: { authorization: `Bearer ${redeemed.token}` }
              })
            )
            socket.send(
              JSON.stringify({
                type: 'buffered.replay',
                events: [
                  {
                    id: 'buf-1',
                    method: 'PUT',
                    path: '/api/v1/checkin',
                    headers: {
                      authorization: `Bearer ${redeemed.token}`,
                      'content-type': 'application/json'
                    },
                    body: JSON.stringify({ every: 15 })
                  }
                ]
              })
            )
          }
          if (
            receivedFromDesktop.some((m) => m.type === 'proxy.response' && m.id === 'px-1') &&
            receivedFromDesktop.some((m) => m.type === 'proxy.response' && m.id === 'px-sse') &&
            receivedFromDesktop.some((m) => m.type === 'buffered.ack')
          ) {
            clearTimeout(timeout)
            resolve()
          }
        })
      })
    })

    store.saveEdgeConfig({
      edgeBaseUrl: `http://127.0.0.1:${wsPort}`,
      edgeWorkspaceId: 'test-ws',
      edgeTunnelSecret: 'sec-xyz'
    })
    const client = new ExternalEdgeTunnelClient(
      store,
      () => localBaseUrl,
      () => undefined
    )
    cleanups.push(() => client.dispose())
    client.reconfigure()

    await donePromise
    expect(client.getStatus().state).toBe('connected')
    expect(client.connectedAgentIds().has(redeemed.agent.id)).toBe(true)

    const proxyRes = receivedFromDesktop.find((m) => m.type === 'proxy.response' && m.id === 'px-1')
    expect(proxyRes?.status).toBe(200)
    expect(String(proxyRes?.body)).toContain('"idle":true')

    const sseProxyRes = receivedFromDesktop.find(
      (m) => m.type === 'proxy.response' && m.id === 'px-sse'
    )
    expect(sseProxyRes?.status).toBe(501)

    const stopReceived = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('stop.push not received')), 2000)
      for (const sock of wss.clients) {
        sock.on('message', (data) => {
          const parsed = FrameSchema.parse(JSON.parse(data.toString('utf8')))
          if (parsed.type === 'stop.push') {
            clearTimeout(timeout)
            resolve(parsed)
          }
        })
      }
    })
    client.pushStop([redeemed.agent.id], 'grp-1', ['req-1'])
    const stopFrame = await stopReceived
    expect(stopFrame).toMatchObject({
      type: 'stop.push',
      agentIds: [redeemed.agent.id],
      groupId: 'grp-1',
      requestIds: ['req-1']
    })

    const ack = receivedFromDesktop.find((m) => m.type === 'buffered.ack')
    expect(ack?.ids).toEqual(['buf-1'])
    expect(store.getAgent(redeemed.agent.id)?.checkinEveryMinutes).toBe(15)

    client.dispose()
    expect(client.connectedAgentIds().size).toBe(0)
  })

  it('authenticates managed tunnels via Authorization header without query secret and stops on 401/410', async () => {
    const store = new ExternalAgentGatewayStore(':memory:')
    cleanups.push(() => store.close())

    let capturedAuthHeader: string | undefined
    let capturedUrl: string | undefined
    const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' })
    await new Promise<void>((resolve) => wss.once('listening', () => resolve()))
    const wsPort = wsPortOf(wss)
    cleanups.push(() => new Promise<void>((resolve) => wss.close(() => resolve())))

    const connected = new Promise<void>((resolve) => {
      wss.on('connection', (_socket, req) => {
        capturedAuthHeader = req.headers.authorization
        capturedUrl = req.url
        resolve()
      })
    })

    const managedClient = new ExternalEdgeTunnelClient(
      store,
      () => 'http://127.0.0.1:1',
      () => undefined,
      () => ({
        mode: 'managed',
        edgeBaseUrl: `http://127.0.0.1:${wsPort}`,
        workspaceId: 'ws_AbCdEfGhIjKlMnOpQrStUvWx',
        secret: 'sec_0123456789abcdefghijklmnopqrstuvwxyz'
      })
    )
    cleanups.push(() => managedClient.dispose())
    managedClient.reconfigure()

    await connected
    expect(capturedAuthHeader).toBe('Bearer sec_0123456789abcdefghijklmnopqrstuvwxyz')
    expect(capturedUrl).toBe('/tunnel/ws_AbCdEfGhIjKlMnOpQrStUvWx')
    expect(capturedUrl).not.toContain('secret=')

    // Server rejecting upgrade with HTTP 401 records actionable error and transitions to disabled (no reconnect storm).
    let rejectStatus = 401
    let rejectAttempts = 0
    const rejectServer = http.createServer((_req, res) => {
      rejectAttempts += 1
      res.writeHead(rejectStatus, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: rejectStatus === 401 ? 'Bad secret' : 'Workspace revoked' }))
    })
    await new Promise<void>((resolve) => rejectServer.listen(0, '127.0.0.1', () => resolve()))
    const addr = rejectServer.address()
    if (!addr || typeof addr === 'string') {
      throw new Error('Reject server did not bind')
    }
    cleanups.push(() => new Promise<void>((resolve) => rejectServer.close(() => resolve())))

    let lastStatusChange = Promise.resolve()
    let notifyResolve!: () => void
    const resetWait = () => {
      lastStatusChange = new Promise<void>((resolve) => {
        notifyResolve = resolve
      })
    }
    resetWait()

    const failingClient = new ExternalEdgeTunnelClient(
      store,
      () => 'http://127.0.0.1:1',
      () => {
        if (failingClient.getStatus().lastError) {
          notifyResolve()
        }
      },
      () => ({
        mode: 'managed',
        edgeBaseUrl: `http://127.0.0.1:${addr.port}`,
        workspaceId: 'ws_AbCdEfGhIjKlMnOpQrStUvWx',
        secret: 'sec_wrong_0123456789abcdefghijklmnopqr'
      })
    )
    cleanups.push(() => failingClient.dispose())
    failingClient.reconfigure()

    await lastStatusChange
    expect(failingClient.getStatus().state).toBe('disabled')
    expect(failingClient.getStatus().lastError).toContain('HTTP 401')
    expect(failingClient.getStatus().lastError).toContain('Bad secret')
    expect(rejectAttempts).toBe(1)

    // HTTP 410 revoked workspace also halts reconnect with actionable message.
    rejectStatus = 410
    resetWait()
    failingClient.reconfigure()
    await lastStatusChange
    expect(failingClient.getStatus().state).toBe('disabled')
    expect(failingClient.getStatus().lastError).toContain('HTTP 410')
    expect(failingClient.getStatus().lastError).toContain('Workspace revoked')
  })

  it('attaches X-Coseat-Cloud-Token only on managed tunnels/revocations and refreshes once on cloud 401', async () => {
    const store = new ExternalAgentGatewayStore(':memory:')
    cleanups.push(() => store.close())

    // 1) Custom self-hosted relay must NEVER receive X-Coseat-Cloud-Token.
    let customCloudHeader: string | string[] | undefined
    const customWss = new WebSocketServer({ port: 0, host: '127.0.0.1' })
    await new Promise<void>((resolve) => customWss.once('listening', () => resolve()))
    const customPort = wsPortOf(customWss)
    cleanups.push(() => new Promise<void>((resolve) => customWss.close(() => resolve())))

    const customConnected = new Promise<void>((resolve) => {
      customWss.on('connection', (_socket, req) => {
        customCloudHeader = req.headers[COSEAT_CLOUD_TOKEN_HEADER.toLowerCase()]
        resolve()
      })
    })
    const customClient = new ExternalEdgeTunnelClient(
      store,
      () => 'http://127.0.0.1:1',
      () => undefined,
      () => ({
        mode: 'custom',
        edgeBaseUrl: `http://127.0.0.1:${customPort}`,
        workspaceId: 'my-self-hosted',
        secret: 'custom-secret'
      }),
      async () => 'secret-coseat-cloud-jwt'
    )
    cleanups.push(() => customClient.dispose())
    customClient.reconfigure()
    await customConnected
    expect(customCloudHeader).toBeUndefined()

    // 2) Managed relay receives X-Coseat-Cloud-Token; on 401 cloud_auth_invalid it refreshes once and succeeds.
    const seenTokens: (string | undefined)[] = []
    const httpServer = http.createServer((_req, res) => {
      res.writeHead(404)
      res.end()
    })
    const managedWss = new WebSocketServer({ noServer: true })
    httpServer.on('upgrade', (req, socket, head) => {
      const token = req.headers[COSEAT_CLOUD_TOKEN_HEADER.toLowerCase()]
      const tokenStr = typeof token === 'string' ? token : undefined
      seenTokens.push(tokenStr)
      if (tokenStr !== 'fresh-cloud-jwt') {
        const body = JSON.stringify({ error: 'Expired JWT', code: 'cloud_auth_invalid' })
        socket.write(
          `HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
        )
        socket.destroy()
        return
      }
      managedWss.handleUpgrade(req, socket, head, (ws) => {
        managedWss.emit('connection', ws, req)
      })
    })
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()))
    const addr = httpServer.address()
    if (!addr || typeof addr === 'string') {
      throw new Error('Managed test server did not bind')
    }
    cleanups.push(
      () => new Promise<void>((resolve) => managedWss.close(() => resolve())),
      () => new Promise<void>((resolve) => httpServer.close(() => resolve()))
    )

    let connectedResolve!: () => void
    const managedConnected = new Promise<void>((resolve) => {
      connectedResolve = resolve
    })
    const refreshCalls: boolean[] = []
    const managedClient = new ExternalEdgeTunnelClient(
      store,
      () => 'http://127.0.0.1:1',
      () => {
        if (managedClient.getStatus().state === 'connected') {
          connectedResolve()
        }
      },
      () => ({
        mode: 'managed',
        edgeBaseUrl: `http://127.0.0.1:${addr.port}`,
        workspaceId: 'ws_AbCdEfGhIjKlMnOpQrStUvWx',
        secret: 'sec_0123456789abcdefghijklmnopqrstuvwxyz'
      }),
      async (opts) => {
        refreshCalls.push(Boolean(opts?.forceRefresh))
        return opts?.forceRefresh ? 'fresh-cloud-jwt' : 'stale-cloud-jwt'
      }
    )
    cleanups.push(() => managedClient.dispose())
    managedClient.reconfigure()

    await managedConnected
    expect(seenTokens).toEqual(['stale-cloud-jwt', 'fresh-cloud-jwt'])
    expect(refreshCalls).toEqual([false, true])

    // 3) If forceRefresh returns null, managed tunnel stops cleanly at disabled without looping.
    let disabledResolve!: () => void
    const stoppedOnFailedRefresh = new Promise<void>((resolve) => {
      disabledResolve = resolve
    })
    const failedRefreshCalls: boolean[] = []
    const signedOutClient = new ExternalEdgeTunnelClient(
      store,
      () => 'http://127.0.0.1:1',
      () => {
        if (
          signedOutClient.getStatus().state === 'disabled' &&
          signedOutClient.getStatus().lastError
        ) {
          disabledResolve()
        }
      },
      () => ({
        mode: 'managed',
        edgeBaseUrl: `http://127.0.0.1:${addr.port}`,
        workspaceId: 'ws_AbCdEfGhIjKlMnOpQrStUvWx',
        secret: 'sec_0123456789abcdefghijklmnopqrstuvwxyz'
      }),
      async (opts) => {
        failedRefreshCalls.push(Boolean(opts?.forceRefresh))
        return opts?.forceRefresh ? null : 'stale-cloud-jwt'
      }
    )
    cleanups.push(() => signedOutClient.dispose())
    signedOutClient.reconfigure()

    await stoppedOnFailedRefresh
    expect(signedOutClient.getStatus().state).toBe('disabled')
    expect(signedOutClient.getStatus().lastError).toContain('HTTP 401')
    expect(failedRefreshCalls).toEqual([false, true])

    // 4) revokeManagedWorkspace includes X-Coseat-Cloud-Token when provided.
    let capturedRevokeHeaders: Headers | null = null
    const fakeFetch: typeof fetch = async (_input, init) => {
      capturedRevokeHeaders = new Headers(init?.headers)
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }
    const revoked = await revokeManagedWorkspace(
      'https://relay.coseat.chat',
      'ws_AbCdEfGhIjKlMnOpQrStUvWx',
      'sec_0123456789abcdefghijklmnopqrstuvwxyz',
      fakeFetch,
      'fresh-cloud-jwt'
    )
    expect(revoked).toBe(true)
    const headers = new Headers(capturedRevokeHeaders ?? undefined)
    expect(headers.get('Authorization')).toBe('Bearer sec_0123456789abcdefghijklmnopqrstuvwxyz')
    expect(headers.get(COSEAT_CLOUD_TOKEN_HEADER)).toBe('fresh-cloud-jwt')
  })
})
