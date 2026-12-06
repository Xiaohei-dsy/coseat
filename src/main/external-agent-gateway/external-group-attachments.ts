import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { BotGroupMessageImage } from '../../shared/bots/bot-group'
import type { BotGroupExternalAsk } from '../../shared/external-agents/external-agent-types'
import { replaceImageReferences } from '../../shared/native-chat/attachments/native-chat-image-reference'
import { maskStorePaths } from '../bots/bot-group-store-path-mask'

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

type StagedAttachment = {
  id: string
  path: string
  name: string
  bytes: number
  allowedAgentIds: Set<string>
  expiresAt: number
}

export function maskOutboundText(text: string): string {
  const maskedStore = maskStorePaths(
    replaceImageReferences(text, () => '[image]'),
    '[image]'
  )
  return maskedStore
    .replace(/\/(?:Users|home)\/[^\s"'`<>]+/g, '[local-path]')
    .replace(/[A-Za-z]:\\[^\s"'`<>]+/g, '[local-path]')
}

export class ExternalAttachmentStaging {
  private readonly attachments = new Map<string, StagedAttachment>()

  stage(
    images: readonly BotGroupMessageImage[] | undefined,
    asks: readonly BotGroupExternalAsk[]
  ): { id: string; name: string; bytes: number }[] {
    if (!images?.length) {
      return []
    }
    const allowed = new Set(asks.map((ask) => ask.externalAgentId))
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000
    return images.map((image) => {
      const id = `att-${randomUUID()}`
      this.attachments.set(id, {
        id,
        path: image.path,
        name: image.name,
        bytes: image.bytes,
        allowedAgentIds: allowed,
        expiresAt
      })
      return { id, name: image.name, bytes: image.bytes }
    })
  }

  async read(
    agentId: string,
    attachmentId: string
  ): Promise<{ name: string; contentType: string; bytes: number; base64: string } | null> {
    const entry = this.attachments.get(attachmentId)
    if (!entry || entry.expiresAt <= Date.now() || !entry.allowedAgentIds.has(agentId)) {
      return null
    }
    const raw = await readFile(entry.path)
    if (raw.byteLength > MAX_ATTACHMENT_BYTES) {
      return null
    }
    const ext = path.extname(entry.name).toLowerCase()
    const contentType =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.gif'
              ? 'image/gif'
              : 'application/octet-stream'
    return {
      name: entry.name,
      contentType,
      bytes: raw.byteLength,
      base64: raw.toString('base64')
    }
  }
}
