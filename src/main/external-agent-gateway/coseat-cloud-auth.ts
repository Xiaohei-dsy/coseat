import { createHash, randomBytes } from 'node:crypto'
import os from 'node:os'
import * as z from 'zod'
import {
  CoseatCloudQuotaSchema,
  CoseatCloudUserSchema,
  type CoseatCloudAccountStatus
} from '../../shared/external-agents/coseat-cloud-auth-types'
import { waitForCoseatLoopbackCallback } from './coseat-cloud-loopback'
import {
  clearStoredCloudSession,
  getCachedCloudSession,
  getLastCloudAuthError,
  loadPersistedCloudSession,
  noteCoseatHostedQuotaFromHeaders,
  persistCloudSession,
  resolveCoseatCloudApiUrl,
  resolveCoseatCloudSessionPath,
  resolveDefaultSecretCodec,
  setCachedCloudSession,
  setLastCloudAuthError,
  type CoseatCloudRuntimeOptions
} from './coseat-cloud-session-store'

export {
  noteCoseatHostedQuotaFromHeaders,
  resolveCoseatCloudApiUrl,
  resolveCoseatCloudSessionPath,
  type CoseatCloudRuntimeOptions
}

const TokenResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresInSeconds: z.number().positive(),
  user: CoseatCloudUserSchema,
  quota: CoseatCloudQuotaSchema.nullable().optional()
})

const MeResponseSchema = z.object({
  user: CoseatCloudUserSchema,
  quota: CoseatCloudQuotaSchema.nullable().optional(),
  announcementText: z.string().optional()
})

const ACCESS_REFRESH_BUFFER_MS = 60_000
const DEFAULT_SIGN_IN_TIMEOUT_MS = 5 * 60_000

let inFlightRefresh: Promise<string | null> | null = null

export function resetCoseatCloudAuthCacheForTests(): void {
  setCachedCloudSession(null, null)
  setLastCloudAuthError(null)
  inFlightRefresh = null
}

async function defaultOpenExternal(url: string): Promise<void> {
  if (process.versions.electron) {
    const electron = await import('electron')
    await electron.shell.openExternal(url)
    return
  }
  throw new Error('Desktop browser launcher is unavailable in this environment.')
}

export async function refreshCoseatAccessToken(
  options: CoseatCloudRuntimeOptions = {}
): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh
  }
  const run = (async (): Promise<string | null> => {
    let session =
      (await loadPersistedCloudSession(options, { forceReload: true })) ??
      (await loadPersistedCloudSession(options))
    if (!session) {
      return null
    }
    const apiBaseUrl = options.apiBaseUrl ?? resolveCoseatCloudApiUrl(options.env)
    const fetchImpl = options.fetchImpl ?? fetch
    const codec = options.secretCodec ?? (await resolveDefaultSecretCodec())
    const sessionPath = resolveCoseatCloudSessionPath(options)
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const attemptedRefreshToken = session.refreshToken
        const response = await fetchImpl(`${apiBaseUrl}/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: attemptedRefreshToken }),
          signal: AbortSignal.timeout(10_000)
        })
        if (response.status === 401 && attempt === 0) {
          // Sibling process (main <-> orcad) may have just rotated the single-use refresh token on disk.
          await new Promise((resolve) => setTimeout(resolve, 150))
          const reloaded = await loadPersistedCloudSession(options, { forceReload: true })
          if (reloaded && reloaded.refreshToken !== attemptedRefreshToken) {
            session = reloaded
            continue
          }
        }
        if (response.status === 401 || response.status === 403) {
          setLastCloudAuthError(
            response.status === 403
              ? 'Your Coseat account has been suspended.'
              : 'Session expired. Please sign in again.'
          )
          await clearStoredCloudSession(options)
          return null
        }
        if (!response.ok) {
          return null
        }
        const parsed = TokenResponseSchema.safeParse(await response.json())
        if (!parsed.success) {
          return null
        }
        session.apiBaseUrl = apiBaseUrl
        session.accessToken = parsed.data.accessToken
        session.accessExpiresAtMs = Date.now() + parsed.data.expiresInSeconds * 1000
        session.refreshToken = parsed.data.refreshToken
        session.user = parsed.data.user
        session.quota = parsed.data.quota ?? session.quota
        setLastCloudAuthError(null)
        await persistCloudSession(session, sessionPath, codec)
        return session.accessToken
      }
      return null
    } catch {
      return null
    }
  })()
  inFlightRefresh = run
  try {
    return await run
  } finally {
    if (inFlightRefresh === run) {
      inFlightRefresh = null
    }
  }
}

export async function getValidCoseatAccessToken(
  options: CoseatCloudRuntimeOptions & { forceRefresh?: boolean } = {}
): Promise<{ accessToken: string; apiBaseUrl: string } | null> {
  const session = await loadPersistedCloudSession(options)
  if (!session) {
    return null
  }
  const apiBaseUrl = options.apiBaseUrl ?? resolveCoseatCloudApiUrl(options.env)
  if (
    !options.forceRefresh &&
    session.accessToken &&
    session.accessExpiresAtMs - ACCESS_REFRESH_BUFFER_MS > Date.now()
  ) {
    return { accessToken: session.accessToken, apiBaseUrl }
  }
  const freshToken = await refreshCoseatAccessToken({ ...options, apiBaseUrl })
  return freshToken ? { accessToken: freshToken, apiBaseUrl } : null
}

export async function getCoseatCloudAccountStatus(
  options: CoseatCloudRuntimeOptions & { refreshRemote?: boolean } = {}
): Promise<CoseatCloudAccountStatus> {
  const apiBaseUrl = options.apiBaseUrl ?? resolveCoseatCloudApiUrl(options.env)
  const session = await loadPersistedCloudSession(options)
  if (!session) {
    return {
      apiBaseUrl,
      signedIn: false,
      user: null,
      quota: null,
      announcementText: null,
      lastError: getLastCloudAuthError()
    }
  }
  if (options.refreshRemote) {
    const valid = await getValidCoseatAccessToken({ ...options, apiBaseUrl })
    if (valid) {
      try {
        const fetchImpl = options.fetchImpl ?? fetch
        const res = await fetchImpl(`${apiBaseUrl}/v1/auth/me`, {
          headers: { Authorization: `Bearer ${valid.accessToken}` },
          signal: AbortSignal.timeout(8_000)
        })
        if (res.ok) {
          const parsed = MeResponseSchema.safeParse(await res.json())
          if (parsed.success) {
            session.user = parsed.data.user
            session.quota = parsed.data.quota ?? session.quota
            session.announcementText = parsed.data.announcementText ?? null
            setLastCloudAuthError(null)
          }
        }
      } catch {
        // Retain cached snapshot when offline.
      }
    }
  }
  const current = getCachedCloudSession()
  return {
    apiBaseUrl,
    signedIn: current !== null,
    user: current?.user ?? null,
    quota: current?.quota ?? null,
    announcementText: current?.announcementText ?? null,
    lastError: getLastCloudAuthError()
  }
}

export async function signInCoseatCloudAccount(
  options: CoseatCloudRuntimeOptions = {}
): Promise<CoseatCloudAccountStatus> {
  const apiBaseUrl = options.apiBaseUrl ?? resolveCoseatCloudApiUrl(options.env)
  const fetchImpl = options.fetchImpl ?? fetch
  const openExternal = options.openExternal ?? defaultOpenExternal
  const codec = options.secretCodec ?? (await resolveDefaultSecretCodec())
  const sessionPath = resolveCoseatCloudSessionPath(options)
  const state = randomBytes(16).toString('base64url')
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')

  const callbackResult = await waitForCoseatLoopbackCallback({
    apiBaseUrl,
    state,
    codeChallenge,
    timeoutMs: options.signInTimeoutMs ?? DEFAULT_SIGN_IN_TIMEOUT_MS,
    openExternal
  })

  const exchangeRes = await fetchImpl(`${apiBaseUrl}/v1/auth/desktop/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: callbackResult.code,
      codeVerifier,
      redirectUri: callbackResult.redirectUri,
      deviceName: os.hostname(),
      platform: process.platform
    }),
    signal: AbortSignal.timeout(10_000)
  })
  if (!exchangeRes.ok) {
    const detail = await exchangeRes.text().catch(() => '')
    throw new Error(`Sign-in exchange failed (${exchangeRes.status}): ${detail.slice(0, 120)}`)
  }
  const parsed = TokenResponseSchema.safeParse(await exchangeRes.json())
  if (!parsed.success) {
    throw new Error('Unexpected sign-in response from Coseat server.')
  }
  const nextSession = {
    apiBaseUrl,
    accessToken: parsed.data.accessToken,
    accessExpiresAtMs: Date.now() + parsed.data.expiresInSeconds * 1000,
    refreshToken: parsed.data.refreshToken,
    user: parsed.data.user,
    quota: parsed.data.quota ?? null,
    announcementText: null
  }
  setCachedCloudSession(nextSession, sessionPath)
  setLastCloudAuthError(null)
  await persistCloudSession(nextSession, sessionPath, codec)
  return getCoseatCloudAccountStatus({ ...options, apiBaseUrl })
}

export { updateCoseatCloudProfile } from './coseat-cloud-profile-sync'

export async function signOutCoseatCloudAccount(
  options: CoseatCloudRuntimeOptions = {}
): Promise<CoseatCloudAccountStatus> {
  const apiBaseUrl = options.apiBaseUrl ?? resolveCoseatCloudApiUrl(options.env)
  const fetchImpl = options.fetchImpl ?? fetch
  const session = await loadPersistedCloudSession(options)
  if (session) {
    await fetchImpl(`${apiBaseUrl}/v1/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {})
      },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
      signal: AbortSignal.timeout(5_000)
    }).catch(() => undefined)
  }
  setLastCloudAuthError(null)
  await clearStoredCloudSession(options)
  return {
    apiBaseUrl,
    signedIn: false,
    user: null,
    quota: null,
    announcementText: null,
    lastError: null
  }
}
