import type { IncomingMessage, ServerResponse } from 'node:http'
import * as z from 'zod'
import { ExternalAgentPlatformSchema } from '../../shared/external-agents/external-agent-types'

const MAX_BODY_BYTES = 256 * 1024

export const PairBodySchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().trim().min(1).max(64),
  platform: ExternalAgentPlatformSchema.optional(),
  avatar: z.string().max(256).nullable().optional(),
  description: z.string().max(400).nullable().optional()
})

export const PostMessageBodySchema = z.object({
  text: z.string().trim().min(1).max(100_000),
  requestId: z.string().min(1).optional(),
  opKey: z.string().min(1).max(128).optional(),
  lastSeenSeq: z.number().int().nonnegative().optional(),
  ignoreNew: z.boolean().optional(),
  threadId: z.string().min(1).optional()
})

export const ThinkingBodySchema = z.object({
  done: z.boolean().optional(),
  requestId: z.string().min(1).optional()
})

export const ReadReceiptBodySchema = z.object({
  lastReadSequence: z.number().int().nonnegative(),
  threadId: z.string().min(1).optional()
})

export const CheckinBodySchema = z.object({
  every: z.number().int().min(0).max(1440).nullable().optional(),
  paused: z.boolean().optional()
})

export function resolveCheckinMinutes(
  payload: z.infer<typeof CheckinBodySchema>
): number | undefined {
  return payload.paused === true || payload.every === 0 || payload.every === null
    ? 0
    : payload.every
}

export const WakeBodySchema = z.object({
  url: z.string().trim().url().nullable(),
  secret: z.string().max(1024).optional(),
  enabled: z.boolean().optional()
})

export async function handleGroupActionHttp(
  action: string,
  body: unknown,
  handlers: {
    onThinking: (done: boolean, requestId?: string) => Promise<{ ok: boolean }>
    onRead: (lastReadSequence: number, threadId?: string) => { ok: boolean }
  },
  res: ServerResponse
): Promise<void> {
  if (action === 'thinking') {
    const parsed = ThinkingBodySchema.safeParse(body)
    if (!parsed.success) {
      sendGatewayJson(res, 400, { error: 'Invalid thinking payload.' })
      return
    }
    const outcome = await handlers.onThinking(parsed.data.done === true, parsed.data.requestId)
    sendGatewayJson(res, outcome.ok ? 200 : 403, outcome)
    return
  }
  const parsed = ReadReceiptBodySchema.safeParse(body)
  if (!parsed.success) {
    sendGatewayJson(res, 400, { error: 'Invalid read receipt payload.' })
    return
  }
  const outcome = handlers.onRead(parsed.data.lastReadSequence, parsed.data.threadId)
  sendGatewayJson(res, outcome.ok ? 200 : 403, outcome)
}

export function sendGatewayJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(JSON.stringify(body))
}

export function sendGatewayMarkdown(res: ServerResponse, markdown: string): void {
  res.writeHead(200, {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(markdown)
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return null
  }
  const token = header.slice('Bearer '.length).trim()
  return token.length > 0 ? token : null
}

export function readGatewayJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.byteLength
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}
