import { createHash } from 'node:crypto'
import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import {
  REMOTE_WORKSPACE_MAX_FILE_BYTES,
  REMOTE_WORKSPACE_MAX_SEARCH_RESULTS,
  type RemoteWorkspaceReadResult,
  type RemoteWorkspaceScope,
  type RemoteWorkspaceSearchMatch,
  type RemoteWorkspaceSearchResult
} from '../../shared/external-agents/remote-workspace-types'
import type { GroupWorkspaceFileEntry } from '../../shared/external-agents/group-workspace-types'
import { listGroupSharedFiles } from './group-workspace-files'
import { isWithinRoot, resolveContainedPath, toPosixRelative } from './group-workspace-paths'

const SENSITIVE_ENV_ALLOWLIST = new Set(['.env.example', '.env.sample', '.env.template'])
const SENSITIVE_EXACT_NAMES = new Set([
  '.npmrc',
  '.pypirc',
  '.netrc',
  'id_rsa',
  'id_rsa.pub',
  'id_ed25519',
  'id_ed25519.pub',
  'id_ecdsa',
  'id_dsa'
])
const SENSITIVE_EXTENSIONS = new Set(['.pem', '.key', '.p12', '.pfx'])
const SEARCH_IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'out',
  'build',
  '.next',
  '.turbo',
  '.cache',
  'target',
  '__pycache__',
  '.venv',
  'venv'
])
const MAX_SEARCH_WALK_FILES = 4000
const MAX_SEARCH_FILE_BYTES = 256 * 1024

export class RemoteWorkspaceError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'RemoteWorkspaceError'
  }
}

export function sha256Buffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

export function sha256Text(text: string): string {
  return sha256Buffer(Buffer.from(text, 'utf8'))
}

export function isSensitiveWorkspacePath(relativePosixPath: string): boolean {
  const normalized = relativePosixPath.replace(/\\/g, '/').replace(/^\/+/, '')
  if (!normalized) {
    return false
  }
  const segments = normalized.split('/').filter(Boolean)
  for (const rawSeg of segments) {
    const seg = rawSeg.toLowerCase()
    if (seg === '.git') {
      return true
    }
  }
  const base = (segments.at(-1) ?? '').toLowerCase()
  if (SENSITIVE_EXACT_NAMES.has(base)) {
    return true
  }
  if (base === '.env' || base.startsWith('.env.')) {
    return !SENSITIVE_ENV_ALLOWLIST.has(base)
  }
  const ext = path.extname(base).toLowerCase()
  if (SENSITIVE_EXTENSIONS.has(ext)) {
    return true
  }
  return false
}

export async function resolveSafeRemotePath(
  rootDir: string,
  relativePath: string,
  options: { allowRoot?: boolean; createRoot?: boolean } = {}
): Promise<{ rootReal: string; targetPath: string; relativePosix: string }> {
  let resolved: { rootReal: string; targetPath: string }
  try {
    resolved = await resolveContainedPath(rootDir, relativePath, {
      allowRoot: options.allowRoot ?? false,
      followTargetSymlink: true,
      createRoot: options.createRoot ?? false
    })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Invalid workspace path.'
    throw new RemoteWorkspaceError(400, msg)
  }
  const relativePosix = toPosixRelative(resolved.rootReal, resolved.targetPath)
  if (relativePosix && isSensitiveWorkspacePath(relativePosix)) {
    throw new RemoteWorkspaceError(403, `Access to sensitive path "${relativePosix}" is blocked.`)
  }
  return { ...resolved, relativePosix }
}

export async function listRemoteWorkspaceFiles(
  rootDir: string,
  scope: RemoteWorkspaceScope,
  relativeDir = ''
): Promise<{
  scope: RemoteWorkspaceScope
  dir: string
  entries: Omit<GroupWorkspaceFileEntry, 'fullPath'>[]
}> {
  const safe = await resolveSafeRemotePath(rootDir, relativeDir, {
    allowRoot: true,
    createRoot: scope === 'shared'
  })
  const listed = await listGroupSharedFiles(rootDir, safe.relativePosix, {
    createRoot: scope === 'shared',
    ignoreProjectNoise: scope === 'project'
  })
  const filtered = listed.entries
    .filter((entry) => !isSensitiveWorkspacePath(entry.relativePath))
    .map(({ fullPath: _fullPath, ...rest }) => rest)
  return {
    scope,
    dir: safe.relativePosix,
    entries: filtered
  }
}

export async function readRemoteWorkspaceFile(
  rootDir: string,
  scope: RemoteWorkspaceScope,
  relativePath: string,
  options?: { startLine?: number; endLine?: number }
): Promise<RemoteWorkspaceReadResult> {
  const safe = await resolveSafeRemotePath(rootDir, relativePath, {
    allowRoot: false,
    createRoot: scope === 'shared'
  })
  let info
  try {
    info = await stat(safe.targetPath)
  } catch {
    throw new RemoteWorkspaceError(404, `File not found: ${safe.relativePosix}`)
  }
  if (!info.isFile()) {
    throw new RemoteWorkspaceError(400, `Path is not a file: ${safe.relativePosix}`)
  }
  if (info.size > REMOTE_WORKSPACE_MAX_FILE_BYTES) {
    throw new RemoteWorkspaceError(
      413,
      `File "${safe.relativePosix}" (${info.size} bytes) exceeds the ${REMOTE_WORKSPACE_MAX_FILE_BYTES} byte read limit.`
    )
  }
  const raw = await readFile(safe.targetPath)
  if (raw.includes(0)) {
    throw new RemoteWorkspaceError(415, `Binary file cannot be read as text: ${safe.relativePosix}`)
  }
  const sha256 = sha256Buffer(raw)
  const fullText = raw.toString('utf8')
  const lines = fullText.split(/\r?\n/)
  const totalLines = lines.length
  const startLine = Math.max(1, Math.min(totalLines, options?.startLine ?? 1))
  const endLine = Math.max(startLine, Math.min(totalLines, options?.endLine ?? totalLines))
  const sliced =
    options?.startLine !== undefined || options?.endLine !== undefined
      ? lines.slice(startLine - 1, endLine).join('\n')
      : fullText
  return {
    scope,
    path: safe.relativePosix,
    content: sliced,
    totalLines,
    startLine,
    endLine,
    bytes: raw.byteLength,
    sha256
  }
}

export async function searchRemoteWorkspace(
  rootDir: string,
  input: {
    scope: RemoteWorkspaceScope
    query: string
    pathPrefix?: string
    mode?: 'content' | 'filename' | 'both'
    maxResults?: number
  }
): Promise<RemoteWorkspaceSearchResult> {
  const mode = input.mode ?? 'both'
  const maxResults = Math.min(
    REMOTE_WORKSPACE_MAX_SEARCH_RESULTS,
    Math.max(1, input.maxResults ?? 50)
  )
  const safeStart = await resolveSafeRemotePath(rootDir, input.pathPrefix ?? '', {
    allowRoot: true,
    createRoot: input.scope === 'shared'
  })
  const needle = input.query.toLowerCase()
  const matches: RemoteWorkspaceSearchMatch[] = []
  let truncated = false
  let walkedFiles = 0

  const walk = async (dirPath: string): Promise<void> => {
    if (truncated) {
      return
    }
    let dirents
    try {
      dirents = await readdir(dirPath, { withFileTypes: true })
    } catch {
      return
    }
    for (const dirent of dirents) {
      if (truncated) {
        return
      }
      if (dirent.name === '.DS_Store' || dirent.name === 'Thumbs.db') {
        continue
      }
      if (input.scope === 'project' && SEARCH_IGNORED_DIRS.has(dirent.name)) {
        continue
      }
      const fullPath = path.join(dirPath, dirent.name)
      let realTarget: string
      try {
        realTarget = await realpath(fullPath)
      } catch {
        continue
      }
      if (!isWithinRoot(safeStart.rootReal, realTarget)) {
        continue
      }
      const relPosix = toPosixRelative(safeStart.rootReal, fullPath)
      if (!relPosix || isSensitiveWorkspacePath(relPosix)) {
        continue
      }
      let targetStat
      try {
        targetStat = await stat(realTarget)
      } catch {
        continue
      }
      if (targetStat.isDirectory()) {
        await walk(fullPath)
        continue
      }
      if (!targetStat.isFile()) {
        continue
      }
      walkedFiles += 1
      if (walkedFiles > MAX_SEARCH_WALK_FILES) {
        truncated = true
        return
      }
      if ((mode === 'filename' || mode === 'both') && relPosix.toLowerCase().includes(needle)) {
        matches.push({ path: relPosix, kind: 'filename' })
        if (matches.length >= maxResults) {
          truncated = true
          return
        }
      }
      if ((mode === 'content' || mode === 'both') && targetStat.size <= MAX_SEARCH_FILE_BYTES) {
        let raw: Buffer
        try {
          raw = await readFile(realTarget)
        } catch {
          continue
        }
        if (raw.includes(0)) {
          continue
        }
        const lines = raw.toString('utf8').split(/\r?\n/)
        for (let index = 0; index < lines.length; index += 1) {
          if (lines[index].toLowerCase().includes(needle)) {
            matches.push({
              path: relPosix,
              kind: 'content',
              line: index + 1,
              preview: lines[index].trim().slice(0, 200)
            })
            if (matches.length >= maxResults) {
              truncated = true
              return
            }
          }
        }
      }
    }
  }

  await walk(safeStart.targetPath)
  return {
    scope: input.scope,
    query: input.query,
    truncated,
    matches
  }
}
