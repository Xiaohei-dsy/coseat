import { randomUUID } from 'node:crypto'
import {
  chmod,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  stat,
  unlink,
  writeFile
} from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import { normalizeRuntimePathForComparison } from '../../../../shared/file-access/cross-platform-path'
import { resolveSessionFilePath } from '../../../native-chat/session-file-resolver'
import { copyCodexRolloutWithoutOverwrite } from '../../history/rollouts/codex-rollout-copy'
import { codexDatedRolloutRelativePath } from '../../history/resume/codex-session-resume-home'
import { syncSystemConfigIntoManagedCodexHome } from '../settings/codex-config-mirror'
import { getSystemCodexHomePath, syncSystemCodexResourcesIntoManagedHome } from './codex-home-paths'

export const BOT_ISOLATED_CODEX_HOME_DIR_NAME = 'im-bot-codex-home'

/**
 * 本地 Codex 助手独立 CODEX_HOME 开关（默认关闭）。
 * 关闭时与系统 ~/.codex 共享会话与配置，避免双份 auth.json 刷新冲突及配置漂移；
 * 若与官方 Codex 桌面端出现 `already has an active writer` 写锁冲突，可设 `ORCA_ISOLATE_BOT_CODEX_HOME=1` 启用。
 */
export const BOT_ISOLATED_CODEX_HOME_ENV = 'ORCA_ISOLATE_BOT_CODEX_HOME'
export const DEFAULT_ENABLE_BOT_ISOLATED_CODEX_HOME = false

const PRIVATE_BOT_CODEX_DIRS = ['sessions', 'archived_sessions', 'thread-writer-locks'] as const

const inFlightPreparations = new Map<string, Promise<string>>()

export function isBotIsolatedCodexHomeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env[BOT_ISOLATED_CODEX_HOME_ENV]?.trim().toLowerCase()
  if (raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on') {
    return true
  }
  if (raw === '0' || raw === 'false' || raw === 'no' || raw === 'off') {
    return false
  }
  return DEFAULT_ENABLE_BOT_ISOLATED_CODEX_HOME
}

export function resolveBotIsolatedCodexHomePath(profileUserDataPath: string): string {
  return join(profileUserDataPath, BOT_ISOLATED_CODEX_HOME_DIR_NAME)
}

export function isBotIsolatedCodexHomePath(homePath: string | null | undefined): boolean {
  const trimmed = homePath?.trim()
  if (!trimmed) {
    return false
  }
  const name = basename(resolve(trimmed))
  return process.platform === 'win32'
    ? name.toLowerCase() === BOT_ISOLATED_CODEX_HOME_DIR_NAME
    : name === BOT_ISOLATED_CODEX_HOME_DIR_NAME
}

async function ensurePrivateDirectory(dirPath: string): Promise<void> {
  try {
    const info = await lstat(dirPath)
    if (info.isSymbolicLink()) {
      await unlink(dirPath)
      await mkdir(dirPath, { recursive: true, mode: 0o700 })
    }
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      await mkdir(dirPath, { recursive: true, mode: 0o700 })
      return
    }
    throw error
  }
}

async function syncAuthJsonFromSource(sourceHome: string, isolatedHome: string): Promise<void> {
  const sourceAuth = join(sourceHome, 'auth.json')
  const targetAuth = join(isolatedHome, 'auth.json')
  let sourceStat
  try {
    sourceStat = await stat(sourceAuth)
    if (!sourceStat.isFile()) {
      return
    }
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return
    }
    console.warn('[bot-isolated-codex-home] Failed to stat source auth.json:', error)
    return
  }

  let targetExists = false
  try {
    const targetStat = await stat(targetAuth)
    if (targetStat.isFile()) {
      targetExists = true
      if (sourceStat.mtimeMs <= targetStat.mtimeMs) {
        return
      }
    }
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      console.warn('[bot-isolated-codex-home] Failed to stat isolated auth.json:', error)
      return
    }
  }

  const tempPath = join(isolatedHome, `.auth.json.tmp-${randomUUID()}`)
  try {
    const content = await readFile(sourceAuth)
    await writeFile(tempPath, content, { mode: 0o600 })
    if (process.platform !== 'win32') {
      await chmod(tempPath, 0o600)
    }
    await rename(tempPath, targetAuth)
  } catch (error) {
    await unlink(tempPath).catch(() => undefined)
    if (!targetExists) {
      console.warn('[bot-isolated-codex-home] Failed to sync auth.json into isolated home:', error)
    }
  }
}

async function runPrepareBotIsolatedCodexHome(input: {
  sourceHome: string
  isolatedHome: string
  skipSystemResourceSync?: boolean
}): Promise<string> {
  const { sourceHome, isolatedHome } = input
  await mkdir(isolatedHome, { recursive: true, mode: 0o700 })
  for (const dirName of PRIVATE_BOT_CODEX_DIRS) {
    await ensurePrivateDirectory(join(isolatedHome, dirName))
  }
  await syncAuthJsonFromSource(sourceHome, isolatedHome)
  if (!input.skipSystemResourceSync) {
    syncSystemCodexResourcesIntoManagedHome(isolatedHome)
  }
  syncSystemConfigIntoManagedCodexHome({
    runtimeHomePath: isolatedHome,
    systemHomePath: sourceHome || getSystemCodexHomePath()
  })
  return isolatedHome
}

export async function prepareBotIsolatedCodexHome(input: {
  sourceHome: string
  isolatedHome: string
  skipSystemResourceSync?: boolean
}): Promise<string> {
  const key = normalizeRuntimePathForComparison(input.isolatedHome)
  const existing = inFlightPreparations.get(key)
  if (existing) {
    return existing
  }
  const task = runPrepareBotIsolatedCodexHome(input).finally(() => {
    if (inFlightPreparations.get(key) === task) {
      inFlightPreparations.delete(key)
    }
  })
  inFlightPreparations.set(key, task)
  return task
}

/** Copies a Codex rollout as an independent file (never hardlinked) so the old home's lock cannot block resume. */
export async function copyCodexThreadIntoIsolatedHome(args: {
  threadId: string
  fromHome: string
  toHome: string
}): Promise<boolean> {
  const existingInTarget = await resolveSessionFilePath('codex', args.threadId, {
    codexSessionsDirs: [join(args.toHome, 'sessions')],
    strictErrors: true
  })
  if (existingInTarget) {
    return false
  }
  const found =
    (await resolveSessionFilePath('codex', args.threadId, {
      codexSessionsDirs: [join(args.fromHome, 'sessions')]
    })) ?? (await resolveSessionFilePath('codex', args.threadId))
  if (!found) {
    return false
  }
  const sourceRealPath = await realpath(found)
  const sourceHomeRoot = resolve(sourceRealPath, '../../../../..')
  const relativePath = codexDatedRolloutRelativePath(
    join(sourceHomeRoot, 'sessions'),
    sourceRealPath
  )
  if (!relativePath) {
    return false
  }
  const targetPath = join(args.toHome, 'sessions', relativePath)
  await mkdir(dirname(targetPath), { recursive: true })
  await copyCodexRolloutWithoutOverwrite(sourceRealPath, targetPath)
  return true
}
