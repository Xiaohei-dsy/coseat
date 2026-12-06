import { extractCloudToken, verifyCloudJwt } from './cloud-jwt-verify'
import { jsonResponse, sha256Hex, timingSafeEqualHex } from './edge-sse-hub'

export type RelayMode = 'managed' | 'single-tenant'
export type ResolvedRelayMode = RelayMode | 'unconfigured'

export type Env = {
  WORKSPACE_RELAY: DurableObjectNamespace
  RELAY_MODE?: string
  TUNNEL_SECRET?: string
  CLOUD_AUTH_JWT_SECRET?: string
}

export const STORAGE_OWNER_SECRET_HASH_KEY = 'owner_secret_hash'
export const STORAGE_OWNER_USER_ID_KEY = 'owner_user_id'
export const STORAGE_CLAIMED_AT_KEY = 'claimed_at'
export const STORAGE_REVOKED_AT_KEY = 'revoked_at'

export const MANAGED_WORKSPACE_ID_RE = /^ws_[A-Za-z0-9_-]{20,64}$/
export const MIN_MANAGED_SECRET_LENGTH = 32
export const MAX_PROXY_BODY_BYTES = 5 * 1024 * 1024
export const RETENTION_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const PUBLIC_RATE_LIMIT_WINDOW_MS = 60_000
export const PUBLIC_RATE_LIMIT_MAX_REQUESTS = 120

export function resolveRelayMode(
  env: Pick<Env, 'RELAY_MODE' | 'TUNNEL_SECRET'>
): ResolvedRelayMode {
  const configuredMode = env.RELAY_MODE?.trim().toLowerCase()
  if (configuredMode === 'managed') {
    return 'managed'
  }
  const hasSecret = Boolean(env.TUNNEL_SECRET?.trim())
  if (configuredMode === 'single-tenant') {
    return hasSecret ? 'single-tenant' : 'unconfigured'
  }
  return hasSecret ? 'single-tenant' : 'unconfigured'
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('authorization') ?? ''
  if (!auth.startsWith('Bearer ')) {
    return null
  }
  const token = auth.slice('Bearer '.length).trim()
  return token.length > 0 ? token : null
}

export function filterFresh<T extends { createdAt: number }>(
  items: readonly T[],
  now: number
): T[] {
  return items.filter((item) => now - item.createdAt <= RETENTION_TTL_MS)
}

export async function readBoundedRequestBody(
  request: Request
): Promise<{ ok: true; body: string | undefined } | { ok: false; response: Response }> {
  if (request.method === 'GET' || request.method === 'HEAD') {
    return { ok: true, body: undefined }
  }
  const contentLengthHeader = request.headers.get('content-length')
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10)
    if (Number.isFinite(declared) && declared > MAX_PROXY_BODY_BYTES) {
      return {
        ok: false,
        response: jsonResponse(413, { error: 'Request payload exceeds 5 MiB limit.' })
      }
    }
  }
  const body = await request.text()
  if (new TextEncoder().encode(body).byteLength > MAX_PROXY_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse(413, { error: 'Request payload exceeds 5 MiB limit.' })
    }
  }
  return { ok: true, body }
}

export async function verifyManagedCloudAuth(
  request: Request,
  env: Pick<Env, 'RELAY_MODE' | 'TUNNEL_SECRET' | 'CLOUD_AUTH_JWT_SECRET'>,
  nowMs = Date.now()
): Promise<{ ok: true; userId: string | null } | { ok: false; response: Response }> {
  if (resolveRelayMode(env) !== 'managed') {
    return { ok: true, userId: null }
  }
  const secret = env.CLOUD_AUTH_JWT_SECRET?.trim() ?? ''
  if (!secret) {
    return { ok: true, userId: null }
  }
  const verified = await verifyCloudJwt(extractCloudToken(request), secret, nowMs)
  if (!verified.ok) {
    return {
      ok: false,
      response: jsonResponse(401, { error: verified.error, code: verified.code })
    }
  }
  return { ok: true, userId: verified.claims.sub }
}

export async function verifyWorkspaceTunnelAuth(input: {
  request: Request
  url: URL
  workspaceId: string
  allowClaim: boolean
  env: Env
  storage: DurableObjectStorage
}): Promise<Response | null> {
  const mode = resolveRelayMode(input.env)
  if (mode === 'unconfigured') {
    return jsonResponse(503, {
      error: 'Relay authentication is not configured (set RELAY_MODE=managed or TUNNEL_SECRET).'
    })
  }

  if (mode === 'single-tenant') {
    const expected = input.env.TUNNEL_SECRET?.trim() ?? ''
    const provided = extractBearerToken(input.request) ?? input.url.searchParams.get('secret') ?? ''
    if (!provided) {
      return jsonResponse(401, { error: 'Missing tunnel secret.' })
    }
    const [providedHash, expectedHash] = await Promise.all([
      sha256Hex(provided),
      sha256Hex(expected)
    ])
    if (!timingSafeEqualHex(providedHash, expectedHash)) {
      return jsonResponse(401, { error: 'Invalid tunnel secret.' })
    }
    return null
  }

  const cloudAuth = await verifyManagedCloudAuth(input.request, input.env)
  if (!cloudAuth.ok) {
    return cloudAuth.response
  }

  if (!MANAGED_WORKSPACE_ID_RE.test(input.workspaceId)) {
    return jsonResponse(400, {
      error: 'Invalid managed workspace ID format (expected ws_ prefix with >= 20 URL-safe chars).'
    })
  }
  const provided = extractBearerToken(input.request)
  if (!provided) {
    return jsonResponse(401, {
      error: 'Missing Authorization Bearer secret header for managed tunnel.'
    })
  }
  if (provided.length < MIN_MANAGED_SECRET_LENGTH) {
    return jsonResponse(400, {
      error: `Managed tunnel secret must be at least ${MIN_MANAGED_SECRET_LENGTH} characters.`
    })
  }

  const providedHash = await sha256Hex(provided)
  const storedHash = await input.storage.get<string>(STORAGE_OWNER_SECRET_HASH_KEY)
  if (!storedHash) {
    if (!input.allowClaim) {
      return jsonResponse(404, { error: 'Workspace has not been claimed yet.' })
    }
    await input.storage.put(STORAGE_OWNER_SECRET_HASH_KEY, providedHash)
    await input.storage.put(STORAGE_CLAIMED_AT_KEY, Date.now())
    if (cloudAuth.userId) {
      await input.storage.put(STORAGE_OWNER_USER_ID_KEY, cloudAuth.userId)
    }
    return null
  }
  if (!timingSafeEqualHex(providedHash, storedHash)) {
    return jsonResponse(401, { error: 'Invalid tunnel secret for this workspace.' })
  }
  if (cloudAuth.userId) {
    const storedOwnerUserId = await input.storage.get<string>(STORAGE_OWNER_USER_ID_KEY)
    if (!storedOwnerUserId) {
      // Backfill ownership for workspaces claimed before CLOUD_AUTH_JWT_SECRET was enabled.
      await input.storage.put(STORAGE_OWNER_USER_ID_KEY, cloudAuth.userId)
    } else if (storedOwnerUserId !== cloudAuth.userId) {
      return jsonResponse(403, {
        error: 'Workspace belongs to a different Coseat account.',
        code: 'cloud_account_mismatch'
      })
    }
  }
  return null
}

export class FixedWindowRateLimiter {
  private windowStart = 0
  private count = 0

  constructor(
    private readonly windowMs = PUBLIC_RATE_LIMIT_WINDOW_MS,
    private readonly maxRequests = PUBLIC_RATE_LIMIT_MAX_REQUESTS
  ) {}

  check(now = Date.now()): Response | null {
    if (now - this.windowStart >= this.windowMs) {
      this.windowStart = now
      this.count = 0
    }
    this.count += 1
    if (this.count > this.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((this.windowStart + this.windowMs - now) / 1000))
      return jsonResponse(
        429,
        { error: 'Too many unauthenticated requests for this workspace; retry shortly.' },
        { 'Retry-After': String(retryAfterSec) }
      )
    }
    return null
  }
}
