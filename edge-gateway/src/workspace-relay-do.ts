import { EdgeSseHub, jsonResponse } from './edge-sse-hub'
import {
  FixedWindowRateLimiter,
  MAX_PROXY_BODY_BYTES,
  PUBLIC_RATE_LIMIT_MAX_REQUESTS,
  STORAGE_REVOKED_AT_KEY,
  extractBearerToken,
  readBoundedRequestBody,
  resolveRelayMode,
  verifyWorkspaceTunnelAuth,
  type Env,
  type RelayMode,
  type ResolvedRelayMode
} from './relay-auth-policy'
import {
  STORAGE_BUFFERED_KEY,
  STORAGE_INBOX_KEY,
  STORAGE_TOKENS_KEY,
  applyDesktopControlMessage,
  authenticateAgentBearer,
  handleOfflineRelayRequest,
  isRecord,
  replayBufferedOfflineEvents
} from './relay-offline-buffer'

export {
  MAX_PROXY_BODY_BYTES,
  PUBLIC_RATE_LIMIT_MAX_REQUESTS,
  resolveRelayMode,
  type Env,
  type RelayMode,
  type ResolvedRelayMode
}

const DESKTOP_WS_TAG = 'desktop'
const PROXY_TIMEOUT_MS = 28_000

function toStringRecord(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return { 'content-type': 'application/json; charset=utf-8' }
  }
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') {
      out[k] = v
    }
  }
  return out
}

export class WorkspaceRelayDO implements DurableObject {
  private readonly pendingProxy = new Map<
    string,
    { resolve: (res: Response) => void; timer: ReturnType<typeof setTimeout> }
  >()
  private readonly sseHub = new EdgeSseHub()
  private readonly publicLimiter = new FixedWindowRateLimiter()

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: Env
  ) {
    // Allow app-level ping/pong keepalives without waking the hibernated Durable Object.
    if (
      typeof this.state.setWebSocketAutoResponse === 'function' &&
      typeof WebSocketRequestResponsePair === 'function'
    ) {
      this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    }
  }

  private getActiveDesktopSocket(): WebSocket | null {
    const sockets = this.state.getWebSockets(DESKTOP_WS_TAG)
    for (let i = sockets.length - 1; i >= 0; i -= 1) {
      const candidate = sockets[i]
      if (candidate.readyState === WebSocket.OPEN) {
        return candidate
      }
    }
    return null
  }

  private closeAllDesktopSockets(code: number, reason: string): void {
    for (const socket of this.state.getWebSockets(DESKTOP_WS_TAG)) {
      if (socket.readyState < WebSocket.CLOSING) {
        try {
          socket.close(code, reason)
        } catch {
          // Ignore close errors on already-terminated sockets.
        }
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const revokedAt = await this.state.storage.get<number>(STORAGE_REVOKED_AT_KEY)
    if (typeof revokedAt === 'number') {
      return jsonResponse(410, {
        error: 'Workspace relay has been revoked. Reset or re-pair with a new relay URL.'
      })
    }

    const tunnelMatch = /^\/tunnel\/([^/]+)$/.exec(url.pathname)
    if (tunnelMatch) {
      const workspaceId = decodeURIComponent(tunnelMatch[1])
      return request.method === 'DELETE'
        ? this.handleTunnelRevoke(request, url, workspaceId)
        : this.handleTunnelUpgrade(request, url, workspaceId)
    }

    const strippedPath = url.pathname.replace(/^\/w\/[^/]+/, '') || '/'
    const forwardedPath = `${strippedPath}${url.search}`

    if (extractBearerToken(request) === null) {
      const limited = this.publicLimiter.check()
      if (limited) {
        return limited
      }
    }

    if (request.method === 'GET' && strippedPath === '/api/v1/events') {
      return this.handleEdgeSse(request)
    }

    const desktopSocket = this.getActiveDesktopSocket()
    if (desktopSocket) {
      return this.proxyToDesktop(desktopSocket, request, forwardedPath)
    }

    return handleOfflineRelayRequest(this.state.storage, request, strippedPath, url)
  }

  async webSocketMessage(_ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') {
      return
    }
    await this.handleDesktopMessage(message)
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason)
    } catch {
      // Socket may already be closed.
    }
    if (!this.getActiveDesktopSocket()) {
      this.rejectPendingProxies()
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011, 'Desktop tunnel error')
    } catch {
      // Socket may already be closed.
    }
    if (!this.getActiveDesktopSocket()) {
      this.rejectPendingProxies()
    }
  }

  private async handleTunnelRevoke(
    request: Request,
    url: URL,
    workspaceId: string
  ): Promise<Response> {
    const authError = await verifyWorkspaceTunnelAuth({
      request,
      url,
      workspaceId,
      allowClaim: false,
      env: this.env,
      storage: this.state.storage
    })
    if (authError) {
      return authError
    }

    this.closeAllDesktopSockets(1000, 'Workspace relay revoked')
    this.rejectPendingProxies()
    this.sseHub.closeAll()

    await this.state.storage.delete([STORAGE_TOKENS_KEY, STORAGE_BUFFERED_KEY, STORAGE_INBOX_KEY])
    await this.state.storage.put(STORAGE_REVOKED_AT_KEY, Date.now())
    return jsonResponse(200, { ok: true, revoked: true })
  }

  private async handleTunnelUpgrade(
    request: Request,
    url: URL,
    workspaceId: string
  ): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return jsonResponse(426, { error: 'Expected WebSocket upgrade.' })
    }

    const authError = await verifyWorkspaceTunnelAuth({
      request,
      url,
      workspaceId,
      allowClaim: true,
      env: this.env,
      storage: this.state.storage
    })
    if (authError) {
      return authError
    }

    const pair = new WebSocketPair()
    const [client, server] = [pair[0], pair[1]]
    this.closeAllDesktopSockets(1000, 'Replaced by newer desktop tunnel')
    // Use Hibernation API so idle desktop tunnels consume 0 GB-s duration while connected.
    this.state.acceptWebSocket(server, [DESKTOP_WS_TAG])

    await replayBufferedOfflineEvents(this.state.storage, server)
    this.pushSsePresence(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  private async handleDesktopMessage(raw: string): Promise<void> {
    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(raw)
    } catch {
      return
    }
    if (!isRecord(parsedJson)) {
      return
    }
    if (parsedJson.type === 'proxy.response' && typeof parsedJson.id === 'string') {
      const pending = this.pendingProxy.get(parsedJson.id)
      if (!pending) {
        return
      }
      clearTimeout(pending.timer)
      this.pendingProxy.delete(parsedJson.id)
      const status = typeof parsedJson.status === 'number' ? parsedJson.status : 200
      const headers = toStringRecord(parsedJson.headers)
      const body = typeof parsedJson.body === 'string' ? parsedJson.body : ''
      pending.resolve(new Response(body, { status, headers }))
      return
    }
    await applyDesktopControlMessage(this.state.storage, this.sseHub, parsedJson)
  }

  private async proxyToDesktop(
    desktopSocket: WebSocket,
    request: Request,
    pathWithQuery: string
  ): Promise<Response> {
    const bodyResult = await readBoundedRequestBody(request)
    if (!bodyResult.ok) {
      return bodyResult.response
    }
    const id = crypto.randomUUID()
    const headers: Record<string, string> = {}
    const auth = request.headers.get('authorization')
    const contentType = request.headers.get('content-type')
    if (auth) {
      headers.authorization = auth
    }
    if (contentType) {
      headers['content-type'] = contentType
    }

    return new Promise<Response>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingProxy.delete(id)
        resolve(jsonResponse(504, { error: 'Desktop tunnel request timed out.' }))
      }, PROXY_TIMEOUT_MS)
      this.pendingProxy.set(id, { resolve, timer })
      desktopSocket.send(
        JSON.stringify({
          type: 'proxy.request',
          id,
          method: request.method,
          path: pathWithQuery,
          headers,
          body: bodyResult.body
        })
      )
    })
  }

  private async handleEdgeSse(request: Request): Promise<Response> {
    const agent = await authenticateAgentBearer(this.state.storage, request)
    if (!agent) {
      return jsonResponse(401, { error: 'Unauthorized or revoked token.' })
    }
    return this.sseHub.attach(agent.agentId, request.signal, () => this.pushSsePresence())
  }

  private pushSsePresence(socket: WebSocket | null = this.getActiveDesktopSocket()): void {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return
    }
    socket.send(
      JSON.stringify({
        type: 'sse.presence',
        connectedAgentIds: this.sseHub.connectedAgentIds()
      })
    )
  }

  private rejectPendingProxies(): void {
    for (const [id, pending] of this.pendingProxy) {
      clearTimeout(pending.timer)
      pending.resolve(jsonResponse(503, { error: 'Desktop tunnel disconnected.' }))
      this.pendingProxy.delete(id)
    }
  }
}
