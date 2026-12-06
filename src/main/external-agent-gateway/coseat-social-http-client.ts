import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type {
  CoseatSocialAttachmentRef,
  CoseatSocialGroupFile
} from '../../shared/external-agents/coseat-social-types'
import { getValidCoseatAccessToken } from './coseat-cloud-auth'
import type { CoseatSocialStore } from './coseat-social-store'

export class CoseatSocialHttpClient {
  constructor(
    private readonly store: CoseatSocialStore,
    private readonly attachmentCacheDir: string
  ) {}

  private async authedRequest(pathname: string, init: RequestInit): Promise<Response> {
    const doFetch = async (forceRefresh: boolean) => {
      const auth = await getValidCoseatAccessToken({ forceRefresh })
      if (!auth) {
        throw new Error('请先登录 Coseat 云账号')
      }
      const headers = new Headers(init.headers)
      headers.set('Authorization', `Bearer ${auth.accessToken}`)
      return fetch(`${auth.apiBaseUrl}${pathname}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(15_000)
      })
    }

    let response = await doFetch(false)
    if (response.status === 401) {
      response = await doFetch(true)
    }
    return response
  }

  async json<T>(pathname: string, init: RequestInit): Promise<T> {
    const headers = new Headers(init.headers)
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    const res = await this.authedRequest(pathname, { ...init, headers })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: caller-typed JSON response from Coseat REST API
    const data = (await res.json().catch(() => ({}))) as { error?: string } & T
    if (!res.ok) {
      throw new Error(data.error || `请求失败 (${res.status})`)
    }
    return data
  }

  async uploadImageAttachment(input: {
    conversationId: string
    topicId?: string | null
    fileName: string
    mimeType: string
    base64Data: string
    width?: number | null
    height?: number | null
  }): Promise<CoseatSocialAttachmentRef> {
    const raw = input.base64Data.replace(/^data:[^;]+;base64,/, '')
    const buffer = Buffer.from(raw, 'base64')
    const form = new FormData()
    form.append(
      'file',
      new Blob([buffer], { type: input.mimeType || 'application/octet-stream' }),
      input.fileName
    )
    if (input.topicId) {
      form.append('topicId', input.topicId)
    }
    if (input.width) {
      form.append('width', String(input.width))
    }
    if (input.height) {
      form.append('height', String(input.height))
    }

    const res = await this.authedRequest(
      `/v1/social/conversations/${input.conversationId}/attachments`,
      { method: 'POST', body: form }
    )
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: typed JSON response from /attachments upload endpoint
    const data = (await res.json().catch(() => ({}))) as {
      error?: string
      attachment: CoseatSocialAttachmentRef
    }
    if (!res.ok) {
      throw new Error(data.error || `上传失败 (${res.status})`)
    }

    mkdirSync(this.attachmentCacheDir, { recursive: true })
    const localPath = path.join(this.attachmentCacheDir, data.attachment.attachmentId)
    writeFileSync(localPath, buffer)
    this.store.saveCachedAttachment(
      data.attachment.attachmentId,
      localPath,
      data.attachment.mimeType
    )
    return data.attachment
  }

  async listGroupFiles(conversationId: string): Promise<CoseatSocialGroupFile[]> {
    const res = await this.json<{ files: CoseatSocialGroupFile[] }>(
      `/v1/social/conversations/${conversationId}/files`,
      { method: 'GET' }
    )
    return res.files ?? []
  }

  async uploadGroupFile(input: {
    conversationId: string
    fileName: string
    mimeType: string
    base64Data: string
  }): Promise<CoseatSocialGroupFile> {
    const raw = input.base64Data.replace(/^data:[^;]+;base64,/, '')
    const buffer = Buffer.from(raw, 'base64')
    const form = new FormData()
    form.append(
      'file',
      new Blob([buffer], { type: input.mimeType || 'application/octet-stream' }),
      input.fileName
    )
    const res = await this.authedRequest(`/v1/social/conversations/${input.conversationId}/files`, {
      method: 'POST',
      body: form
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: typed JSON response from /files upload endpoint
    const data = (await res.json().catch(() => ({}))) as {
      error?: string
      file: CoseatSocialGroupFile
    }
    if (!res.ok) {
      throw new Error(data.error || `文件上传失败 (${res.status})`)
    }
    mkdirSync(this.attachmentCacheDir, { recursive: true })
    const localPath = path.join(this.attachmentCacheDir, data.file.attachmentId)
    writeFileSync(localPath, buffer)
    this.store.saveCachedAttachment(data.file.attachmentId, localPath, data.file.mimeType)
    return data.file
  }

  async deleteGroupFile(conversationId: string, attachmentId: string): Promise<boolean> {
    const res = await this.json<{ deleted: boolean }>(
      `/v1/social/conversations/${conversationId}/files/${attachmentId}`,
      { method: 'DELETE' }
    )
    return Boolean(res.deleted)
  }

  async downloadAttachmentBuffer(
    attachmentId: string
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const cached = this.store.getCachedAttachment(attachmentId)
    if (cached && existsSync(cached.localPath)) {
      return { buffer: readFileSync(cached.localPath), mimeType: cached.mimeType }
    }
    const res = await this.authedRequest(`/v1/social/attachments/${attachmentId}`, {
      method: 'GET'
    })
    if (!res.ok) {
      throw new Error(`附件下载失败 (${res.status})`)
    }
    const mimeType = res.headers.get('content-type') || 'application/octet-stream'
    const buffer = Buffer.from(await res.arrayBuffer())
    mkdirSync(this.attachmentCacheDir, { recursive: true })
    const localPath = path.join(this.attachmentCacheDir, attachmentId)
    writeFileSync(localPath, buffer)
    this.store.saveCachedAttachment(attachmentId, localPath, mimeType)
    return { buffer, mimeType }
  }

  async getAttachmentDataUrl(attachmentId: string): Promise<{ dataUrl: string; mimeType: string }> {
    const { buffer, mimeType } = await this.downloadAttachmentBuffer(attachmentId)
    return {
      dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
      mimeType
    }
  }
}
