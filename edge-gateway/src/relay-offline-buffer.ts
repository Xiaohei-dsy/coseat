import { type EdgeSseHub, jsonResponse, sha256Hex, timingSafeEqualHex } from './edge-sse-hub'
import { extractBearerToken, filterFresh, readBoundedRequestBody } from './relay-auth-policy'

export type SyncedToken = { agentId: string; tokenHash: string }
export type BufferedEvent = {
  id: string
  method: string
  path: string
  headers: Record<string, string>
  body?: string
  createdAt: number
}
export type CachedInboxItem = {
  seq: number
  externalAgentId: string
  groupId: string
  requestId: string
  payload: unknown
  createdAt: number
}

export const STORAGE_TOKENS_KEY = 'active_tokens'
export const STORAGE_BUFFERED_KEY = 'buffered_events'
export const STORAGE_INBOX_KEY = 'cached_inbox'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isCachedInboxItem(value: unknown): value is CachedInboxItem {
  return (
    isRecord(value) &&
    typeof value.seq === 'number' &&
    typeof value.externalAgentId === 'string' &&
    typeof value.groupId === 'string' &&
    typeof value.requestId === 'string' &&
    typeof value.createdAt === 'number'
  )
}

export async function authenticateAgentBearer(
  storage: DurableObjectStorage,
  request: Request
): Promise<SyncedToken | null> {
  const token = extractBearerToken(request)
  if (!token) {
    return null
  }
  const tokenHash = await sha256Hex(token)
  const tokens = (await storage.get<SyncedToken[]>(STORAGE_TOKENS_KEY)) ?? []
  return tokens.find((entry) => timingSafeEqualHex(entry.tokenHash, tokenHash)) ?? null
}

export async function handleOfflineRelayRequest(
  storage: DurableObjectStorage,
  request: Request,
  strippedPath: string,
  url: URL
): Promise<Response> {
  const auth = request.headers.get('authorization') ?? ''
  if (!auth.startsWith('Bearer ')) {
    return jsonResponse(503, {
      error: 'Coseat desktop is currently offline; please retry when online.'
    })
  }
  const agent = await authenticateAgentBearer(storage, request)
  if (!agent) {
    return jsonResponse(401, { error: 'Unauthorized or revoked token.' })
  }

  const now = Date.now()
  if (request.method === 'GET' && strippedPath === '/api/v1/inbox') {
    const since = Math.max(0, Number.parseInt(url.searchParams.get('since') ?? '0', 10) || 0)
    const rawCached = (await storage.get<CachedInboxItem[]>(STORAGE_INBOX_KEY)) ?? []
    const cached = filterFresh(rawCached, now)
    if (cached.length !== rawCached.length) {
      await storage.put(STORAGE_INBOX_KEY, cached)
    }
    const mine = cached.filter((item) => item.externalAgentId === agent.agentId)
    const unseen = mine.filter((item) => item.seq > since)
    const latestSeq = mine.at(-1)?.seq ?? since
    return jsonResponse(
      200,
      unseen.length === 0
        ? { idle: true, cursor: Math.max(since, latestSeq), offlineEdge: true }
        : { idle: false, cursor: unseen.at(-1)?.seq ?? since, items: unseen, offlineEdge: true }
    )
  }

  if (request.method === 'POST' || request.method === 'PUT') {
    const bodyResult = await readBoundedRequestBody(request)
    if (!bodyResult.ok) {
      return bodyResult.response
    }
    const existing = filterFresh(
      (await storage.get<BufferedEvent[]>(STORAGE_BUFFERED_KEY)) ?? [],
      now
    )
    const buffered: BufferedEvent = {
      id: crypto.randomUUID(),
      method: request.method,
      path: `${strippedPath}${url.search}`,
      headers: {
        authorization: auth,
        'content-type': request.headers.get('content-type') ?? 'application/json'
      },
      body: bodyResult.body,
      createdAt: now
    }
    await storage.put(STORAGE_BUFFERED_KEY, [...existing, buffered].slice(-100))
    return jsonResponse(202, { ok: true, buffered: true, id: buffered.id })
  }

  return jsonResponse(503, { error: 'Desktop offline.' })
}

export async function replayBufferedOfflineEvents(
  storage: DurableObjectStorage,
  socket: WebSocket
): Promise<void> {
  const rawEvents = (await storage.get<BufferedEvent[]>(STORAGE_BUFFERED_KEY)) ?? []
  const events = filterFresh(rawEvents, Date.now())
  if (events.length !== rawEvents.length) {
    await storage.put(STORAGE_BUFFERED_KEY, events)
  }
  if (events.length > 0) {
    socket.send(JSON.stringify({ type: 'buffered.replay', events }))
  }
}

export async function applyDesktopControlMessage(
  storage: DurableObjectStorage,
  sseHub: EdgeSseHub,
  parsedJson: Record<string, unknown>
): Promise<void> {
  if (parsedJson.type === 'sync.metadata' && Array.isArray(parsedJson.activeTokens)) {
    await storage.put(STORAGE_TOKENS_KEY, parsedJson.activeTokens)
    const activeIds = new Set(
      parsedJson.activeTokens
        .filter(
          (entry): entry is SyncedToken => isRecord(entry) && typeof entry.agentId === 'string'
        )
        .map((entry) => entry.agentId)
    )
    sseHub.pruneInactive(activeIds)
    return
  }

  if (parsedJson.type === 'inbox.push' && isCachedInboxItem(parsedJson.item)) {
    const existing = filterFresh(
      (await storage.get<CachedInboxItem[]>(STORAGE_INBOX_KEY)) ?? [],
      Date.now()
    )
    await storage.put(STORAGE_INBOX_KEY, [...existing, parsedJson.item].slice(-200))
    sseHub.push(parsedJson.item.externalAgentId, 'inbox', parsedJson.item)
    return
  }

  if (
    parsedJson.type === 'stop.push' &&
    Array.isArray(parsedJson.agentIds) &&
    typeof parsedJson.groupId === 'string' &&
    Array.isArray(parsedJson.requestIds)
  ) {
    const payload = {
      groupId: parsedJson.groupId,
      requestIds: parsedJson.requestIds.map(String)
    }
    for (const rawId of parsedJson.agentIds) {
      if (typeof rawId === 'string') {
        sseHub.push(rawId, 'stop', payload)
      }
    }
    return
  }

  if (parsedJson.type === 'buffered.ack' && Array.isArray(parsedJson.ids)) {
    const ackSet = new Set(parsedJson.ids.map(String))
    const existing = filterFresh(
      (await storage.get<BufferedEvent[]>(STORAGE_BUFFERED_KEY)) ?? [],
      Date.now()
    )
    await storage.put(
      STORAGE_BUFFERED_KEY,
      existing.filter((entry) => !ackSet.has(entry.id))
    )
  }
}
