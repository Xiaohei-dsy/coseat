import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import * as z from 'zod'
import { BotGroupStore } from '../bots/bot-group-store'
import SyncDatabase from '../sqlite/sync-database'
import { ExternalGroupBridge } from './external-group-bridge'
import type { ExternalGroupRuntimeHandle } from './external-group-reply-commit'
import { ExternalGatewayHttpServer } from './gateway-http-server'
import { ExternalAgentGatewayStore } from './gateway-store'
import { setGroupLinkedProjectPath } from './group-workspace-store'
import { buildPairingSetupPrompt, renderInstallGuide } from './install-guides'
import { renderCliBridgeDaemonScript } from './cli-bridge-script'
import { ExternalWakeDispatcher } from './wake-dispatcher'

const PairJsonSchema = z.object({ agentId: z.string(), token: z.string() })
const InfoJsonSchema = z.object({
  accessLevel: z.string(),
  scopes: z.object({ project: z.boolean() })
})
const ReadJsonSchema = z.object({ content: z.string(), sha256: z.string() })
const ChangesetResSchema = z.object({ status: z.string(), mode: z.string() })
const McpLineSchema = z.object({
  id: z.number(),
  result: z.object({
    tools: z.array(z.object({ name: z.string() })).optional(),
    isError: z.boolean().optional(),
    content: z.array(z.object({ text: z.string() })).optional()
  })
})

describe('ExternalGatewayHttpServer workspace endpoints', () => {
  const cleanups: (() => Promise<void> | void)[] = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.()
    }
  })

  it('enforces access levels, active turn gate, propose vs direct mode, and 409 conflicts', async () => {
    const projectDir = mkdtempSync(path.join(os.tmpdir(), 'orca-gw-ws-proj-'))
    const botsRoot = mkdtempSync(path.join(os.tmpdir(), 'orca-gw-ws-bots-'))
    writeFileSync(path.join(projectDir, 'index.ts'), 'export const value = 1\n', 'utf8')
    writeFileSync(path.join(projectDir, '.env'), 'SECRET=top\n', 'utf8')

    const store = new ExternalAgentGatewayStore(':memory:')
    const groupDb = new SyncDatabase(':memory:')
    const groupStore = new BotGroupStore(groupDb)
    const groups: ExternalGroupRuntimeHandle = {
      store: groupStore,
      queues: new Map<string, Promise<void>>(),
      changed: () => undefined,
      markUnread: () => undefined,
      handOffMentions: async () => ({ wokenMessages: [], capped: false })
    }
    const wakeDispatcher = new ExternalWakeDispatcher(store, fetch, () => undefined)
    let server: ExternalGatewayHttpServer | null = null
    const bridge = new ExternalGroupBridge(
      store,
      () => groups,
      wakeDispatcher,
      (item) => server?.notifyInboxItem(item),
      (ids, gid, reqs) => server?.notifyStop(ids, gid, reqs),
      () => undefined
    )
    server = new ExternalGatewayHttpServer(
      store,
      bridge,
      wakeDispatcher,
      () => server?.baseUrl() ?? 'http://127.0.0.1:0',
      () => undefined
    )
    const baseUrl = await server.start(0)
    cleanups.push(async () => {
      bridge.dispose()
      await server?.stop()
      store.close()
      groupDb.close()
      rmSync(projectDir, { recursive: true, force: true })
      rmSync(botsRoot, { recursive: true, force: true })
    })

    const pairing = store.createPairingCode({ platform: 'codex', suggestedName: 'Remote Codex' })
    const pairRes = await fetch(`${baseUrl}/api/v1/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: pairing.code, name: 'Remote Codex', platform: 'codex' })
    })
    const { agentId, token } = PairJsonSchema.parse(await pairRes.json())
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }

    groupStore.put({
      id: 'group-ws-1',
      name: 'Dev Group',
      hostId: 'local',
      revision: 1,
      folder: 'group-ws-1',
      folderWorkspaceId: 'fw-ws-1',
      createdAt: Date.now(),
      members: [],
      externalMembers: bridge.hooks.resolveExternalMembers([agentId], 0),
      replyMode: { kind: 'mentions' }
    })
    const group = groupStore.get('group-ws-1')
    setGroupLinkedProjectPath(groupStore.db, group.id, projectDir)

    // 1. Default permission is 'none' -> 403
    const deniedInfo = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/info`, {
      headers: authHeaders
    })
    expect(deniedInfo.status).toBe(403)

    // 2. Grant 'readonly' -> read/files/search succeed, sensitive .env blocked, changesets 403
    store.remoteWorkspace.setPermission(group.id, agentId, 'readonly')
    const infoRes = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/info`, {
      headers: authHeaders
    })
    expect(infoRes.status).toBe(200)
    const infoJson = InfoJsonSchema.parse(await infoRes.json())
    expect(infoJson.accessLevel).toBe('readonly')
    expect(infoJson.scopes.project).toBe(true)

    const readRes = await fetch(
      `${baseUrl}/api/v1/groups/${group.id}/workspace/read?scope=project&path=index.ts`,
      { headers: authHeaders }
    )
    expect(readRes.status).toBe(200)
    const readJson = ReadJsonSchema.parse(await readRes.json())
    expect(readJson.content).toBe('export const value = 1\n')

    const envRes = await fetch(
      `${baseUrl}/api/v1/groups/${group.id}/workspace/read?scope=project&path=.env`,
      { headers: authHeaders }
    )
    expect(envRes.status).toBe(403)

    const roWrite = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/changesets`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        requestId: 'req-active',
        scope: 'project',
        summary: 'Try write',
        operations: [{ kind: 'modify', path: 'index.ts', content: 'x' }]
      })
    })
    expect(roWrite.status).toBe(403)

    // 3. Grant 'propose' -> inactive requestId blocked by Active Turn Gate (403)
    store.remoteWorkspace.setPermission(group.id, agentId, 'propose')
    const noActiveTurn = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/changesets`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        requestId: 'req-missing',
        scope: 'project',
        summary: 'Try without active ask',
        operations: [
          {
            kind: 'modify',
            path: 'index.ts',
            expectedSha256: readJson.sha256,
            edits: [{ oldText: 'value = 1', newText: 'value = 2' }]
          }
        ]
      })
    })
    expect(noActiveTurn.status).toBe(403)

    // Create an active external ask (simulating owner or peer handoff)
    const askMsg = groupStore.append({
      id: 'msg-1',
      groupId: group.id,
      author: { kind: 'bot', id: 'local-bot', name: 'Coordinator' },
      text: '@Remote Codex update value to 2',
      createdAt: Date.now(),
      turns: [],
      externalAsks: [
        {
          requestId: 'req-active',
          externalAgentId: agentId,
          name: 'Remote Codex',
          platform: 'codex',
          avatar: null,
          state: 'queued'
        }
      ]
    })

    // Propose succeeds -> pending changeset, disk untouched
    const propRes = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/changesets`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        requestId: 'req-active',
        scope: 'project',
        summary: 'Bump value to 2',
        operations: [
          {
            kind: 'modify',
            path: 'index.ts',
            expectedSha256: readJson.sha256,
            edits: [{ oldText: 'value = 1', newText: 'value = 2' }]
          }
        ]
      })
    })
    expect(propRes.status).toBe(200)
    const propJson = ChangesetResSchema.parse(await propRes.json())
    expect(propJson.status).toBe('pending')
    expect(propJson.mode).toBe('propose')
    expect(readFileSync(path.join(projectDir, 'index.ts'), 'utf8')).toBe('export const value = 1\n')

    // 4. Grant 'direct' -> writes immediately, stale hash returns 409
    store.remoteWorkspace.setPermission(group.id, agentId, 'direct')
    const directRes = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/changesets`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        requestId: 'req-active',
        scope: 'project',
        summary: 'Direct bump to 3',
        operations: [
          {
            kind: 'modify',
            path: 'index.ts',
            expectedSha256: readJson.sha256,
            edits: [{ oldText: 'value = 1', newText: 'value = 3' }]
          }
        ]
      })
    })
    expect(directRes.status).toBe(200)
    expect(readFileSync(path.join(projectDir, 'index.ts'), 'utf8')).toBe('export const value = 3\n')

    const staleRes = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/changesets`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        requestId: 'req-active',
        scope: 'project',
        summary: 'Stale write',
        operations: [
          {
            kind: 'modify',
            path: 'index.ts',
            expectedSha256: readJson.sha256,
            content: 'stale\n'
          }
        ]
      })
    })
    expect(staleRes.status).toBe(409)

    // 5. Mark ask stopped -> gate immediately blocks with 403
    groupStore.update({
      ...askMsg,
      externalAsks: askMsg.externalAsks?.map((a) => ({ ...a, stopped: true }))
    })
    const afterStopRes = await fetch(`${baseUrl}/api/v1/groups/${group.id}/workspace/changesets`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        requestId: 'req-active',
        scope: 'project',
        summary: 'After stop',
        operations: [{ kind: 'create', path: 'new.ts', content: 'x\n' }]
      })
    })
    expect(afterStopRes.status).toBe(403)

    // 6. Verify cli-daemon.mjs --mcp-server stdio bridge end-to-end
    const daemonCode = await fetch(`${baseUrl}/bridge/cli-daemon.mjs`).then((r) => r.text())
    const daemonDir = mkdtempSync(path.join(os.tmpdir(), 'orca-mcp-smoke-'))
    cleanups.push(() => rmSync(daemonDir, { recursive: true, force: true }))
    const daemonFile = path.join(daemonDir, 'cli-daemon.mjs')
    writeFileSync(daemonFile, daemonCode, 'utf8')

    // Create a fresh active ask for MCP submit_changes test
    groupStore.append({
      id: 'msg-2',
      groupId: group.id,
      author: { kind: 'owner' },
      text: '@Remote Codex bump value to 4 via MCP',
      createdAt: Date.now(),
      turns: [],
      externalAsks: [
        {
          requestId: 'req-mcp',
          externalAgentId: agentId,
          name: 'Remote Codex',
          platform: 'codex',
          avatar: null,
          state: 'queued'
        }
      ]
    })
    store.remoteWorkspace.setPermission(group.id, agentId, 'propose')

    const freshRead = ReadJsonSchema.parse(
      await fetch(
        `${baseUrl}/api/v1/groups/${group.id}/workspace/read?scope=project&path=index.ts`,
        {
          headers: authHeaders
        }
      ).then((r) => r.json())
    )

    const mcpInput = `${[
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'orca_workspace_read', arguments: { scope: 'project', path: 'index.ts' } }
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'coseat_workspace_submit_changes',
          arguments: {
            scope: 'project',
            summary: 'MCP proposed edit',
            operations: [
              {
                kind: 'modify',
                path: 'index.ts',
                expectedSha256: freshRead.sha256,
                edits: [{ oldText: 'value = 3', newText: 'value = 4' }]
              }
            ]
          }
        }
      })
    ].join('\n')}\n`

    const mcpRun = await new Promise<{ status: number | null; stdout: string; stderr: string }>(
      (resolve, reject) => {
        const child = spawn(process.execPath, [daemonFile, '--mcp-server'], {
          env: {
            ...process.env,
            COSEAT_GATEWAY_URL: baseUrl,
            COSEAT_GATEWAY_TOKEN: token,
            COSEAT_GROUP_ID: group.id,
            COSEAT_REQUEST_ID: 'req-mcp',
            COSEAT_WORKSPACE_LEVEL: 'propose'
          },
          stdio: ['pipe', 'pipe', 'pipe']
        })
        let stdout = ''
        let stderr = ''
        child.stdout.on('data', (chunk) => {
          stdout += chunk.toString()
        })
        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString()
        })
        child.on('error', reject)
        child.on('close', (code) => resolve({ status: code, stdout, stderr }))
        child.stdin.write(mcpInput)
        child.stdin.end()
      }
    )
    expect(mcpRun.status).toBe(0)
    const mcpLines = mcpRun.stdout
      .trim()
      .split('\n')
      .map((line) => McpLineSchema.parse(JSON.parse(line)))
    expect(mcpLines).toHaveLength(4)
    expect((mcpLines[1].result.tools ?? []).map((t) => t.name)).toContain(
      'coseat_workspace_submit_changes'
    )
    expect(mcpLines[2].result.isError, JSON.stringify(mcpLines[2].result)).toBe(false)
    expect(mcpLines[3].result.isError, JSON.stringify(mcpLines[3].result)).toBe(false)
    expect(
      ChangesetResSchema.parse(JSON.parse(mcpLines[3].result.content?.[0]?.text ?? '{}')).status
    ).toBe('pending')
  })

  it('enforces remote CLI sandbox fail-closed validation, runner flags, and install guide propagation', async () => {
    const daemonDir = mkdtempSync(path.join(os.tmpdir(), 'orca-gw-sandbox-'))
    cleanups.push(() => rmSync(daemonDir, { recursive: true, force: true }))
    const daemonFile = path.join(daemonDir, 'cli-daemon.mjs')
    const daemonCode = renderCliBridgeDaemonScript()
    writeFileSync(daemonFile, daemonCode, 'utf8')

    // Invalid --sandbox must fail closed with non-zero exit code before touching network
    const invalidRun = await new Promise<{ status: number | null; stderr: string }>(
      (resolve, reject) => {
        const child = spawn(
          process.execPath,
          [daemonFile, '--base-url', 'http://127.0.0.1:1', '--sandbox', 'unrestricted'],
          { stdio: ['ignore', 'pipe', 'pipe'] }
        )
        let stderr = ''
        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString()
        })
        child.on('error', reject)
        child.on('close', (code) => resolve({ status: code, stderr }))
      }
    )
    expect(invalidRun.status).toBe(1)
    expect(invalidRun.stderr).toContain('Invalid --sandbox "unrestricted"')

    // Verify default read-only, runner sandbox flags, and service persistence exist in rendered daemon
    expect(daemonCode).toContain("const sandbox = String(args.sandbox || 'read-only')")
    expect(daemonCode).toContain("if (runnerName === 'codex') return ['-s', sandboxMode]")
    expect(daemonCode).toContain(
      "if (sandboxMode === 'read-only') return ['--disallowedTools', 'Bash,Edit,Write,NotebookEdit']"
    )
    expect(daemonCode).toContain(
      "if (sandboxMode === 'workspace-write') return ['--permission-mode', 'acceptEdits', '--disallowedTools', 'Bash']"
    )
    expect(daemonCode).toContain("return ['--dangerously-skip-permissions']")
    expect(daemonCode).toContain("'--sandbox', opts.sandbox")

    // Verify install guide & Coseat-branded pairing setup prompt propagation
    const defaultGuide = renderInstallGuide('codex', 'https://gw.example.com/w/ws1')
    expect(defaultGuide).toContain('--sandbox "read-only"')
    expect(defaultGuide).toContain('--cwd ~/.coseat-bridge/workspace')
    expect(defaultGuide).not.toContain('Orca')
    expect(defaultGuide).not.toContain('.orca-bridge')

    const writeGuide = renderInstallGuide(
      'claude-code',
      'https://gw.example.com/w/ws1',
      undefined,
      'workspace-write'
    )
    expect(writeGuide).toContain('--sandbox "workspace-write"')

    const opencodeGuide = renderInstallGuide('opencode', 'https://gw.example.com/w/ws1')
    expect(opencodeGuide).not.toContain('--sandbox ')
    expect(opencodeGuide).toContain('opencode.json')

    const prompt = buildPairingSetupPrompt(
      'codex',
      'https://gw.example.com/w/ws1',
      'ABCD-1234',
      'auto',
      'Remote Codex',
      'workspace-write'
    )
    expect(prompt).toContain(
      'https://gw.example.com/w/ws1/install/codex.md?sandbox=workspace-write'
    )
    expect(prompt).toContain('--sandbox workspace-write')
    expect(prompt).toContain('~/.coseat-bridge/workspace')
    expect(prompt).not.toContain('Orca')
    expect(prompt).not.toContain('.orca-bridge')

    // Verify HTTP /install/codex.md?sandbox=... safely falls back on invalid values
    const store = new ExternalAgentGatewayStore(':memory:')
    const groupDb = new SyncDatabase(':memory:')
    const groupStore = new BotGroupStore(groupDb)
    const wakeDispatcher = new ExternalWakeDispatcher(store, fetch, () => undefined)
    let server: ExternalGatewayHttpServer | null = null
    const bridge = new ExternalGroupBridge(
      store,
      () => ({
        store: groupStore,
        queues: new Map<string, Promise<void>>(),
        changed: () => undefined,
        markUnread: () => undefined,
        handOffMentions: async () => ({ wokenMessages: [], capped: false })
      }),
      wakeDispatcher,
      () => undefined,
      () => undefined,
      () => undefined
    )
    server = new ExternalGatewayHttpServer(
      store,
      bridge,
      wakeDispatcher,
      () => server?.baseUrl() ?? 'http://127.0.0.1:0',
      () => undefined
    )
    const baseUrl = await server.start(0)
    cleanups.push(async () => {
      bridge.dispose()
      await server?.stop()
      store.close()
      groupDb.close()
    })

    const badSandboxMd = await fetch(`${baseUrl}/install/codex.md?sandbox=root`).then((r) =>
      r.text()
    )
    expect(badSandboxMd).toContain('--sandbox "read-only"')
    const fullSandboxMd = await fetch(
      `${baseUrl}/install/codex.md?sandbox=danger-full-access`
    ).then((r) => r.text())
    expect(fullSandboxMd).toContain('--sandbox "danger-full-access"')
  })
})
