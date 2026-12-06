export const CLOUD_TOKEN_HEADER = 'x-coseat-cloud-token'

export type CloudJwtClaims = {
  sub: string
  sid?: string
  role?: string
  iat?: number
  exp: number
}

export type CloudJwtVerifyResult =
  | { ok: true; claims: CloudJwtClaims }
  | { ok: false; code: 'cloud_auth_required' | 'cloud_auth_invalid'; error: string }

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/
const TEXT_ENCODER = new TextEncoder()
const TEXT_DECODER = new TextDecoder('utf-8', { fatal: true })

export function extractCloudToken(request: Request): string | null {
  const raw = request.headers.get(CLOUD_TOKEN_HEADER)?.trim() ?? ''
  return raw.length > 0 ? raw : null
}

function decodeBase64UrlToBytes(segment: string): Uint8Array<ArrayBuffer> | null {
  if (!segment || !BASE64URL_RE.test(segment)) {
    return null
  }
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padding = (4 - (normalized.length % 4)) % 4
  try {
    const binary = atob(`${normalized}${'='.repeat(padding)}`)
    const bytes = new Uint8Array(new ArrayBuffer(binary.length))
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}

function decodeBase64UrlJson(segment: string): unknown {
  const bytes = decodeBase64UrlToBytes(segment)
  if (!bytes) {
    return null
  }
  try {
    return JSON.parse(TEXT_DECODER.decode(bytes))
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function verifyCloudJwt(
  token: string | null | undefined,
  secret: string,
  nowMs = Date.now()
): Promise<CloudJwtVerifyResult> {
  const trimmed = token?.trim() ?? ''
  if (!trimmed) {
    return {
      ok: false,
      code: 'cloud_auth_required',
      error: 'Sign in to Coseat to connect to the managed relay.'
    }
  }

  const parts = trimmed.split('.')
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return {
      ok: false,
      code: 'cloud_auth_invalid',
      error: 'Invalid or expired Coseat session token.'
    }
  }

  const [headerPart, payloadPart, signaturePart] = parts
  const header = decodeBase64UrlJson(headerPart)
  if (!isRecord(header) || header.alg !== 'HS256') {
    return {
      ok: false,
      code: 'cloud_auth_invalid',
      error: 'Invalid or expired Coseat session token.'
    }
  }

  const signatureBytes = decodeBase64UrlToBytes(signaturePart)
  if (!signatureBytes || signatureBytes.byteLength !== 32) {
    return {
      ok: false,
      code: 'cloud_auth_invalid',
      error: 'Invalid or expired Coseat session token.'
    }
  }

  const key = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  )
  const validSignature = await crypto.subtle.verify(
    'HMAC',
    key,
    signatureBytes,
    TEXT_ENCODER.encode(`${headerPart}.${payloadPart}`)
  )
  if (!validSignature) {
    return {
      ok: false,
      code: 'cloud_auth_invalid',
      error: 'Invalid or expired Coseat session token.'
    }
  }

  const payload = decodeBase64UrlJson(payloadPart)
  if (
    !isRecord(payload) ||
    typeof payload.sub !== 'string' ||
    payload.sub.trim().length === 0 ||
    typeof payload.exp !== 'number' ||
    !Number.isFinite(payload.exp)
  ) {
    return {
      ok: false,
      code: 'cloud_auth_invalid',
      error: 'Invalid or expired Coseat session token.'
    }
  }

  if (payload.exp <= Math.floor(nowMs / 1000)) {
    return {
      ok: false,
      code: 'cloud_auth_invalid',
      error: 'Coseat session token has expired; please refresh or sign in again.'
    }
  }

  return {
    ok: true,
    claims: {
      sub: payload.sub.trim(),
      sid: typeof payload.sid === 'string' ? payload.sid : undefined,
      role: typeof payload.role === 'string' ? payload.role : undefined,
      iat: typeof payload.iat === 'number' ? payload.iat : undefined,
      exp: payload.exp
    }
  }
}
