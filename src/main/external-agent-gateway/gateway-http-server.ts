import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ExternalAgentRecord } from '../../shared/external-agents/external-agent-types'
import type { ExternalGroupBridge } from './external-group-bridge'
import { ExternalGatewayEventHub } from './gateway-event-hub'
import {
  CheckinBodySchema,
  extractBearerToken,
  handleGroupActionHttp,
  PairBodySchema,
  PostMessageBodySchema,
  readGatewayJsonBody,
  resolveCheckinMinutes,
  sendGatewayJson,
  WakeBodySchema
} from './gateway-http-protocol'
import type { ExternalAgentGatewayStore, StoredInboxItem } from './gateway-store'
import {
  tryHandlePublicGatewayRoute,
  tryHandleWorkspaceGatewayHttp
} from './gateway-http-workspace'
import { validateWakeUrl, type ExternalWakeDispatcher } from './wake-dispatcher'

const MAX_LONG_POLL_SECONDS = 30

export class ExternalGatewayHttpServer {
  private server: Server | null = null
  private port = 0
  private readonly events = new ExternalGatewayEventHub()

  constructor(
    private readonly store: ExternalAgentGatewayStore,
    private readonly bridge: ExternalGroupBridge,
    private readonly wakeDispatcher: ExternalWakeDispatcher,
    private readonly getPublicBaseUrl: () => string,
    private readonly onAgentsChanged: () => void
  ) {}

  async start(preferredPort = 0): Promise<string> {
    if (this.server) {
      return this.baseUrl()
    }
    const server = http.createServer((req, res) => {
      void this.handleRequest(req, res).catch((error: unknown) => {
        if (!res.headersSent) {
          sendGatewayJson(res, 500, {
            error: error instanceof Error ? error.message : 'Internal error'
          })
        }
      })
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(preferredPort, '127.0.0.1', () => {
        server.off('error', reject)
        resolve()
      })
    })
    const address = server.address()
    if (address && typeof address !== 'string') {
      this.port = (address satisfies AddressInfo).port
    }
    this.server = server
    return this.baseUrl()
  }

  async stop(): Promise<void> {
    this.events.closeAll()
    const current = this.server
    this.server = null
    if (current) {
      await new Promise<void>((resolve) => current.close(() => resolve()))
    }
  }

  baseUrl(): string {
    return `http://127.0.0.1:${this.port}`
  }

  connectedAgentIds(): ReadonlySet<string> {
    return this.events.connectedAgentIds()
  }

  notifyInboxItem(item: StoredInboxItem): void {
    this.events.notifyInboxItem(item)
  }

  notifyStop(agentIds: readonly string[], groupId: string, requestIds: readonly string[]): void {
    this.events.notifyStop(agentIds, groupId, requestIds)
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET'
    const url = new URL(req.url ?? '/', this.baseUrl())
    const { pathname } = url

    if (tryHandlePublicGatewayRoute(method, url, res, this.getPublicBaseUrl)) {
      return
    }
    if (method === 'POST' && pathname === '/api/v1/pair') {
      await this.handlePair(req, res)
      return
    }

    const token = extractBearerToken(req)
    const agent = token ? this.store.authenticateToken(token) : null
    if (!agent) {
      sendGatewayJson(res, 401, { error: 'Unauthorized or revoked token.' })
      return
    }

    if (method === 'GET' && pathname === '/api/v1/inbox') {
      await this.handleInbox(agent.id, url, res, req)
      return
    }
    if (method === 'GET' && pathname === '/api/v1/events') {
      this.store.touchLastSeen(agent.id)
      this.events.attachSse(agent.id, req, res, this.onAgentsChanged)
      return
    }
    if (method === 'PUT' && pathname === '/api/v1/checkin') {
      await this.handleCheckin(agent.id, req, res)
      return
    }
    if (method === 'PUT' && pathname === '/api/v1/wake') {
      await this.handleWake(agent.id, req, res)
      return
    }

    const attachmentMatch = /^\/api\/v1\/attachments\/([^/]+)$/.exec(pathname)
    if (method === 'GET' && attachmentMatch) {
      const attachment = await this.bridge.readAttachment(
        agent.id,
        decodeURIComponent(attachmentMatch[1])
      )
      sendGatewayJson(res, attachment ? 200 : 404, attachment ?? { error: 'Attachment not found.' })
      return
    }

    const groupMsgMatch = /^\/api\/v1\/groups\/([^/]+)\/messages$/.exec(pathname)
    if (method === 'POST' && groupMsgMatch) {
      await this.handleGroupMessage(agent, decodeURIComponent(groupMsgMatch[1]), req, res)
      return
    }

    const groupActionMatch = /^\/api\/v1\/groups\/([^/]+)\/(thinking|read)$/.exec(pathname)
    if (method === 'POST' && groupActionMatch) {
      const groupId = decodeURIComponent(groupActionMatch[1])
      await handleGroupActionHttp(
        groupActionMatch[2],
        await readGatewayJsonBody(req),
        {
          onThinking: (done, requestId) =>
            this.bridge.handleThinking(agent, groupId, done, requestId),
          onRead: (seq, threadId) => this.bridge.handleReadReceipt(agent, groupId, seq, threadId)
        },
        res
      )
      return
    }

    if (
      await tryHandleWorkspaceGatewayHttp({
        method,
        url,
        req,
        res,
        agent,
        store: this.store,
        bridge: this.bridge
      })
    ) {
      return
    }
    sendGatewayJson(res, 404, { error: 'Not found.' })
  }

  private async handlePair(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const parsed = PairBodySchema.safeParse(await readGatewayJsonBody(req))
    if (!parsed.success) {
      sendGatewayJson(res, 400, { error: 'Invalid pairing payload.' })
      return
    }
    const redeemed = this.store.redeemPairingCode(parsed.data)
    if (!redeemed) {
      sendGatewayJson(res, 401, { error: 'Pairing code is invalid, expired, or already used.' })
      return
    }
    this.onAgentsChanged()
    sendGatewayJson(res, 200, {
      agentId: redeemed.agent.id,
      name: redeemed.agent.name,
      platform: redeemed.agent.platform,
      token: redeemed.token,
      baseUrl: this.getPublicBaseUrl()
    })
  }

  private async handleCheckin(
    agentId: string,
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    const parsed = CheckinBodySchema.safeParse(await readGatewayJsonBody(req))
    if (!parsed.success) {
      sendGatewayJson(res, 400, { error: 'Invalid check-in payload.' })
      return
    }
    const nextEvery = resolveCheckinMinutes(parsed.data)
    this.store.recordCheckin(agentId, nextEvery)
    this.onAgentsChanged()
    sendGatewayJson(res, 200, { ok: true, every: nextEvery ?? null, paused: nextEvery === 0 })
  }

  private async handleWake(
    agentId: string,
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    const parsed = WakeBodySchema.safeParse(await readGatewayJsonBody(req))
    if (!parsed.success) {
      sendGatewayJson(res, 400, { error: 'Invalid wake payload.' })
      return
    }
    if (parsed.data.url) {
      try {
        validateWakeUrl(parsed.data.url)
      } catch (error) {
        sendGatewayJson(res, 400, { error: error instanceof Error ? error.message : 'Invalid URL' })
        return
      }
    }
    this.store.updateWakeConfig({ agentId, ...parsed.data })
    const test = parsed.data.url
      ? await this.wakeDispatcher.dispatch({ agentId, isTest: true })
      : { ok: true, skipped: 'no-url' as const }
    this.onAgentsChanged()
    sendGatewayJson(res, 200, { ok: true, test })
  }

  private async handleGroupMessage(
    agent: ExternalAgentRecord,
    groupId: string,
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    const parsed = PostMessageBodySchema.safeParse(await readGatewayJsonBody(req))
    if (!parsed.success) {
      sendGatewayJson(res, 400, { error: 'Invalid message payload.' })
      return
    }
    const outcome = await this.bridge.handlePostMessage(agent, groupId, parsed.data)
    if (outcome.kind === 'conflict') {
      sendGatewayJson(res, 409, {
        error: 'New messages arrived since lastSeenSeq.',
        latest_seq: outcome.latestSequence,
        new_messages: outcome.newMessages
      })
      return
    }
    sendGatewayJson(
      res,
      outcome.kind === 'ok' ? 200 : outcome.kind === 'forbidden' ? 403 : 404,
      outcome.kind === 'ok' ? outcome : { error: outcome.error }
    )
  }

  private async handleInbox(
    agentId: string,
    url: URL,
    res: ServerResponse,
    req: IncomingMessage
  ): Promise<void> {
    const since = Math.max(0, Number.parseInt(url.searchParams.get('since') ?? '0', 10) || 0)
    const waitSec = Math.min(
      MAX_LONG_POLL_SECONDS,
      Math.max(0, Number.parseInt(url.searchParams.get('wait') ?? '0', 10) || 0)
    )
    this.store.touchLastSeen(agentId)
    let batch = this.store.readInbox(agentId, since)
    if (batch.items.length === 0 && waitSec > 0) {
      await this.events.waitForInbox(agentId, waitSec * 1000, req, this.onAgentsChanged)
      batch = this.store.readInbox(agentId, since)
    }
    if (batch.items.length > 0) {
      this.bridge.noteInboxDelivered(agentId, batch.items)
    }
    sendGatewayJson(
      res,
      200,
      batch.items.length === 0
        ? { idle: true, cursor: batch.cursor }
        : { idle: false, cursor: batch.cursor, items: batch.items }
    )
  }
}
