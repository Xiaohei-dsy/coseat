import type { IncomingMessage } from 'node:http'
import type { RawData } from 'ws'
import * as z from 'zod'

export const COSEAT_CLOUD_TOKEN_HEADER = 'X-Coseat-Cloud-Token'

export type EdgeTunnelState = 'disabled' | 'connecting' | 'connected' | 'reconnecting'

export type TunnelConnectionTarget = {
  mode: 'managed' | 'custom'
  edgeBaseUrl: string
  workspaceId: string
  secret: string
} | null

const TunnelProxyRequestSchema = z.object({
  type: z.literal('proxy.request'),
  id: z.string().min(1),
  method: z.string().min(1),
  path: z.string().min(1),
  headers: z.record(z.string(), z.string()),
  body: z.string().optional()
})

const TunnelReplayEventSchema = z.object({
  type: z.literal('buffered.replay'),
  events: z.array(
    z.object({
      id: z.string().min(1),
      method: z.string().min(1),
      path: z.string().min(1),
      headers: z.record(z.string(), z.string()),
      body: z.string().optional()
    })
  )
})

const TunnelSsePresenceSchema = z.object({
  type: z.literal('sse.presence'),
  connectedAgentIds: z.array(z.string().min(1))
})

export const TunnelMessageSchema = z.union([
  TunnelProxyRequestSchema,
  TunnelReplayEventSchema,
  TunnelSsePresenceSchema
])

const MAX_ERROR_BODY_BYTES = 4096

export function toTunnelWebSocketUrl(edgeBaseUrl: string, workspaceId: string): string {
  const url = new URL(edgeBaseUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/tunnel/${encodeURIComponent(workspaceId)}`
  return url.toString()
}

export function rawTunnelDataToString(data: RawData): string {
  if (typeof data === 'string') {
    return data
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8')
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString('utf8')
  }
  return data.toString('utf8')
}

const TunnelErrorBodySchema = z.object({
  error: z.string(),
  code: z.string().optional()
})

export type TunnelErrorPayload = {
  message: string
  code: string | null
}

export async function readTunnelErrorPayload(res: IncomingMessage): Promise<TunnelErrorPayload> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of res) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    const remaining = MAX_ERROR_BODY_BYTES - total
    if (remaining > 0) {
      chunks.push(buf.subarray(0, remaining))
      total += Math.min(buf.length, remaining)
    }
    if (total >= MAX_ERROR_BODY_BYTES) {
      break
    }
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) {
    return { message: res.statusMessage || '', code: null }
  }
  try {
    const parsed = TunnelErrorBodySchema.safeParse(JSON.parse(raw))
    if (parsed.success) {
      return { message: parsed.data.error, code: parsed.data.code ?? null }
    }
  } catch {
    // Non-JSON error body; fall through to raw snippet.
  }
  return { message: raw.slice(0, 200), code: null }
}

export function isCloudAuthRefreshableCode(code: string | null): boolean {
  return code === 'cloud_auth_invalid' || code === 'cloud_auth_required'
}

const LOCAL_PROXY_TIMEOUT_MS = 25_000

export async function forwardTunnelProxyRequest(
  localBaseUrl: string,
  req: {
    method: string
    path: string
    headers: Record<string, string>
    body?: string
  }
): Promise<{ status: number; headers: Record<string, string>; body: string }> {
  const target = new URL(req.path, localBaseUrl)
  // SSE streams cannot be buffered through one-shot proxy.response; fail fast for older edges.
  if (req.method === 'GET' && target.pathname === '/api/v1/events') {
    return {
      status: 501,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        error: 'SSE must be terminated at Edge Relay; use long-polling fallback.'
      })
    }
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), LOCAL_PROXY_TIMEOUT_MS)
  timeout.unref?.()
  try {
    const response = await fetch(target, {
      method: req.method,
      headers: req.headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      signal: controller.signal
    })
    const body = await response.text()
    const contentType = response.headers.get('content-type') ?? 'application/json; charset=utf-8'
    return { status: response.status, headers: { 'content-type': contentType }, body }
  } catch (error) {
    const isAbort = error instanceof Error && error.name === 'AbortError'
    return {
      status: isAbort ? 504 : 502,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        error: isAbort
          ? 'Local bridge request timed out'
          : error instanceof Error
            ? error.message
            : 'Local bridge error'
      })
    }
  } finally {
    clearTimeout(timeout)
  }
}

export type TunnelHandshakeResult =
  | { ok: true; wsUrl: string; headers: Record<string, string> }
  | { ok: false; error: string }

export async function prepareTunnelHandshake(
  target: NonNullable<TunnelConnectionTarget>,
  resolveCloudAccessToken?: (options?: { forceRefresh?: boolean }) => Promise<string | null>,
  options?: { forceRefreshCloudToken?: boolean; fallbackAuthError?: string }
): Promise<TunnelHandshakeResult> {
  let wsUrl: string
  try {
    const parsed = new URL(toTunnelWebSocketUrl(target.edgeBaseUrl, target.workspaceId))
    // Keep legacy query secret only for custom self-hosted relays; managed relays authenticate via header only.
    if (target.mode === 'custom') {
      parsed.searchParams.set('secret', target.secret)
    }
    wsUrl = parsed.toString()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid edge URL' }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${target.secret}`
  }
  if (target.mode === 'managed' && resolveCloudAccessToken) {
    let cloudToken: string | null = null
    try {
      cloudToken = await resolveCloudAccessToken({ forceRefresh: options?.forceRefreshCloudToken })
    } catch {
      cloudToken = null
    }
    if (cloudToken) {
      headers[COSEAT_CLOUD_TOKEN_HEADER] = cloudToken
    } else if (options?.forceRefreshCloudToken) {
      return {
        ok: false,
        error:
          options.fallbackAuthError ??
          formatTunnelUpgradeError(401, 'Sign in to Coseat to connect to the managed relay.')
      }
    }
  }

  return { ok: true, wsUrl, headers }
}

export function formatTunnelUpgradeError(status: number, detail: string): string {
  const suffix = detail ? `: ${detail}` : ''
  if (status === 401) {
    return `Relay authentication failed (HTTP 401)${suffix}`
  }
  if (status === 403) {
    return `Relay access denied (HTTP 403)${suffix}`
  }
  if (status === 410) {
    return `Relay workspace was revoked (HTTP 410)${suffix}`
  }
  if (status === 400) {
    return `Invalid relay configuration (HTTP 400)${suffix}`
  }
  if (status === 503) {
    return `Relay service unavailable (HTTP 503)${suffix}`
  }
  return `Relay connection rejected (HTTP ${status})${suffix}`
}
