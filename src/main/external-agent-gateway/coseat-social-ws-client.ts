import { WebSocket } from 'ws'

export type CoseatWsServerEvent = {
  type: string
  payload: Record<string, unknown>
  ts: number
}

export type CoseatSocialWsClientOptions = {
  getConnectionInfo: () => Promise<{ accessToken: string; apiBaseUrl: string } | null>
  onEvent: (event: CoseatWsServerEvent) => void
  onConnectedChanged: (connected: boolean) => void
  onAuthenticated: () => void
}

const PING_INTERVAL_MS = 25_000
const INITIAL_RECONNECT_MS = 1_500
const MAX_RECONNECT_MS = 30_000

export function toWebSocketUrl(apiBaseUrl: string): string {
  const parsed = new URL(apiBaseUrl)
  parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
  parsed.pathname = `${parsed.pathname.replace(/\/+$/, '')}/v1/ws`
  parsed.search = ''
  parsed.hash = ''
  return parsed.toString()
}

export class CoseatSocialWsClient {
  private ws: WebSocket | null = null
  private connected = false
  private stopped = true
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private reconnectDelayMs = INITIAL_RECONNECT_MS
  private connecting = false

  constructor(private readonly options: CoseatSocialWsClientOptions) {}

  isConnected(): boolean {
    return this.connected
  }

  start(): void {
    if (!this.stopped) {
      return
    }
    this.stopped = false
    this.reconnectDelayMs = INITIAL_RECONNECT_MS
    void this.connectOnce()
  }

  stop(): void {
    this.stopped = true
    this.clearTimers()
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client stopping')
      } catch {
        // Ignore close errors
      }
      this.ws = null
    }
    this.setConnected(false)
  }

  reconnectNow(): void {
    this.stop()
    this.start()
  }

  sendFrame(frame: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) {
      return false
    }
    try {
      this.ws.send(JSON.stringify(frame))
      return true
    } catch {
      return false
    }
  }

  private setConnected(next: boolean): void {
    if (this.connected !== next) {
      this.connected = next
      this.options.onConnectedChanged(next)
    }
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) {
      return
    }
    const delay = this.reconnectDelayMs
    this.reconnectDelayMs = Math.min(MAX_RECONNECT_MS, Math.round(this.reconnectDelayMs * 1.8))
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.connectOnce()
    }, delay)
    this.reconnectTimer.unref?.()
  }

  private async connectOnce(): Promise<void> {
    if (this.stopped || this.connecting) {
      return
    }
    this.connecting = true
    try {
      const info = await this.options.getConnectionInfo()
      if (!info || this.stopped) {
        this.setConnected(false)
        this.scheduleReconnect()
        return
      }
      const wsUrl = toWebSocketUrl(info.apiBaseUrl)
      const ws = new WebSocket(wsUrl)
      this.ws = ws

      ws.on('open', () => {
        if (this.ws !== ws || this.stopped) {
          ws.close()
          return
        }
        ws.send(JSON.stringify({ type: 'auth', token: info.accessToken }))
      })

      ws.on('message', (raw) => {
        if (this.ws !== ws) {
          return
        }
        let parsed: CoseatWsServerEvent
        try {
          const decoded: unknown = JSON.parse(raw.toString('utf8'))
          if (!decoded || typeof decoded !== 'object') {
            return
          }
          const typeVal = Reflect.get(decoded, 'type')
          const payloadVal = Reflect.get(decoded, 'payload')
          const tsVal = Reflect.get(decoded, 'ts')
          if (typeof typeVal !== 'string') {
            return
          }
          parsed = {
            type: typeVal,
            payload:
              payloadVal && typeof payloadVal === 'object' && !Array.isArray(payloadVal)
                ? Object.fromEntries(Object.entries(payloadVal))
                : {},
            ts: typeof tsVal === 'number' ? tsVal : Date.now()
          }
        } catch {
          return
        }
        if (parsed.type === 'auth.ok') {
          this.reconnectDelayMs = INITIAL_RECONNECT_MS
          this.setConnected(true)
          this.startPing(ws)
          this.options.onAuthenticated()
          return
        }
        if (parsed.type === 'pong') {
          return
        }
        this.options.onEvent(parsed)
      })

      ws.on('close', () => {
        if (this.ws === ws) {
          this.ws = null
          this.clearTimers()
          this.setConnected(false)
          this.scheduleReconnect()
        }
      })

      ws.on('error', () => {
        // close handler will run and schedule reconnect
      })
    } catch {
      this.setConnected(false)
      this.scheduleReconnect()
    } finally {
      this.connecting = false
    }
  }

  private startPing(ws: WebSocket): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
    }
    this.pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'ping' }))
        } catch {
          // Ignore send errors
        }
      }
    }, PING_INTERVAL_MS)
    this.pingTimer.unref?.()
  }
}
