import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ExternalAgentGatewayStore } from './gateway-store'

describe('RemoteWorkspaceStore', () => {
  const tempDirs: string[] = []

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      if (dir) {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  })

  function createStore(): ExternalAgentGatewayStore {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'orca-rw-store-'))
    tempDirs.push(dir)
    return new ExternalAgentGatewayStore(path.join(dir, 'gateway.db'))
  }

  it('defaults permissions to none, persists updates, and clears on agent revocation', () => {
    const store = createStore()
    const pairing = store.createPairingCode({ platform: 'codex', suggestedName: 'Remote Codex' })
    const redeemed = store.redeemPairingCode({
      code: pairing.code,
      name: 'Remote Codex',
      platform: 'codex'
    })
    expect(redeemed).not.toBeNull()
    const agentId = redeemed!.agent.id

    expect(store.remoteWorkspace.getPermission('group-1', agentId)).toBe('none')
    store.remoteWorkspace.setPermission('group-1', agentId, 'propose')
    expect(store.remoteWorkspace.getPermission('group-1', agentId)).toBe('propose')
    expect(store.remoteWorkspace.listGroupPermissions('group-1')).toEqual({ [agentId]: 'propose' })

    store.remoteWorkspace.setPermission('group-1', agentId, 'direct')
    expect(store.remoteWorkspace.getPermission('group-1', agentId)).toBe('direct')

    store.revokeAgent(agentId)
    expect(store.remoteWorkspace.getPermission('group-1', agentId)).toBe('none')
    expect(store.remoteWorkspace.listGroupPermissions('group-1')).toEqual({})
    store.close()
  })

  it('persists changesets, transitions status, and prunes old snapshots', () => {
    const store = createStore()
    const created = store.remoteWorkspace.createChangeset({
      groupId: 'group-1',
      externalAgentId: 'agent-1',
      requestId: 'req-1',
      scope: 'project',
      mode: 'propose',
      status: 'pending',
      summary: 'Update helper',
      operations: [
        {
          kind: 'modify',
          path: 'src/a.ts',
          expectedSha256: 'a'.repeat(64),
          beforeSha256: 'a'.repeat(64),
          afterSha256: 'b'.repeat(64),
          addedLines: 2,
          removedLines: 1,
          diff: '--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1,2 @@\n-old\n+new\n+line\n',
          newContent: 'new\nline\n'
        }
      ],
      now: 1000
    })

    expect(created.status).toBe('pending')
    expect(created.hasSnapshot).toBe(false)
    expect(store.remoteWorkspace.listChangesets('group-1', { requestId: 'req-1' })).toHaveLength(1)

    const applied = store.remoteWorkspace.markChangesetApplied(
      created.id,
      [
        {
          path: 'src/a.ts',
          existed: true,
          contentBase64: Buffer.from('old\n').toString('base64'),
          beforeSha256: 'a'.repeat(64),
          afterSha256: 'b'.repeat(64)
        }
      ],
      2000
    )
    expect(applied?.status).toBe('applied')
    expect(applied?.hasSnapshot).toBe(true)

    // Create 3 more with snapshots and prune down to 2
    for (let index = 0; index < 3; index += 1) {
      store.remoteWorkspace.createChangeset({
        groupId: 'group-1',
        externalAgentId: 'agent-1',
        requestId: `req-${index + 2}`,
        scope: 'project',
        mode: 'direct',
        status: 'applied',
        summary: `Edit ${index}`,
        operations: [],
        snapshots: [
          {
            path: `f${index}.ts`,
            existed: false,
            beforeSha256: null,
            afterSha256: 'c'.repeat(64)
          }
        ],
        now: 3000 + index
      })
    }
    store.remoteWorkspace.pruneOldSnapshots('group-1', 2)
    expect(store.remoteWorkspace.getChangeset(created.id)?.snapshots).toBeNull()
    expect(store.remoteWorkspace.getChangeset(created.id)?.detail.hasSnapshot).toBe(false)

    const listed = store.remoteWorkspace.listChangesets('group-1')
    expect(listed.filter((item) => item.hasSnapshot)).toHaveLength(2)
    store.close()
  })
})
