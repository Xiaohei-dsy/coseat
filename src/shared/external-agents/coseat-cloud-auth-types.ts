import * as z from 'zod'

export const DEFAULT_COSEAT_CLOUD_API_URL = 'https://api.coseat.chat'

export const COSEAT_HANDLE_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/
export const MAX_COSEAT_DISPLAY_NAME_LENGTH = 32
export const MAX_COSEAT_STATUS_TEXT_LENGTH = 40
export const MAX_COSEAT_AVATAR_DATA_URL_LENGTH = 65_536

export const CoseatCloudUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().nullable(),
  handle: z.string().default(''),
  displayName: z.string().min(1),
  avatarUrl: z.string().nullable(),
  statusText: z.string().default(''),
  role: z.enum(['user', 'admin']),
  status: z.enum(['active', 'banned'])
})
export type CoseatCloudUser = z.infer<typeof CoseatCloudUserSchema>

export const CoseatCloudUpdateProfileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(MAX_COSEAT_DISPLAY_NAME_LENGTH).optional(),
  handle: z.string().trim().regex(COSEAT_HANDLE_REGEX).optional(),
  statusText: z.string().trim().max(MAX_COSEAT_STATUS_TEXT_LENGTH).optional(),
  avatarUrl: z.string().trim().max(MAX_COSEAT_AVATAR_DATA_URL_LENGTH).nullable().optional()
})
export type CoseatCloudUpdateProfileInput = z.infer<typeof CoseatCloudUpdateProfileInputSchema>

export const CoseatCloudQuotaSchema = z.object({
  enabled: z.boolean(),
  dateUtc: z.string(),
  used: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative()
})
export type CoseatCloudQuota = z.infer<typeof CoseatCloudQuotaSchema>

export type CoseatCloudAccountStatus = {
  apiBaseUrl: string
  signedIn: boolean
  user: CoseatCloudUser | null
  quota: CoseatCloudQuota | null
  announcementText: string | null
  lastError: string | null
}

export const CoseatCloudGetAccountInputSchema = z.object({
  refreshRemote: z.boolean().optional()
})
export type CoseatCloudGetAccountInput = z.infer<typeof CoseatCloudGetAccountInputSchema>
