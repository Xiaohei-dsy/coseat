import { randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as z from 'zod'
import {
  CoseatCloudQuotaSchema,
  CoseatCloudUserSchema,
  DEFAULT_COSEAT_CLOUD_API_URL,
  type CoseatCloudQuota,
  type CoseatCloudUser
} from '../../shared/external-agents/coseat-cloud-auth-types'

declare global {
  var COSEAT_BUILD_CLOUD_API_URL: string | null | undefined
}

const PersistedSessionSchema = z.object({
  apiBaseUrl: z.string(),
  encryptedRefreshToken: z.string().optional(),
  plaintextRefreshToken: z.string().optional(),
  user: CoseatCloudUserSchema,
  quota: CoseatCloudQuotaSchema.nullable().optional()
})

export type CoseatSecretCodec = {
  encrypt(plaintext: string): Promise<{ encrypted?: string; plaintext?: string }>
  decrypt(record: { encrypted?: string; plaintext?: string }): Promise<string | null>
}

export type CoseatCloudRuntimeOptions = {
  apiBaseUrl?: string
  sessionPath?: string
  env?: NodeJS.ProcessEnv
  fetchImpl?: typeof fetch
  openExternal?: (url: string) => Promise<void>
  secretCodec?: CoseatSecretCodec
  signInTimeoutMs?: number
}

export type InMemoryCloudSession = {
  apiBaseUrl: string
  accessToken: string | null
  accessExpiresAtMs: number
  refreshToken: string
  user: CoseatCloudUser
  quota: CoseatCloudQuota | null
  announcementText: string | null
}

let cachedSession: InMemoryCloudSession | null = null
let cachedSessionPath: string | null = null
let lastAuthError: string | null = null

function normalizeApiBaseUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) {
    return null
  }
  try {
    const parsed = new URL(trimmed)
    const isLocal =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1'
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
      return null
    }
    return trimmed.replace(/\/+$/, '')
  } catch {
    return null
  }
}

export function resolveCoseatCloudApiUrl(
  env: Record<string, string | undefined> = process.env
): string {
  if (env.COSEAT_CLOUD_API_URL !== undefined) {
    return normalizeApiBaseUrl(env.COSEAT_CLOUD_API_URL) ?? DEFAULT_COSEAT_CLOUD_API_URL
  }
  const buildInjected =
    typeof COSEAT_BUILD_CLOUD_API_URL !== 'undefined'
      ? COSEAT_BUILD_CLOUD_API_URL
      : globalThis.COSEAT_BUILD_CLOUD_API_URL
  return normalizeApiBaseUrl(buildInjected) ?? DEFAULT_COSEAT_CLOUD_API_URL
}

export function resolveCoseatCloudSessionPath(options?: {
  sessionPath?: string
  env?: NodeJS.ProcessEnv
}): string {
  const env = options?.env ?? process.env
  return (
    options?.sessionPath ??
    (env.COSEAT_CLOUD_SESSION_PATH?.trim() ||
      path.join(os.homedir(), '.coseat', 'cloud-session.json'))
  )
}

export async function resolveDefaultSecretCodec(): Promise<CoseatSecretCodec> {
  if (process.versions.electron) {
    try {
      const electron = await import('electron')
      if (electron.safeStorage?.isEncryptionAvailable?.()) {
        return {
          async encrypt(plaintext) {
            return { encrypted: electron.safeStorage.encryptString(plaintext).toString('base64') }
          },
          async decrypt(record) {
            if (record.encrypted) {
              return electron.safeStorage.decryptString(Buffer.from(record.encrypted, 'base64'))
            }
            return record.plaintext ?? null
          }
        }
      }
    } catch {
      // Fall back when Electron safeStorage is unavailable.
    }
  }
  return {
    async encrypt(plaintext) {
      return { plaintext }
    },
    async decrypt(record) {
      return record.plaintext ?? null
    }
  }
}

export function getCachedCloudSession(): InMemoryCloudSession | null {
  return cachedSession
}

export function setCachedCloudSession(
  session: InMemoryCloudSession | null,
  sessionPath: string | null
): void {
  cachedSession = session
  cachedSessionPath = sessionPath
}

export function getLastCloudAuthError(): string | null {
  return lastAuthError
}

export function setLastCloudAuthError(message: string | null): void {
  lastAuthError = message
}

export async function persistCloudSession(
  session: InMemoryCloudSession,
  sessionPath: string,
  codec: CoseatSecretCodec
): Promise<void> {
  const encoded = await codec.encrypt(session.refreshToken)
  const payload = {
    apiBaseUrl: session.apiBaseUrl,
    ...(encoded.encrypted ? { encryptedRefreshToken: encoded.encrypted } : {}),
    ...(encoded.plaintext ? { plaintextRefreshToken: encoded.plaintext } : {}),
    user: session.user,
    quota: session.quota
  }
  const dir = path.dirname(sessionPath)
  await mkdir(dir, { recursive: true })
  const tempPath = path.join(dir, `.cloud-session.${randomBytes(6).toString('hex')}.tmp`)
  try {
    await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600
    })
    if (process.platform !== 'win32') {
      await chmod(tempPath, 0o600).catch(() => undefined)
    }
    await rename(tempPath, sessionPath)
  } catch (error) {
    await unlink(tempPath).catch(() => undefined)
    throw error
  }
}

export async function loadPersistedCloudSession(
  options: CoseatCloudRuntimeOptions = {},
  readOptions: { forceReload?: boolean } = {}
): Promise<InMemoryCloudSession | null> {
  const sessionPath = resolveCoseatCloudSessionPath(options)
  if (!readOptions.forceReload && cachedSession && cachedSessionPath === sessionPath) {
    return cachedSession
  }
  const codec = options.secretCodec ?? (await resolveDefaultSecretCodec())
  try {
    const raw = await readFile(sessionPath, 'utf8')
    const parsed = PersistedSessionSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      return null
    }
    const refreshToken = await codec.decrypt({
      encrypted: parsed.data.encryptedRefreshToken,
      plaintext: parsed.data.plaintextRefreshToken
    })
    if (!refreshToken) {
      return null
    }
    const prev = cachedSession && cachedSessionPath === sessionPath ? cachedSession : null
    cachedSession = {
      apiBaseUrl: parsed.data.apiBaseUrl,
      accessToken: prev && prev.refreshToken === refreshToken ? prev.accessToken : null,
      accessExpiresAtMs: prev && prev.refreshToken === refreshToken ? prev.accessExpiresAtMs : 0,
      refreshToken,
      user: parsed.data.user,
      quota: parsed.data.quota ?? null,
      announcementText: prev?.announcementText ?? null
    }
    cachedSessionPath = sessionPath
    return cachedSession
  } catch {
    return null
  }
}

export async function clearStoredCloudSession(
  options: CoseatCloudRuntimeOptions = {}
): Promise<void> {
  const sessionPath = resolveCoseatCloudSessionPath(options)
  cachedSession = null
  cachedSessionPath = sessionPath
  await unlink(sessionPath).catch(() => undefined)
}

export function noteCoseatHostedQuotaFromHeaders(headers: Headers): void {
  if (!cachedSession) {
    return
  }
  const limitRaw = headers.get('X-Coseat-Quota-Limit')
  const remainingRaw = headers.get('X-Coseat-Quota-Remaining')
  const usedRaw = headers.get('X-Coseat-Quota-Used')
  const limit = limitRaw !== null ? Number(limitRaw) : Number.NaN
  const remaining = remainingRaw !== null ? Number(remainingRaw) : Number.NaN
  if (!Number.isInteger(limit) || !Number.isInteger(remaining)) {
    return
  }
  const used =
    usedRaw !== null && Number.isInteger(Number(usedRaw))
      ? Number(usedRaw)
      : Math.max(0, limit - remaining)
  cachedSession.quota = {
    enabled: true,
    dateUtc: new Date().toISOString().slice(0, 10),
    used,
    limit,
    remaining
  }
}
