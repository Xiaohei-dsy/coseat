import {
  copyFile,
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  unlink,
  writeFile
} from 'node:fs/promises'
import path from 'node:path'
import { errnoCodeOrUnknown } from '../../shared/errors/errno-code'
import {
  GROUP_WORKSPACE_IMAGE_PREVIEW_MAX_BYTES,
  GROUP_WORKSPACE_LIST_MAX_ENTRIES,
  GROUP_WORKSPACE_TEXT_PREVIEW_MAX_BYTES,
  GROUP_WORKSPACE_UPLOAD_MAX_BYTES,
  type GroupWorkspaceFileEntry,
  type GroupWorkspaceFilePreview
} from '../../shared/external-agents/group-workspace-types'
import {
  ensureGroupSharedDir,
  isWithinRoot,
  resolveContainedPath,
  toPosixRelative
} from './group-workspace-paths'

export {
  checkDirectoryExists,
  ensureGroupSharedDir,
  resolveContainedPath,
  resolveGroupSharedDir
} from './group-workspace-paths'

const IGNORED_FILE_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini'])
const IGNORED_PROJECT_NAMES = new Set([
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
const MARKDOWN_EXTENSIONS = new Set(['.md', '.mdx', '.markdown'])
const FILE_NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base' })

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

const TEXT_EXTENSIONS = new Set(
  '.txt .json .jsonc .yaml .yml .toml .xml .csv .tsv .html .htm .css .scss .less .js .jsx .ts .tsx .mjs .cjs .py .rb .go .rs .java .kt .swift .c .cc .cpp .h .hpp .sh .bash .zsh .fish .sql .graphql .gql .ini .conf .cfg .log .diff .patch .svg .env'.split(
    ' '
  )
)

export async function countGroupSharedFiles(sharedDir: string): Promise<number> {
  const rootReal = await ensureGroupSharedDir(sharedDir)
  const names = await readdir(rootReal)
  return names.filter((name) => !IGNORED_FILE_NAMES.has(name)).length
}

export async function listGroupSharedFiles(
  rootDir: string,
  relativeDir = '',
  options: { createRoot?: boolean; ignoreProjectNoise?: boolean } = {}
): Promise<{ sharedDir: string; entries: GroupWorkspaceFileEntry[] }> {
  const { rootReal, targetPath } = await resolveContainedPath(rootDir, relativeDir, {
    allowRoot: true,
    followTargetSymlink: true,
    createRoot: options.createRoot
  })
  const targetStat = await stat(targetPath)
  if (!targetStat.isDirectory()) {
    throw new Error('Target path is not a directory.')
  }
  const dirents = await readdir(targetPath, { withFileTypes: true })
  const entries: GroupWorkspaceFileEntry[] = []

  for (const dirent of dirents) {
    if (
      IGNORED_FILE_NAMES.has(dirent.name) ||
      (options.ignoreProjectNoise && IGNORED_PROJECT_NAMES.has(dirent.name))
    ) {
      continue
    }
    const fullPath = path.join(targetPath, dirent.name)
    try {
      const resolved = await realpath(fullPath)
      if (!isWithinRoot(rootReal, resolved)) {
        continue
      }
      const info = await stat(resolved)
      entries.push({
        name: dirent.name,
        relativePath: toPosixRelative(rootReal, fullPath),
        fullPath,
        isDirectory: info.isDirectory(),
        bytes: info.isDirectory() ? 0 : info.size,
        mtimeMs: info.mtimeMs
      })
    } catch {
      continue
    }
    if (entries.length >= GROUP_WORKSPACE_LIST_MAX_ENTRIES) {
      break
    }
  }

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1
    }
    return FILE_NAME_COLLATOR.compare(a.name, b.name)
  })

  return { sharedDir: rootReal, entries }
}

export async function readGroupSharedFilePreview(
  rootDir: string,
  relativePath: string,
  options: { createRoot?: boolean } = {}
): Promise<GroupWorkspaceFilePreview> {
  const { rootReal, targetPath } = await resolveContainedPath(rootDir, relativePath, {
    allowRoot: false,
    followTargetSymlink: true,
    createRoot: options.createRoot
  })
  const info = await stat(targetPath)
  if (!info.isFile()) {
    throw new Error('Only files can be previewed.')
  }
  const name = path.basename(targetPath)
  const relPosix = toPosixRelative(rootReal, targetPath)
  const ext = path.extname(name).toLowerCase()

  const imageMime = IMAGE_MIME_BY_EXT[ext]
  if (imageMime) {
    if (info.size > GROUP_WORKSPACE_IMAGE_PREVIEW_MAX_BYTES) {
      return {
        kind: 'tooLarge',
        name,
        relativePath: relPosix,
        fullPath: targetPath,
        bytes: info.size,
        limitBytes: GROUP_WORKSPACE_IMAGE_PREVIEW_MAX_BYTES
      }
    }
    const bytes = await readFile(targetPath)
    return {
      kind: 'image',
      name,
      relativePath: relPosix,
      fullPath: targetPath,
      bytes: bytes.byteLength,
      mimeType: imageMime,
      dataUrl: `data:${imageMime};base64,${bytes.toString('base64')}`
    }
  }

  const isMarkdown = MARKDOWN_EXTENSIONS.has(ext)
  if (!isMarkdown && !TEXT_EXTENSIONS.has(ext) && ext !== '') {
    return {
      kind: 'unsupported',
      name,
      relativePath: relPosix,
      fullPath: targetPath,
      bytes: info.size
    }
  }
  if (info.size > GROUP_WORKSPACE_TEXT_PREVIEW_MAX_BYTES) {
    return {
      kind: 'tooLarge',
      name,
      relativePath: relPosix,
      fullPath: targetPath,
      bytes: info.size,
      limitBytes: GROUP_WORKSPACE_TEXT_PREVIEW_MAX_BYTES
    }
  }

  const raw = await readFile(targetPath)
  if (ext === '' && raw.includes(0)) {
    return {
      kind: 'unsupported',
      name,
      relativePath: relPosix,
      fullPath: targetPath,
      bytes: info.size
    }
  }

  return {
    kind: isMarkdown ? 'markdown' : 'text',
    name,
    relativePath: relPosix,
    fullPath: targetPath,
    bytes: raw.byteLength,
    content: raw.toString('utf8')
  }
}

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName.replace(/\\/g, '/')).trim()
  const cleaned = base.replace(/[\0<>:"|?*\r\n]/g, '_')
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error(`Invalid file name: ${rawName}`)
  }
  return cleaned
}

async function allocateUniqueDestination(dirPath: string, fileName: string): Promise<string> {
  const ext = path.extname(fileName)
  const stem = ext ? fileName.slice(0, -ext.length) : fileName
  for (let attempt = 0; attempt < 10_000; attempt += 1) {
    const candidateName = attempt === 0 ? fileName : `${stem} (${attempt})${ext}`
    const candidatePath = path.join(dirPath, candidateName)
    try {
      await lstat(candidatePath)
    } catch (error) {
      if (errnoCodeOrUnknown(error) === 'ENOENT') {
        return candidatePath
      }
      throw error
    }
  }
  throw new Error(`Could not allocate unique file name for ${fileName}`)
}

export async function importFilesIntoGroupSharedDir(
  sharedDir: string,
  input: {
    targetDir?: string
    sourcePaths?: readonly string[]
    uploads?: readonly { name: string; base64: string }[]
  }
): Promise<GroupWorkspaceFileEntry[]> {
  const { rootReal, targetPath: destDir } = await resolveContainedPath(
    sharedDir,
    input.targetDir ?? '',
    { allowRoot: true, followTargetSymlink: true }
  )
  await mkdir(destDir, { recursive: true })
  const imported: GroupWorkspaceFileEntry[] = []

  for (const sourcePath of input.sourcePaths ?? []) {
    const srcStat = await stat(sourcePath)
    if (!srcStat.isFile()) {
      throw new Error(`Only files can be imported: ${path.basename(sourcePath)}`)
    }
    const destPath = await allocateUniqueDestination(
      destDir,
      sanitizeFileName(path.basename(sourcePath))
    )
    await copyFile(sourcePath, destPath)
    const info = await stat(destPath)
    imported.push({
      name: path.basename(destPath),
      relativePath: toPosixRelative(rootReal, destPath),
      fullPath: destPath,
      isDirectory: false,
      bytes: info.size,
      mtimeMs: info.mtimeMs
    })
  }

  for (const upload of input.uploads ?? []) {
    const buffer = Buffer.from(upload.base64, 'base64')
    if (buffer.byteLength > GROUP_WORKSPACE_UPLOAD_MAX_BYTES) {
      throw new Error(
        `File "${upload.name}" exceeds the ${Math.round(GROUP_WORKSPACE_UPLOAD_MAX_BYTES / (1024 * 1024))} MB upload limit.`
      )
    }
    const destPath = await allocateUniqueDestination(destDir, sanitizeFileName(upload.name))
    await writeFile(destPath, buffer)
    const info = await stat(destPath)
    imported.push({
      name: path.basename(destPath),
      relativePath: toPosixRelative(rootReal, destPath),
      fullPath: destPath,
      isDirectory: false,
      bytes: info.size,
      mtimeMs: info.mtimeMs
    })
  }

  return imported
}

export async function deleteGroupSharedFile(
  sharedDir: string,
  relativePath: string
): Promise<void> {
  const { targetPath } = await resolveContainedPath(sharedDir, relativePath, {
    allowRoot: false,
    followTargetSymlink: false
  })
  const info = await lstat(targetPath)
  if (info.isSymbolicLink()) {
    await unlink(targetPath)
    return
  }
  await rm(targetPath, { recursive: true, force: false })
}
