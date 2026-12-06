import { createHash } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import path from 'node:path'
import type {
  CoseatSocialAttachmentRef,
  CoseatSocialGroupFile
} from '../../shared/external-agents/coseat-social-types'

const MAX_SYNC_FILES = 50
const MAX_OUTBOX_FILES = 5
const MAX_FILE_BYTES = 5 * 1024 * 1024

export type SyncedGroupFileEntry = {
  attachmentId: string
  fileName: string
  localPath: string
  sizeBytes: number
  uploaderDisplayName: string
}

export type OutboxFileSnapshot = ReadonlyMap<string, { size: number; mtimeMs: number }>

export type CollectedOutboxFile = {
  fileName: string
  localPath: string
  mimeType: string
  base64Data: string
}

const EXT_MIME_MAP: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.ts': 'text/plain',
  '.tsx': 'text/plain',
  '.js': 'text/plain',
  '.py': 'text/plain',
  '.zip': 'application/zip'
}

export function sanitizeMirroredFileName(rawName: string): string {
  const base = Array.from(path.basename(rawName || 'file'))
    .map((ch) => {
      const code = ch.charCodeAt(0)
      return code < 32 || code === 127 ? '_' : ch
    })
    .join('')
    .replace(/[/\\:*?"<>|]/g, '_')
  const cleaned = base.replace(/^\.+/, '').trim().slice(0, 120)
  return cleaned || 'file'
}

function disambiguateFileName(name: string, attachmentId: string, used: Set<string>): string {
  const lower = name.toLowerCase()
  if (!used.has(lower)) {
    used.add(lower)
    return name
  }
  const ext = path.extname(name)
  const stem = ext ? name.slice(0, -ext.length) : name
  const candidate = `${stem}-${attachmentId.slice(0, 6)}${ext}`
  used.add(candidate.toLowerCase())
  return candidate
}

function sha256OfFile(filePath: string): string | null {
  try {
    return createHash('sha256').update(readFileSync(filePath)).digest('hex')
  } catch {
    return null
  }
}

export async function syncCloudFilesToSandbox(input: {
  sandboxDir: string
  files: readonly CoseatSocialGroupFile[]
  downloadBuffer: (attachmentId: string) => Promise<{ buffer: Buffer; mimeType: string }>
}): Promise<{
  groupFilesDir: string
  outboxDir: string
  syncedFiles: SyncedGroupFileEntry[]
}> {
  const groupFilesDir = path.resolve(input.sandboxDir, 'group-files')
  const outboxDir = path.resolve(input.sandboxDir, 'outbox')
  mkdirSync(groupFilesDir, { recursive: true })
  mkdirSync(outboxDir, { recursive: true })

  const usedNames = new Set<string>()
  const keptNames = new Set<string>()
  const syncedFiles: SyncedGroupFileEntry[] = []

  for (const file of input.files.slice(0, MAX_SYNC_FILES)) {
    if (file.sizeBytes <= 0 || file.sizeBytes > MAX_FILE_BYTES) {
      continue
    }
    const safeName = disambiguateFileName(
      sanitizeMirroredFileName(file.fileName),
      file.attachmentId,
      usedNames
    )
    const targetPath = path.resolve(groupFilesDir, safeName)
    if (!targetPath.startsWith(groupFilesDir + path.sep)) {
      continue
    }
    keptNames.add(safeName)

    const existingHash = existsSync(targetPath) ? sha256OfFile(targetPath) : null
    if (!existingHash || existingHash !== file.sha256) {
      try {
        const { buffer } = await input.downloadBuffer(file.attachmentId)
        if (buffer.length > 0 && buffer.length <= MAX_FILE_BYTES) {
          writeFileSync(targetPath, buffer)
        }
      } catch {
        if (!existsSync(targetPath)) {
          continue
        }
      }
    }

    syncedFiles.push({
      attachmentId: file.attachmentId,
      fileName: file.fileName,
      localPath: targetPath,
      sizeBytes: file.sizeBytes,
      uploaderDisplayName: file.uploaderDisplayName
    })
  }

  try {
    for (const existing of readdirSync(groupFilesDir)) {
      if (!keptNames.has(existing)) {
        const stalePath = path.resolve(groupFilesDir, existing)
        if (stalePath.startsWith(groupFilesDir + path.sep)) {
          try {
            unlinkSync(stalePath)
          } catch {
            // Ignore cleanup failure
          }
        }
      }
    }
  } catch {
    // Ignore readdir failure
  }

  return { groupFilesDir, outboxDir, syncedFiles }
}

export function snapshotOutboxFiles(outboxDir: string): OutboxFileSnapshot {
  const map = new Map<string, { size: number; mtimeMs: number }>()
  if (!existsSync(outboxDir)) {
    return map
  }
  for (const name of readdirSync(outboxDir)) {
    if (name.startsWith('.')) {
      continue
    }
    const full = path.resolve(outboxDir, name)
    try {
      const stat = lstatSync(full)
      if (stat.isFile() && !stat.isSymbolicLink()) {
        map.set(name, { size: stat.size, mtimeMs: stat.mtimeMs })
      }
    } catch {
      // Skip unreadable entry
    }
  }
  return map
}

export function collectNewOutboxFiles(
  outboxDir: string,
  before: OutboxFileSnapshot
): CollectedOutboxFile[] {
  if (!existsSync(outboxDir)) {
    return []
  }
  const results: CollectedOutboxFile[] = []
  for (const name of readdirSync(outboxDir)) {
    if (results.length >= MAX_OUTBOX_FILES) {
      break
    }
    if (name.startsWith('.')) {
      continue
    }
    const full = path.resolve(outboxDir, name)
    if (!full.startsWith(outboxDir + path.sep)) {
      continue
    }
    try {
      const stat = lstatSync(full)
      if (!stat.isFile() || stat.isSymbolicLink()) {
        continue
      }
      if (stat.size <= 0 || stat.size > MAX_FILE_BYTES) {
        continue
      }
      const prev = before.get(name)
      if (prev && prev.size === stat.size && prev.mtimeMs === stat.mtimeMs) {
        continue
      }
      const buffer = readFileSync(full)
      if (buffer.length <= 0 || buffer.length > MAX_FILE_BYTES) {
        continue
      }
      const ext = path.extname(name).toLowerCase()
      const mimeType = EXT_MIME_MAP[ext] ?? 'application/octet-stream'
      results.push({
        fileName: sanitizeMirroredFileName(name),
        localPath: full,
        mimeType,
        base64Data: buffer.toString('base64')
      })
    } catch {
      // Skip unreadable file
    }
  }
  return results
}

export async function prepareCollabSandboxFiles(input: {
  sandboxDir: string
  conversationId: string
  listGroupFiles?: (conversationId: string) => Promise<CoseatSocialGroupFile[]>
  downloadAttachmentBuffer?: (attachmentId: string) => Promise<{ buffer: Buffer; mimeType: string }>
}): Promise<{
  groupFilesDir: string | null
  outboxDir: string | null
  syncedFiles: SyncedGroupFileEntry[]
  outboxBefore: OutboxFileSnapshot | null
}> {
  if (!input.downloadAttachmentBuffer) {
    return { groupFilesDir: null, outboxDir: null, syncedFiles: [], outboxBefore: null }
  }
  const cloudFiles = input.listGroupFiles
    ? await input.listGroupFiles(input.conversationId).catch(() => [])
    : []
  const synced = await syncCloudFilesToSandbox({
    sandboxDir: input.sandboxDir,
    files: cloudFiles,
    downloadBuffer: input.downloadAttachmentBuffer
  })
  return { ...synced, outboxBefore: snapshotOutboxFiles(synced.outboxDir) }
}

export async function uploadCollabOutboxFiles(input: {
  conversationId: string
  topicId: string | null
  outboxDir: string | null
  outboxBefore: OutboxFileSnapshot | null
  uploadAttachment?: (args: {
    conversationId: string
    topicId?: string | null
    fileName: string
    mimeType: string
    base64Data: string
  }) => Promise<CoseatSocialAttachmentRef>
}): Promise<string[]> {
  if (!input.outboxDir || !input.outboxBefore || !input.uploadAttachment) {
    return []
  }
  const ids: string[] = []
  for (const outFile of collectNewOutboxFiles(input.outboxDir, input.outboxBefore)) {
    try {
      const ref = await input.uploadAttachment({
        conversationId: input.conversationId,
        topicId: input.topicId,
        fileName: outFile.fileName,
        mimeType: outFile.mimeType,
        base64Data: outFile.base64Data
      })
      ids.push(ref.attachmentId)
    } catch {
      // Do not fail assistant reply if one outbox upload fails
    }
  }
  return ids
}
