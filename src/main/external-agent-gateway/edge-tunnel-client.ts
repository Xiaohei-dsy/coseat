import WebSocket from 'ws'
import {
  TunnelMessageSchema,
  formatTunnelUpgradeError,
  forwardTunnelProxyRequest,
  isCloudAuthRefreshableCode,
  prepareTunnelHandshake,
  rawTunnelDataToString,
  readTunnelErrorPayload,
  type EdgeTunnelState,
  type TunnelConnectionTarget
} from './edge-tunnel-protocol'
import type { ExternalAgentGatewayStore, StoredInboxItem } from './gateway-store'

export type { EdgeTunnelState, TunnelConnectionTarget }

type TunnelConnectOptions = {
  forceRefreshCloudToken?: boolean
  cloudRefreshAttempted?: boolean
  fallbackAuthError?: string
}

export class ExternalEdgeTunnelClient {
  private socket: WebSocket | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempt = 0
  private stopped = false
  private state: EdgeTunnelState = 'disabled'
  private lastError: string | null = null
  private edgeSseAgentIds = new Set<string>()
  private connectGeneration = 0

  constructor(
    private readonly store: ExternalAgentGatewayStore,
    private readonly getLocalBaseUrl: () => string,
    private readonly onStateChanged: () => void,
    private readonly resolveTarget?: () => TunnelConnectionTarget,
    private readonly resolveCloudAccessToken?: (options?: {
      forceRefresh?: boolean
    }) => Promise<string | null>
  ) {}

  getStatus(): { state: EdgeTunnelState; lastError: string | null } {
    return { state: this.state, lastError: this.lastError }
  }

  connectedAgentIds(): ReadonlySet<string> {
    return new Set(this.edgeSseAgentIds)
  }

  reconfigure(): void {
    this.connectGeneration += 1
    this.stopSocketOnly()
    this.stopped = false
    this.lastError = null
    const target = this.getActiveTarget()
    if (!target) {
      this.setState('disabled', null)
      return
    }
    this.reconnectAttempt = 0
    this.connect(target)
  }

  disconnect(error: string | null = null): void {
    this.connectGeneration += 1
    this.stopped = true
    this.stopSocketOnly()
    this.edgeSseAgentIds.clear()
    this.setState('disabled', error)
  }

  syncMetadata(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return
    }
    const payload = {
      type: 'sync.metadata',
      pairingCodes: this.store.listActivePairingCodes().map((entry) => ({
        code: entry.code,
        platform: entry.platform,
        suggestedName: entry.suggestedName,
        expiresAt: entry.expiresAt
      })),
      activeTokens: this.store.listActiveTokenHashes()
    }
    this.socket.send(JSON.stringify(payload))
  }

  pushInboxItem(item: StoredInboxItem): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return
    }
    this.socket.send(JSON.stringify({ type: 'inbox.push', item }))
  }

  pushStop(agentIds: readonly string[], groupId: string, requestIds: readonly string[]): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN || agentIds.length === 0) {
      return
    }
    this.socket.send(JSON.stringify({ type: 'stop.push', agentIds, groupId, requestIds }))
  }

  dispose(): void {
    this.connectGeneration += 1
    this.stopped = true
    this.stopSocketOnly()
    this.edgeSseAgentIds.clear()
    this.setState('disabled', null)
  }

  private getActiveTarget(): TunnelConnectionTarget {
    if (this.resolveTarget) {
      return this.resolveTarget()
    }
    const config = this.store.readEdgeConfig()
    if (!config.edgeBaseUrl || !config.edgeWorkspaceId || !config.edgeTunnelSecret) {
      return null
    }
    return {
      mode: 'custom',
      edgeBaseUrl: config.edgeBaseUrl,
      workspaceId: config.edgeWorkspaceId,
      secret: config.edgeTunnelSecret
    }
  }

  private connect(
    target: NonNullable<TunnelConnectionTarget>,
    options?: TunnelConnectOptions
  ): void {
    if (this.stopped) {
      return
    }
    const generation = ++this.connectGeneration
    this.setState(this.reconnectAttempt === 0 ? 'connecting' : 'reconnecting', this.lastError)
    void this.openSocket(target, generation, options)
  }

  private async openSocket(
    target: NonNullable<TunnelConnectionTarget>,
    generation: number,
    options?: TunnelConnectOptions
  ): Promise<void> {
    const handshake = await prepareTunnelHandshake(target, this.resolveCloudAccessToken, options)
    if (this.stopped || generation !== this.connectGeneration) {
      return
    }
    if (!handshake.ok) {
      this.socket = null
      this.edgeSseAgentIds.clear()
      this.setState('disabled', handshake.error)
      return
    }

    let terminalFailure = false
    let handledUnexpectedResponse = false

    const ws = new WebSocket(handshake.wsUrl, { headers: handshake.headers })
    this.socket = ws

    ws.on('open', () => {
      if (this.socket !== ws || generation !== this.connectGeneration) {
        return
      }
      this.reconnectAttempt = 0
      this.setState('connected', null)
      this.syncMetadata()
    })

    ws.on('message', (data) => {
      if (this.socket !== ws || generation !== this.connectGeneration) {
        return
      }
      void this.handleMessage(ws, rawTunnelDataToString(data))
    })

    ws.on('unexpected-response', (_req, res) => {
      if (this.socket !== ws || generation !== this.connectGeneration) {
        res.resume()
        return
      }
      handledUnexpectedResponse = true
      const status = res.statusCode ?? 0
      terminalFailure = status === 400 || status === 401 || status === 403 || status === 410
      void readTunnelErrorPayload(res).then((payload) => {
        if (generation !== this.connectGeneration) {
          return
        }
        const message = formatTunnelUpgradeError(status, payload.message)
        if (
          status === 401 &&
          target.mode === 'managed' &&
          this.resolveCloudAccessToken &&
          !options?.cloudRefreshAttempted &&
          isCloudAuthRefreshableCode(payload.code)
        ) {
          this.socket = null
          ws.terminate()
          this.connect(target, {
            forceRefreshCloudToken: true,
            cloudRefreshAttempted: true,
            fallbackAuthError: message
          })
          return
        }
        if (this.socket !== ws && !terminalFailure) {
          return
        }
        this.lastError = message
        if (terminalFailure) {
          this.socket = null
          this.edgeSseAgentIds.clear()
          this.setState('disabled', message)
        }
        ws.terminate()
      })
    })

    ws.on('error', (error) => {
      if (
        this.socket !== ws ||
        generation !== this.connectGeneration ||
        handledUnexpectedResponse
      ) {
        return
      }
      this.lastError = error.message || 'Edge tunnel connection error'
    })

    ws.on('close', () => {
      if (this.socket !== ws || generation !== this.connectGeneration) {
        return
      }
      this.socket = null
      this.edgeSseAgentIds.clear()
      if (this.stopped || terminalFailure) {
        this.onStateChanged()
        return
      }
      const delayMs = Math.min(30_000, 1_000 * 2 ** Math.min(this.reconnectAttempt, 5))
      this.reconnectAttempt += 1
      this.setState('reconnecting', this.lastError)
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null
        this.connect(target)
      }, delayMs)
      this.reconnectTimer.unref?.()
    })
  }

  private async handleMessage(ws: WebSocket, raw: string): Promise<void> {
    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(raw)
    } catch {
      return
    }
    const parsed = TunnelMessageSchema.safeParse(parsedJson)
    if (!parsed.success) {
      return
    }
    if (parsed.data.type === 'sse.presence') {
      const next = new Set(parsed.data.connectedAgentIds)
      const changed =
        next.size !== this.edgeSseAgentIds.size ||
        Array.from(next).some((id) => !this.edgeSseAgentIds.has(id))
      if (changed) {
        this.edgeSseAgentIds = next
        this.onStateChanged()
      }
      return
    }
    if (parsed.data.type === 'proxy.request') {
      const response = await forwardTunnelProxyRequest(this.getLocalBaseUrl(), parsed.data)
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'proxy.response', id: parsed.data.id, ...response }))
      }
      return
    }
    const ackIds: string[] = []
    for (const item of parsed.data.events) {
      await forwardTunnelProxyRequest(this.getLocalBaseUrl(), item)
      ackIds.push(item.id)
    }
    if (ws.readyState === WebSocket.OPEN && ackIds.length > 0) {
      ws.send(JSON.stringify({ type: 'buffered.ack', ids: ackIds }))
    }
  }

  private stopSocketOnly(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    const current = this.socket
    this.socket = null
    if (current && current.readyState < WebSocket.CLOSING) {
      current.close()
    }
  }

  private setState(state: EdgeTunnelState, lastError: string | null): void {
    this.state = state
    this.lastError = lastError
    this.onStateChanged()
  }
}
