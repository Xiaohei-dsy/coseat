import * as z from 'zod'
import {
  CoseatCloudQuotaSchema,
  CoseatCloudUpdateProfileInputSchema,
  CoseatCloudUserSchema,
  type CoseatCloudAccountStatus,
  type CoseatCloudUpdateProfileInput
} from '../../shared/external-agents/coseat-cloud-auth-types'
import { getCoseatCloudAccountStatus, getValidCoseatAccessToken } from './coseat-cloud-auth'
import {
  loadPersistedCloudSession,
  persistCloudSession,
  resolveCoseatCloudApiUrl,
  resolveCoseatCloudSessionPath,
  resolveDefaultSecretCodec,
  setLastCloudAuthError,
  type CoseatCloudRuntimeOptions
} from './coseat-cloud-session-store'

const ProfileResponseSchema = z.object({
  user: CoseatCloudUserSchema,
  quota: CoseatCloudQuotaSchema.nullable().optional()
})

const ProfileErrorBodySchema = z.object({
  error: z.string().optional(),
  code: z.string().optional()
})

export async function updateCoseatCloudProfile(
  input: CoseatCloudUpdateProfileInput,
  options: CoseatCloudRuntimeOptions = {}
): Promise<CoseatCloudAccountStatus> {
  const payload = CoseatCloudUpdateProfileInputSchema.parse(input)
  const apiBaseUrl = options.apiBaseUrl ?? resolveCoseatCloudApiUrl(options.env)
  const fetchImpl = options.fetchImpl ?? fetch
  const codec = options.secretCodec ?? (await resolveDefaultSecretCodec())
  const sessionPath = resolveCoseatCloudSessionPath(options)

  const executePatch = async (accessToken: string): Promise<Response> =>
    fetchImpl(`${apiBaseUrl}/v1/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000)
    })

  let valid = await getValidCoseatAccessToken({ ...options, apiBaseUrl })
  if (!valid) {
    throw new Error('Please sign in to Coseat first.')
  }

  let res = await executePatch(valid.accessToken)
  if (res.status === 401) {
    valid = await getValidCoseatAccessToken({ ...options, apiBaseUrl, forceRefresh: true })
    if (!valid) {
      throw new Error('Session expired. Please sign in again.')
    }
    res = await executePatch(valid.accessToken)
  }

  if (!res.ok) {
    const parsedErr = ProfileErrorBodySchema.safeParse(await res.json().catch(() => null))
    const errBody = parsedErr.success ? parsedErr.data : null
    if (res.status === 409 || errBody?.code === 'handle_taken') {
      throw new Error(`HANDLE_TAKEN: ${errBody?.error || 'This Coseat ID is already taken.'}`)
    }
    throw new Error(errBody?.error || `Failed to update profile (${res.status}).`)
  }

  const parsed = ProfileResponseSchema.safeParse(await res.json())
  if (!parsed.success) {
    throw new Error('Unexpected profile response from Coseat server.')
  }
  const current = await loadPersistedCloudSession(options)
  if (current) {
    current.user = parsed.data.user
    current.quota = parsed.data.quota ?? current.quota
    setLastCloudAuthError(null)
    await persistCloudSession(current, sessionPath, codec)
  }
  return getCoseatCloudAccountStatus({ ...options, apiBaseUrl })
}
