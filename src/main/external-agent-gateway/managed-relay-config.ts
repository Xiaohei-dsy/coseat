import { randomBytes } from 'node:crypto'
import { COSEAT_CLOUD_TOKEN_HEADER } from './edge-tunnel-protocol'

declare global {
  var COSEAT_BUILD_MANAGED_RELAY_URL: string | null | undefined
}

export const DEFAULT_MANAGED_RELAY_BASE_URL = 'https://relay.coseat.chat'

const REVOKE_TIMEOUT_MS = 5_000

export function normalizeRelayBaseUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) {
    return null
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null
    }
    return trimmed.replace(/\/+$/, '')
  } catch {
    return null
  }
}

export function resolveManagedRelayBaseUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  if (env.COSEAT_MANAGED_RELAY_URL !== undefined) {
    return normalizeRelayBaseUrl(env.COSEAT_MANAGED_RELAY_URL)
  }
  // Avoid opening real outbound tunnels during unit test suites unless explicitly configured.
  if (env.VITEST || env.NODE_ENV === 'test') {
    return null
  }
  const buildInjected =
    typeof COSEAT_BUILD_MANAGED_RELAY_URL !== 'undefined'
      ? COSEAT_BUILD_MANAGED_RELAY_URL
      : globalThis.COSEAT_BUILD_MANAGED_RELAY_URL
  return normalizeRelayBaseUrl(buildInjected) ?? DEFAULT_MANAGED_RELAY_BASE_URL
}

/** High-entropy workspace ID matching `^ws_[A-Za-z0-9_-]{20,64}$` (144 bits of entropy). */
export function generateManagedWorkspaceId(): string {
  return `ws_${randomBytes(18).toString('base64url')}`
}

/** High-entropy per-workspace tunnel secret (>= 32 chars, 256 bits of entropy). */
export function generateManagedTunnelSecret(): string {
  return randomBytes(32).toString('base64url')
}

export function buildRelayWorkspaceBaseUrl(relayBaseUrl: string, workspaceId: string): string {
  return `${relayBaseUrl.replace(/\/+$/, '')}/w/${encodeURIComponent(workspaceId)}`
}

export async function revokeManagedWorkspace(
  relayBaseUrl: string,
  workspaceId: string,
  secret: string,
  fetchImpl: typeof fetch = fetch,
  cloudAccessToken?: string | null
): Promise<boolean> {
  const normalized = normalizeRelayBaseUrl(relayBaseUrl)
  if (!normalized || !workspaceId || !secret) {
    return false
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REVOKE_TIMEOUT_MS)
  timer.unref?.()
  const headers: Record<string, string> = { Authorization: `Bearer ${secret}` }
  const trimmedCloudToken = cloudAccessToken?.trim()
  if (trimmedCloudToken) {
    headers[COSEAT_CLOUD_TOKEN_HEADER] = trimmedCloudToken
  }
  try {
    const res = await fetchImpl(`${normalized}/tunnel/${encodeURIComponent(workspaceId)}`, {
      method: 'DELETE',
      headers,
      signal: controller.signal
    })
    return res.ok || res.status === 410
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
