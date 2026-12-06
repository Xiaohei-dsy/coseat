import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StoredInboxItem } from './gateway-store'

const SSE_HEARTBEAT_MS = 25_000

export class ExternalGatewayEventHub {
  private readonly longPollWaiters = new Map<string, Set<() => void>>()
  private readonly sseClients = new Map<string, Set<ServerResponse>>()

  connectedAgentIds(): ReadonlySet<string> {
    return new Set([...this.sseClients.keys(), ...this.longPollWaiters.keys()])
  }

  notifyInboxItem(item: StoredInboxItem): void {
    const waiters = this.longPollWaiters.get(item.externalAgentId)
    if (waiters) {
      for (const wake of Array.from(waiters)) {
        wake()
      }
    }
    this.pushSse(item.externalAgentId, 'inbox', item)
  }

  notifyStop(agentIds: readonly string[], groupId: string, requestIds: readonly string[]): void {
    for (const agentId of agentIds) {
      this.pushSse(agentId, 'stop', { groupId, requestIds })
    }
  }

  waitForInbox(
    agentId: string,
    waitMs: number,
    req: IncomingMessage,
    onMembershipChange?: () => void
  ): Promise<void> {
    return new Promise<void>((resolve) => {
      const wasConnected = this.sseClients.has(agentId) || this.longPollWaiters.has(agentId)
      const set = this.longPollWaiters.get(agentId) ?? new Set()
      this.longPollWaiters.set(agentId, set)
      const done = () => {
        clearTimeout(timer)
        set.delete(done)
        if (set.size === 0) {
          this.longPollWaiters.delete(agentId)
          if (!this.sseClients.has(agentId)) {
            onMembershipChange?.()
          }
        }
        req.off('close', done)
        resolve()
      }
      const timer = setTimeout(done, waitMs)
      timer.unref?.()
      set.add(done)
      if (!wasConnected) {
        onMembershipChange?.()
      }
      req.once('close', done)
    })
  }

  attachSse(
    agentId: string,
    req: IncomingMessage,
    res: ServerResponse,
    onMembershipChange: () => void
  ): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    })
    res.write(`event: ready\ndata: ${JSON.stringify({ agentId })}\n\n`)
    const set = this.sseClients.get(agentId) ?? new Set()
    this.sseClients.set(agentId, set)
    set.add(res)
    onMembershipChange()
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n')
    }, SSE_HEARTBEAT_MS)
    heartbeat.unref?.()
    req.once('close', () => {
      clearInterval(heartbeat)
      set.delete(res)
      if (set.size === 0) {
        this.sseClients.delete(agentId)
      }
      onMembershipChange()
    })
  }

  closeAll(): void {
    for (const waiters of this.longPollWaiters.values()) {
      for (const wake of Array.from(waiters)) {
        wake()
      }
    }
    this.longPollWaiters.clear()
    for (const clients of this.sseClients.values()) {
      for (const res of clients) {
        res.end()
      }
    }
    this.sseClients.clear()
  }

  private pushSse(agentId: string, event: string, data: unknown): void {
    const clients = this.sseClients.get(agentId)
    if (!clients) {
      return
    }
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    for (const res of clients) {
      res.write(frame)
    }
  }
}
