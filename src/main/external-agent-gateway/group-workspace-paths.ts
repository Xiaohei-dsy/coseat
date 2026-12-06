import { mkdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import type { BotGroup } from '../../shared/bots/bot-group'
import { errnoCodeOrUnknown } from '../../shared/errors/errno-code'
import { botHomeFolder } from '../bots/bot-home'

export function resolveGroupSharedDir(group: Pick<BotGroup, 'folder'>, botsRoot?: string): string {
  return path.join(botHomeFolder(group, botsRoot), 'files')
}

export async function ensureGroupSharedDir(sharedDir: string): Promise<string> {
  await mkdir(sharedDir, { recursive: true })
  return realpath(sharedDir)
}

export async function checkDirectoryExists(dirPath: string): Promise<boolean> {
  try {
    const info = await stat(dirPath)
    return info.isDirectory()
  } catch {
    return false
  }
}

export function isWithinRoot(rootReal: string, candidate: string): boolean {
  const rel = path.relative(rootReal, candidate)
  if (rel === '') {
    return true
  }
  return !rel.startsWith('..') && !path.isAbsolute(rel)
}

export function toPosixRelative(rootReal: string, fullPath: string): string {
  return path.relative(rootReal, fullPath).split(path.sep).join('/')
}

function assertSafeRelativeInput(raw: string, allowEmpty: boolean): string {
  if (raw.includes('\0')) {
    throw new Error('Invalid file path.')
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    if (allowEmpty) {
      return ''
    }
    throw new Error('File path is required.')
  }
  if (
    path.isAbsolute(trimmed) ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\') ||
    /^[A-Za-z]:/.test(trimmed)
  ) {
    throw new Error('Absolute paths are not allowed inside the group shared folder.')
  }
  const segments = trimmed.split(/[/\\]+/).filter((segment) => segment.length > 0)
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new Error('Path traversal is not allowed inside the group shared folder.')
  }
  return segments.join(path.sep)
}

export async function resolveContainedPath(
  rootDir: string,
  relativePath: string,
  options: { allowRoot?: boolean; followTargetSymlink?: boolean; createRoot?: boolean } = {}
): Promise<{ rootReal: string; targetPath: string }> {
  const rootReal =
    options.createRoot === false ? await realpath(rootDir) : await ensureGroupSharedDir(rootDir)
  const normalizedRel = assertSafeRelativeInput(relativePath, options.allowRoot === true)
  const targetPath = normalizedRel ? path.resolve(rootReal, normalizedRel) : rootReal
  if (!isWithinRoot(rootReal, targetPath)) {
    throw new Error('Path escapes the group shared folder.')
  }
  if (!options.allowRoot && targetPath === rootReal) {
    throw new Error('Operation cannot target the group shared folder root.')
  }

  let probe = options.followTargetSymlink === false ? path.dirname(targetPath) : targetPath
  while (true) {
    try {
      const resolvedProbe = await realpath(probe)
      if (!isWithinRoot(rootReal, resolvedProbe)) {
        throw new Error('Symlink escapes the group shared folder.')
      }
      break
    } catch (error) {
      if (errnoCodeOrUnknown(error) === 'ENOENT') {
        const parent = path.dirname(probe)
        if (parent === probe) {
          break
        }
        probe = parent
        continue
      }
      throw error
    }
  }

  return { rootReal, targetPath }
}
