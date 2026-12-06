import { randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as z from 'zod'
import {
  DEFAULT_SMART_ROUTER_MAX_RESPONDERS,
  DEFAULT_SMART_ROUTER_MODEL,
  DEFAULT_SMART_ROUTER_THRESHOLD,
  type SmartRouterApiKeySource,
  type SmartRouterConfigUpdateInput,
  type SmartRouterConfigView
} from '../../shared/external-agents/smart-router-types'
import { getCoseatCloudAccountStatus, getValidCoseatAccessToken } from './coseat-cloud-auth'

const SmartRouterFileSchema = z.object({
  maxResponders: z.number().optional()
})

type SmartRouterFileData = z.infer<typeof SmartRouterFileSchema>

export type LoadedSmartRouterConfig = {
  apiKey: string | null
  endpointUrl: string
  model: string
  threshold: number
  maxResponders: number
  source?: SmartRouterApiKeySource
}

export function defaultSmartRouterConfigPath(): string {
  return path.join(os.homedir(), '.coseat', 'smart-router.json')
}

function legacySmartRouterConfigPath(): string {
  return path.join(os.homedir(), '.orca', 'smart-router.json')
}

export function resolveSmartRouterConfigPath(options?: {
  configPath?: string
  env?: NodeJS.ProcessEnv
}): string {
  const env = options?.env ?? process.env
  return (
    options?.configPath ??
    (env.COSEAT_SMART_ROUTER_CONFIG?.trim() ||
      env.ORCA_SMART_ROUTER_CONFIG?.trim() ||
      defaultSmartRouterConfigPath())
  )
}

export function validateSmartRouterEndpointUrl(raw: string): string {
  const parsed = new URL(raw.trim())
  const isLocal =
    parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1'
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error(
      'Smart router endpoint URL must use HTTPS (or localhost for local development).'
    )
  }
  return parsed.toString()
}

function clampMaxResponders(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_SMART_ROUTER_MAX_RESPONDERS
  }
  return Math.min(10, Math.max(1, Math.trunc(value)))
}

async function readSmartRouterFileIfExists(
  configPath: string
): Promise<SmartRouterFileData | null> {
  try {
    const raw = await readFile(configPath, 'utf8')
    const parsed = SmartRouterFileSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : {}
  } catch {
    return null
  }
}

async function readSmartRouterFile(options: {
  configPath: string
  allowLegacyFallback: boolean
}): Promise<SmartRouterFileData> {
  const primary = await readSmartRouterFileIfExists(options.configPath)
  if (primary !== null) {
    return primary
  }
  if (options.allowLegacyFallback) {
    const legacy = await readSmartRouterFileIfExists(legacySmartRouterConfigPath())
    if (legacy !== null) {
      return legacy
    }
  }
  return {}
}

async function loadSmartRouterFileContext(options?: {
  configPath?: string
  env?: NodeJS.ProcessEnv
}): Promise<{ env: NodeJS.ProcessEnv; configPath: string; fileData: SmartRouterFileData }> {
  const env = options?.env ?? process.env
  const hasExplicitPath = Boolean(
    options?.configPath ||
    env.COSEAT_SMART_ROUTER_CONFIG?.trim() ||
    env.ORCA_SMART_ROUTER_CONFIG?.trim()
  )
  const configPath = resolveSmartRouterConfigPath({ configPath: options?.configPath, env })
  const fileData = await readSmartRouterFile({
    configPath,
    allowLegacyFallback: !hasExplicitPath
  })
  return { env, configPath, fileData }
}

export async function loadSmartRouterConfig(options?: {
  configPath?: string
  env?: NodeJS.ProcessEnv
}): Promise<LoadedSmartRouterConfig> {
  const { env, fileData } = await loadSmartRouterFileContext(options)
  const maxResponders = clampMaxResponders(fileData.maxResponders)
  const cloud = await getValidCoseatAccessToken({ env })
  if (cloud) {
    return {
      apiKey: cloud.accessToken,
      endpointUrl: `${cloud.apiBaseUrl}/v1/smart-router/systemone`,
      model: DEFAULT_SMART_ROUTER_MODEL,
      threshold: DEFAULT_SMART_ROUTER_THRESHOLD,
      maxResponders,
      source: 'coseat_cloud'
    }
  }
  return {
    apiKey: null,
    endpointUrl: '',
    model: DEFAULT_SMART_ROUTER_MODEL,
    threshold: DEFAULT_SMART_ROUTER_THRESHOLD,
    maxResponders,
    source: 'none'
  }
}

export async function inspectSmartRouterConfig(options?: {
  configPath?: string
  env?: NodeJS.ProcessEnv
}): Promise<SmartRouterConfigView> {
  const { env, fileData } = await loadSmartRouterFileContext(options)
  const maxResponders = clampMaxResponders(fileData.maxResponders)
  const cloudAccount = await getCoseatCloudAccountStatus({ env })

  return {
    configured: cloudAccount.signedIn,
    apiKeySource: cloudAccount.signedIn ? 'coseat_cloud' : 'none',
    cloudQuota: cloudAccount.signedIn ? cloudAccount.quota : null,
    maxResponders
  }
}

export async function saveSmartRouterConfig(
  input: SmartRouterConfigUpdateInput,
  options?: {
    configPath?: string
    env?: NodeJS.ProcessEnv
  }
): Promise<SmartRouterConfigView> {
  const { env, configPath, fileData: existing } = await loadSmartRouterFileContext(options)
  const next: SmartRouterFileData = {}
  if (typeof existing.maxResponders === 'number') {
    next.maxResponders = clampMaxResponders(existing.maxResponders)
  }

  if (input.maxResponders === null) {
    delete next.maxResponders
  } else if (typeof input.maxResponders === 'number') {
    next.maxResponders = clampMaxResponders(input.maxResponders)
  }

  const dir = path.dirname(configPath)
  await mkdir(dir, { recursive: true })
  const tempPath = path.join(dir, `.smart-router.${randomBytes(6).toString('hex')}.tmp`)
  const serialized = `${JSON.stringify(next, null, 2)}\n`

  try {
    await writeFile(tempPath, serialized, { encoding: 'utf8', mode: 0o600 })
    if (process.platform !== 'win32') {
      await chmod(tempPath, 0o600).catch(() => undefined)
    }
    await rename(tempPath, configPath)
    if (process.platform !== 'win32') {
      await chmod(configPath, 0o600).catch(() => undefined)
    }
  } catch (error) {
    await unlink(tempPath).catch(() => undefined)
    throw error
  }

  return inspectSmartRouterConfig({ configPath, env })
}
