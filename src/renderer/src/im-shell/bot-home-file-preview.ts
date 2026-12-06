import { botTarget } from '@/lib/bot-hosts'
import { basename } from '@/lib/path'
import { writeRuntimeFile } from '@/runtime/files/mutations/runtime-file-mutation-client'
import { readRuntimeFileContent } from '@/runtime/files/reads/runtime-file-read-client'
import type { Bot } from '../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES } from '../../../shared/external-agents/group-workspace-types'
import { folderWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import type { ImFileDocument } from './ImFileViewerEditorDialog'

const MARKDOWN_EXTS = new Set(['.md', '.markdown', '.mdx'])

function fileExtensionLower(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot !== -1 ? name.slice(dot).toLowerCase() : ''
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength
}

export async function loadBotHomeFileDocument(args: {
  bot: Bot
  filePath: string
  relativePath: string
}): Promise<ImFileDocument> {
  const { bot, filePath, relativePath } = args
  const worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const name = basename(filePath) || relativePath
  const canOpenInSystem = bot.hostId === LOCAL_EXECUTION_HOST_ID

  const result = await readRuntimeFileContent({
    target: botTarget(bot),
    worktreeId,
    filePath,
    relativePath
  })

  if (result.isImage) {
    const mimeType = result.mimeType ?? 'image/png'
    const dataUrl =
      result.mediaUrl || (result.content ? `data:${mimeType};base64,${result.content}` : '')
    if (dataUrl) {
      return {
        kind: 'image',
        name,
        relativePath,
        fullPath: filePath,
        bytes: result.size ?? result.content.length,
        mimeType,
        dataUrl,
        canOpenInSystem
      }
    }
    return {
      kind: 'unsupported',
      name,
      relativePath,
      fullPath: filePath,
      bytes: result.size ?? 0,
      canOpenInSystem
    }
  }

  if (result.isBinary) {
    return {
      kind: 'unsupported',
      name,
      relativePath,
      fullPath: filePath,
      bytes: result.size ?? 0,
      canOpenInSystem
    }
  }

  const bytes = result.size ?? utf8ByteLength(result.content)
  if (bytes > GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES) {
    return {
      kind: 'tooLarge',
      name,
      relativePath,
      fullPath: filePath,
      bytes,
      limitBytes: GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES,
      canOpenInSystem
    }
  }

  const kind = MARKDOWN_EXTS.has(fileExtensionLower(name)) ? 'markdown' : 'text'
  return {
    kind,
    name,
    relativePath,
    fullPath: filePath,
    bytes,
    content: result.content,
    canOpenInSystem,
    ...(result.readOnly ? { readOnly: true } : {})
  }
}

export async function saveBotHomeFileDocument(args: {
  bot: Bot
  doc: Extract<ImFileDocument, { kind: 'markdown' | 'text' }>
  content: string
}): Promise<ImFileDocument> {
  const { bot, doc, content } = args
  const worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const writeResult = await writeRuntimeFile(
    {
      target: botTarget(bot),
      worktreeId,
      worktreePath: bot.folder
    },
    doc.fullPath,
    content
  )
  if (!writeResult.ok) {
    throw new Error('Could not save file because it changed on disk or is not writable.')
  }
  return {
    ...doc,
    content,
    bytes: utf8ByteLength(content)
  }
}
