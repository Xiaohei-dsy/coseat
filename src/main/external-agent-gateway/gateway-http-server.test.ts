import { spawnSync } from 'node:child_process'
import http, { type Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import * as z from 'zod'
import type { ExternalGroupRuntimeHandle } from './external-group-reply-commit'
import { BotGroupStore } from '../bots/bot-group-store'
import SyncDatabase from '../sqlite/sync-database'
import { ExternalGroupBridge } from './external-group-bridge'
import { ExternalGatewayHttpServer } from './gateway-http-server'
import { ExternalAgentGatewayStore } from './gateway-store'
import { ExternalWakeDispatcher } from './wake-dispatcher'

const PairResponseSchema = z.object({ agentId: z.string(), token: z.string() })
const InboxResponseSchema = z.object({
  idle: z.boolean(),
  cursor: z.number(),
  items: z.array(
    z.object({
      requestId: z.string(),
      payload: z.object({ text: z.string(), author: z.object({ isOwner: z.boolean() }) })
    })
  )
})
const ConflictResponseSchema = z.object({ new_messages: z.array(z.object({ id: z.string() })) })
const DupResponseSchema = z.object({ duplicated: z.boolean().optional() })

function portOf(server: Server): number {
  const addr = server.address()
  if (!addr || typeof addr === 'string') {
    throw new Error('Server did not bind a TCP port')
  }
  return addr.port
}

describe('ExternalGatewayHttpServer & WakeDispatcher protocol end-to-end', () => {
  const cleanups: (() => Promise<void> | void)[] = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.()
    }
  })

  it('pairs, serves guides, long-polls inbox, guards concurrent replies with 409, and circuit-breaks webhooks', async () => {
    const store = new ExternalAgentGatewayStore(':memory:')
    const groupDb = new SyncDatabase(':memory:')
    const groupStore = new BotGroupStore(groupDb)
    cleanups.push(() => {
      store.close()
      groupDb.close()
    })

    const groups: ExternalGroupRuntimeHandle = {
      store: groupStore,
      queues: new Map<string, Promise<void>>(),
      changed: () => undefined,
      markUnread: () => undefined,
      handOffMentions: async () => ({ wokenMessages: [], capped: false })
    }

    let wakeStatusCode = 200
    let wakeCalls = 0
    const webhookServer: Server = http.createServer((_req, res) => {
      wakeCalls += 1
      res.writeHead(wakeStatusCode, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: wakeStatusCode === 200 }))
    })
    await new Promise<void>((resolve) => webhookServer.listen(0, '127.0.0.1', resolve))
    const wakePort = portOf(webhookServer)
    cleanups.push(() => new Promise<void>((resolve) => webhookServer.close(() => resolve())))

    const wakeDispatcher = new ExternalWakeDispatcher(store, fetch)
    let httpServer!: ExternalGatewayHttpServer
    const bridge = new ExternalGroupBridge(
      store,
      () => groups,
      wakeDispatcher,
      (item) => httpServer.notifyInboxItem(item),
      (agentIds, groupId, requestIds) => httpServer.notifyStop(agentIds, groupId, requestIds),
      () => undefined
    )
    httpServer = new ExternalGatewayHttpServer(
      store,
      bridge,
      wakeDispatcher,
      () => httpServer.baseUrl(),
      () => undefined
    )
    const baseUrl = await httpServer.start(0)
    cleanups.push(async () => {
      bridge.dispose()
      await httpServer.stop()
    })

    const grokGuide = await fetch(`${baseUrl}/install/grok.md`).then((res) => res.text())
    expect(grokGuide).toContain(`${baseUrl}/api/v1/pair`)
    expect(grokGuide).toContain('author.isOwner === true')

    const difyGuide = await fetch(`${baseUrl}/install/dify.md`).then((res) => res.text())
    expect(difyGuide).toContain('Dify Workflow Setup')
    expect(difyGuide).toContain('Recommended mode: `webhook`')
    expect(difyGuide).toContain('PUT ' + `${baseUrl}/api/v1/wake`)

    const customGuide = await fetch(`${baseUrl}/install/my-feishu-bot.md?mode=sse`).then((res) =>
      res.text()
    )
    expect(customGuide).toContain('My Feishu Bot Setup')
    expect(customGuide).toContain('Recommended mode: `sse`')
    expect(customGuide).toContain(`"platform": "my-feishu-bot"`)

    const codexGuide = await fetch(`${baseUrl}/install/codex.md`).then((res) => res.text())
    expect(codexGuide).toContain(`${baseUrl}/bridge/cli-daemon.mjs`)
    expect(codexGuide).toContain('--platform "codex"')
    expect(codexGuide).toContain('--install-service')
    expect(codexGuide).toContain('author.isOwner === true')

    const bridgeRes = await fetch(`${baseUrl}/bridge/cli-daemon.mjs`)
    expect(bridgeRes.status).toBe(200)
    expect(bridgeRes.headers.get('content-type')).toContain('text/javascript')
    const bridgeScript = await bridgeRes.text()
    expect(bridgeScript).toContain('/api/v1/pair')
    expect(bridgeScript).toContain('/api/v1/events')
    expect(bridgeScript).toContain('401')
    expect(bridgeScript).toContain('p.recentContext')
    expect(bridgeScript).toContain('sseFallbackCycles')
    expect(bridgeScript).toContain("args['install-service']")
    expect(bridgeScript).toContain("args['uninstall-service']")
    const syntaxCheck = spawnSync(process.execPath, ['--input-type=module', '--check'], {
      input: bridgeScript,
      encoding: 'utf8'
    })
    expect(syntaxCheck.status).toBe(0)

    const invalidGuide = await fetch(`${baseUrl}/install/INVALID!.md`)
    expect(invalidGuide.status).toBe(404)
    const traversalGuide = await fetch(`${baseUrl}/install/..%2Fsecret.md`)
    expect(traversalGuide.status).toBe(404)

    const pairing = store.createPairingCode({ platform: 'muse', suggestedName: 'Research Muse' })
    const pairRes = await fetch(`${baseUrl}/api/v1/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: pairing.code, name: 'Research Muse', platform: 'muse' })
    })
    expect(pairRes.status).toBe(200)
    const pairData = PairResponseSchema.parse(await pairRes.json())
    const authHeaders = {
      Authorization: `Bearer ${pairData.token}`,
      'Content-Type': 'application/json'
    }

    const idleRes = await fetch(`${baseUrl}/api/v1/inbox`, { headers: authHeaders })
    expect(await idleRes.json()).toEqual({ idle: true, cursor: 0 })

    const checkinActive = await fetch(`${baseUrl}/api/v1/checkin`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ every: 10 })
    })
    expect(checkinActive.status).toBe(200)
    expect(store.getAgent(pairData.agentId)?.checkinEveryMinutes).toBe(10)

    const checkinPaused = await fetch(`${baseUrl}/api/v1/checkin`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ every: 0, paused: true })
    })
    expect(checkinPaused.status).toBe(200)
    expect(store.getAgent(pairData.agentId)?.checkinEveryMinutes).toBe(0)

    const checkinResumed = await fetch(`${baseUrl}/api/v1/checkin`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ every: 5 })
    })
    expect(checkinResumed.status).toBe(200)
    expect(store.getAgent(pairData.agentId)?.checkinEveryMinutes).toBe(5)

    groupStore.put({
      id: 'grp-1',
      name: 'Research Group',
      hostId: 'local',
      revision: 1,
      folder: 'grp-1',
      folderWorkspaceId: 'fw-1',
      createdAt: 1000,
      members: [],
      externalMembers: bridge.hooks.resolveExternalMembers([pairData.agentId], 0),
      replyMode: { kind: 'mentions' }
    })
    const post = groupStore.append({
      id: 'msg-1',
      groupId: 'grp-1',
      author: { kind: 'owner' },
      text: '@Research Muse check /Users/alice/secret.txt',
      createdAt: 2000,
      turns: [],
      externalAsks: [
        {
          requestId: 'req-1',
          externalAgentId: pairData.agentId,
          name: 'Research Muse',
          platform: 'muse',
          avatar: null,
          state: 'queued'
        }
      ]
    })
    bridge.hooks.onGroupMessagePosted({
      group: groupStore.get('grp-1'),
      message: post,
      asks: post.externalAsks ?? [],
      history: [],
      completed: new Map()
    })

    const inboxRes = await fetch(`${baseUrl}/api/v1/inbox?since=0`, { headers: authHeaders })
    const inboxData = InboxResponseSchema.parse(await inboxRes.json())
    expect(inboxData.idle).toBe(false)
    expect(inboxData.items).toHaveLength(1)
    expect(inboxData.items[0].payload.author.isOwner).toBe(true)
    expect(inboxData.items[0].payload.text).not.toContain('/Users/alice')
    expect(inboxData.items[0].payload.text).toContain('[local-path]')

    const thinkStart = await fetch(`${baseUrl}/api/v1/groups/grp-1/thinking`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ requestId: 'req-1' })
    })
    expect(thinkStart.status).toBe(200)
    expect(groupStore.message('msg-1')?.externalAsks?.[0].thinkingUntil).toBeGreaterThan(2000)

    groupStore.append({
      id: 'msg-2',
      groupId: 'grp-1',
      author: { kind: 'owner' },
      text: 'Actually also check AAPL',
      createdAt: 2500,
      turns: []
    })
    const conflictRes = await fetch(`${baseUrl}/api/v1/groups/grp-1/messages`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        text: 'Old reply',
        requestId: 'req-1',
        opKey: 'op-1',
        lastSeenSeq: post.sequence
      })
    })
    expect(conflictRes.status).toBe(409)
    const conflictBody = ConflictResponseSchema.parse(await conflictRes.json())
    expect(conflictBody.new_messages.map((m) => m.id)).toEqual(['msg-2'])

    const replyRes = await fetch(`${baseUrl}/api/v1/groups/grp-1/messages`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        text: 'Checked both CRWV and AAPL!',
        requestId: 'req-1',
        opKey: 'op-1',
        lastSeenSeq: post.sequence,
        ignoreNew: true
      })
    })
    expect(replyRes.status).toBe(200)
    expect(groupStore.message('msg-1')?.externalAsks?.[0].reply?.text).toBe(
      'Checked both CRWV and AAPL!'
    )
    const dupRes = await fetch(`${baseUrl}/api/v1/groups/grp-1/messages`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ text: 'Duplicate retry', requestId: 'req-1', opKey: 'op-1' })
    })
    expect(DupResponseSchema.parse(await dupRes.json()).duplicated).toBe(true)

    const wakePut = await fetch(`${baseUrl}/api/v1/wake`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ url: `http://127.0.0.1:${wakePort}/hook`, secret: 'top-secret' })
    })
    expect(wakePut.status).toBe(200)
    expect(wakeCalls).toBe(1)

    wakeStatusCode = 401
    const failedWake = await wakeDispatcher.dispatch({
      agentId: pairData.agentId,
      groupId: 'grp-1',
      isOwnerMention: true
    })
    expect(failedWake.ok).toBe(false)
    expect(failedWake.circuitBroken).toBe(true)
    expect(store.getAgent(pairData.agentId)?.wake.enabled).toBe(false)

    store.revokeAgent(pairData.agentId)
    const revokedRes = await fetch(`${baseUrl}/api/v1/inbox`, { headers: authHeaders })
    expect(revokedRes.status).toBe(401)
  })
})
