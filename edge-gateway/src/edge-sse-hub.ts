export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Constant-time comparison for equal-length hex digests (e.g. SHA-256). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false
  }
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  })
}

const SSE_HEARTBEAT_MS = 20_000
export const MAX_SSE_PER_WORKSPACE = 32
export const MAX_SSE_PER_AGENT = 4

type EdgeSseClient = {
  send: (frame: string) => void
  close: () => void
}

export class EdgeSseHub {
  private readonly clients = new Map<string, Set<EdgeSseClient>>()

  connectedAgentIds(): string[] {
    return Array.from(this.clients.keys())
  }

  totalConnections(): number {
    let total = 0
    for (const set of this.clients.values()) {
      total += set.size
    }
    return total
  }

  agentConnections(agentId: string): number {
    return this.clients.get(agentId)?.size ?? 0
  }

  attach(agentId: string, signal: AbortSignal, onPresenceChange: () => void): Response {
    if (
      this.totalConnections() >= MAX_SSE_PER_WORKSPACE ||
      this.agentConnections(agentId) >= MAX_SSE_PER_AGENT
    ) {
      return jsonResponse(429, {
        error: 'Too many concurrent SSE connections for this workspace or assistant.'
      })
    }

    const encoder = new TextEncoder()
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
    const writer = writable.getWriter()
    let closed = false

    const client: EdgeSseClient = {
      send: (frame: string) => {
        if (closed) {
          return
        }
        void writer.write(encoder.encode(frame)).catch(() => {
          cleanup()
        })
      },
      close: () => {
        cleanup()
      }
    }

    const set = this.clients.get(agentId) ?? new Set<EdgeSseClient>()
    this.clients.set(agentId, set)
    set.add(client)

    const heartbeat = setInterval(() => {
      client.send(': heartbeat\n\n')
    }, SSE_HEARTBEAT_MS)

    const cleanup = () => {
      if (closed) {
        return
      }
      closed = true
      clearInterval(heartbeat)
      set.delete(client)
      if (set.size === 0) {
        this.clients.delete(agentId)
      }
      void writer.close().catch(() => undefined)
      onPresenceChange()
    }

    signal.addEventListener('abort', cleanup, { once: true })
    client.send(`event: ready\ndata: ${JSON.stringify({ agentId })}\n\n`)
    onPresenceChange()

    return new Response(readable, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive'
      }
    })
  }

  push(agentId: string, event: string, data: unknown): void {
    const set = this.clients.get(agentId)
    if (!set || set.size === 0) {
      return
    }
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    for (const client of Array.from(set)) {
      client.send(frame)
    }
  }

  pruneInactive(activeAgentIds: ReadonlySet<string>): void {
    for (const [agentId, set] of Array.from(this.clients.entries())) {
      if (!activeAgentIds.has(agentId)) {
        for (const client of Array.from(set)) {
          client.close()
        }
      }
    }
  }

  closeAll(): void {
    for (const set of Array.from(this.clients.values())) {
      for (const client of Array.from(set)) {
        client.close()
      }
    }
    this.clients.clear()
  }
}
