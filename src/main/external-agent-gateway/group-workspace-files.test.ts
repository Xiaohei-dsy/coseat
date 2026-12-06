import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createBotGroupTables } from '../bots/bot-group-store-tables'
import Database from '../sqlite/sync-database'
import {
  deleteGroupSharedFile,
  importFilesIntoGroupSharedDir,
  listGroupSharedFiles,
  readGroupSharedFilePreview,
  resolveContainedPath
} from './group-workspace-files'
import { writeGroupWorkspaceTextFile } from './group-workspace-file-write'
import {
  getGroupLinkedProjectPath,
  getGroupWorkspaceDigest,
  setGroupLinkedProjectPath,
  setGroupWorkspaceDigest
} from './group-workspace-store'
import { buildDeliverableGroupTurnBody, recordGroupTurnDelivered } from './group-roster-context'
import type { BotGroupMessage } from '../../shared/bots/bot-group'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'orca-group-workspace-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      await rm(dir, { recursive: true, force: true })
    }
  }
})

describe('group-workspace-files security boundaries', () => {
  it('rejects path traversal, absolute paths, and symlink escapes', async () => {
    const root = await makeTempDir()
    const sharedDir = path.join(root, 'group-a', 'files')
    const outsideFile = path.join(root, 'secret.txt')
    await mkdir(sharedDir, { recursive: true })
    await writeFile(outsideFile, 'top-secret')
    await symlink(outsideFile, path.join(sharedDir, 'escape-link.txt'))

    await expect(resolveContainedPath(sharedDir, '../secret.txt')).rejects.toThrow(/traversal/i)
    await expect(resolveContainedPath(sharedDir, '/etc/passwd')).rejects.toThrow(/Absolute/i)
    await expect(resolveContainedPath(sharedDir, 'C:\\Windows\\win.ini')).rejects.toThrow(
      /Absolute/i
    )
    await expect(readGroupSharedFilePreview(sharedDir, 'escape-link.txt')).rejects.toThrow(
      /Symlink escapes/i
    )
    await expect(deleteGroupSharedFile(sharedDir, '')).rejects.toThrow(/required/i)
  })

  it('deduplicates colliding file names on import and preserves existing content', async () => {
    const root = await makeTempDir()
    const sharedDir = path.join(root, 'group-b', 'files')
    const sourceFile = path.join(root, 'report.md')
    await writeFile(sourceFile, '# First')

    const first = await importFilesIntoGroupSharedDir(sharedDir, { sourcePaths: [sourceFile] })
    await writeFile(sourceFile, '# Second')
    const second = await importFilesIntoGroupSharedDir(sharedDir, { sourcePaths: [sourceFile] })

    expect(first[0]?.name).toBe('report.md')
    expect(second[0]?.name).toBe('report (1).md')
    expect(await readFile(path.join(sharedDir, 'report.md'), 'utf8')).toBe('# First')
    expect(await readFile(path.join(sharedDir, 'report (1).md'), 'utf8')).toBe('# Second')

    const listed = await listGroupSharedFiles(sharedDir)
    expect(listed.entries.map((entry) => entry.name)).toEqual(['report (1).md', 'report.md'])

    const preview = await readGroupSharedFilePreview(sharedDir, 'report.md')
    expect(preview.kind).toBe('markdown')
    if (preview.kind === 'markdown') {
      expect(preview.content).toBe('# First')
    }
  })

  it('unlinks symlinks without deleting the external target', async () => {
    const root = await makeTempDir()
    const sharedDir = path.join(root, 'group-c', 'files')
    const outsideFile = path.join(root, 'keep-me.txt')
    await mkdir(sharedDir, { recursive: true })
    await writeFile(outsideFile, 'safe')
    await symlink(outsideFile, path.join(sharedDir, 'link.txt'))

    await deleteGroupSharedFile(sharedDir, 'link.txt')
    expect(await readFile(outsideFile, 'utf8')).toBe('safe')
  })

  it('filters noisy directories when listing a linked project directory', async () => {
    const root = await makeTempDir()
    await mkdir(path.join(root, '.git'), { recursive: true })
    await mkdir(path.join(root, 'node_modules'), { recursive: true })
    await mkdir(path.join(root, 'docs'), { recursive: true })
    await writeFile(path.join(root, 'README.md'), '# Project')

    const listed = await listGroupSharedFiles(root, '', {
      createRoot: false,
      ignoreProjectNoise: true
    })
    expect(listed.entries.map((entry) => entry.name)).toEqual(['docs', 'README.md'])
  })

  it('writes contained text files safely and rejects traversal, symlink escapes, and directories', async () => {
    const root = await makeTempDir()
    const sharedDir = path.join(root, 'group-d', 'files')
    const outsideFile = path.join(root, 'outside.md')
    await mkdir(path.join(sharedDir, 'subdir'), { recursive: true })
    await writeFile(path.join(sharedDir, 'notes.md'), '# Old')
    await writeFile(outsideFile, 'untouched')
    await symlink(outsideFile, path.join(sharedDir, 'escape-write.md'))

    const updated = await writeGroupWorkspaceTextFile(sharedDir, 'notes.md', '# Updated\nBody')
    expect(updated.kind).toBe('markdown')
    if (updated.kind === 'markdown') {
      expect(updated.content).toBe('# Updated\nBody')
    }
    expect(await readFile(path.join(sharedDir, 'notes.md'), 'utf8')).toBe('# Updated\nBody')

    await expect(writeGroupWorkspaceTextFile(sharedDir, '../outside.md', 'pwn')).rejects.toThrow(
      /traversal/i
    )
    await expect(writeGroupWorkspaceTextFile(sharedDir, 'escape-write.md', 'pwn')).rejects.toThrow(
      /Symlink escapes/i
    )
    await expect(writeGroupWorkspaceTextFile(sharedDir, 'subdir', 'pwn')).rejects.toThrow(
      /Only files/i
    )
    expect(await readFile(outsideFile, 'utf8')).toBe('untouched')
  })
})

describe('group-workspace-store persistence and cascade cleanup', () => {
  it('persists linked project paths and clears workspace rows when group is deleted', () => {
    const db = new Database(':memory:')
    createBotGroupTables(db)
    db.prepare('INSERT INTO bot_groups(id, record) VALUES (?, ?)').run(
      'g-1',
      JSON.stringify({ id: 'g-1' })
    )

    setGroupLinkedProjectPath(db, 'g-1', '/tmp/project-a')
    setGroupWorkspaceDigest(db, 'bot-group-member-1', 'g-1', 'deadbeef')

    expect(getGroupLinkedProjectPath(db, 'g-1')).toBe('/tmp/project-a')
    expect(getGroupWorkspaceDigest(db, 'bot-group-member-1')).toBe('deadbeef')

    setGroupLinkedProjectPath(db, 'g-1', null)
    expect(getGroupLinkedProjectPath(db, 'g-1')).toBeNull()

    setGroupLinkedProjectPath(db, 'g-1', '/tmp/project-b')
    db.prepare('DELETE FROM bot_groups WHERE id = ?').run('g-1')

    expect(getGroupLinkedProjectPath(db, 'g-1')).toBeNull()
    expect(getGroupWorkspaceDigest(db, 'bot-group-member-1')).toBeNull()
  })
})

describe('group workspace incremental context injection', () => {
  it('injects on first turn, skips when unchanged, re-injects on change, and does not advance digest before delivery', async () => {
    const root = await makeTempDir()
    const botsRoot = path.join(root, 'bots')
    const projectDir = path.join(root, 'my-repo')
    await mkdir(projectDir, { recursive: true })

    const db = new Database(':memory:')
    createBotGroupTables(db)
    db.prepare('INSERT INTO bot_groups(id, record) VALUES (?, ?)').run(
      'g-ctx',
      JSON.stringify({ id: 'g-ctx' })
    )

    const runtime = { bots: { list: () => [] } }
    const group = {
      id: 'g-ctx',
      name: 'Arch Room',
      folder: 'group-arch',
      members: [],
      externalMembers: undefined,
      remoteMembers: undefined
    }
    const message: BotGroupMessage = {
      id: 'msg-1',
      groupId: 'g-ctx',
      sequence: 1,
      author: { kind: 'owner' },
      text: 'Please review the spec',
      createdAt: 1_000,
      turns: []
    }
    const turn = { sessionId: 'bot-group-member-ctx', botId: 'bot-1', botName: 'Claude' }
    const textOf = (body: { blocks: readonly { type: string; text?: string }[] }) =>
      body.blocks.find((block) => block.type === 'text')?.text ?? ''

    // 1. First turn injects <group_workspace>; without calling recordGroupTurnDelivered, retry still injects.
    const firstAttempt = await buildDeliverableGroupTurnBody(
      runtime,
      db,
      group,
      { message, original: message, turn, context: '' },
      { botsRoot }
    )
    expect(textOf(firstAttempt.body)).toContain('<group_workspace>')
    expect(textOf(firstAttempt.body)).toContain(path.join('group-arch', 'files'))
    expect(textOf(firstAttempt.body)).toContain('Linked local project directory: (none)')

    const retryAttempt = await buildDeliverableGroupTurnBody(
      runtime,
      db,
      group,
      { message, original: message, turn, context: '' },
      { botsRoot }
    )
    expect(textOf(retryAttempt.body)).toContain('<group_workspace>')

    // 2. After recording delivery, unchanged workspace is skipped on the next turn.
    recordGroupTurnDelivered(db, message, turn, retryAttempt.rosterDigest)
    const secondTurn = await buildDeliverableGroupTurnBody(
      runtime,
      db,
      group,
      { message: { ...message, id: 'msg-2', sequence: 2 }, original: message, turn, context: '' },
      { botsRoot }
    )
    expect(textOf(secondTurn.body)).not.toContain('<group_workspace>')

    // 3. Binding a linked project re-injects with the linked project as primary working directory.
    setGroupLinkedProjectPath(db, 'g-ctx', projectDir)
    const afterBind = await buildDeliverableGroupTurnBody(
      runtime,
      db,
      group,
      { message: { ...message, id: 'msg-3', sequence: 3 }, original: message, turn, context: '' },
      { botsRoot }
    )
    expect(textOf(afterBind.body)).toContain('<group_workspace>')
    expect(textOf(afterBind.body)).toContain(`Primary working directory (linked project`)
    expect(textOf(afterBind.body)).toContain(projectDir)
    recordGroupTurnDelivered(db, { ...message, sequence: 3 }, turn, afterBind.rosterDigest)

    // 4. Unbinding re-injects showing (none).
    setGroupLinkedProjectPath(db, 'g-ctx', null)
    const afterUnbind = await buildDeliverableGroupTurnBody(
      runtime,
      db,
      group,
      { message: { ...message, id: 'msg-4', sequence: 4 }, original: message, turn, context: '' },
      { botsRoot }
    )
    expect(textOf(afterUnbind.body)).toContain('<group_workspace>')
    expect(textOf(afterUnbind.body)).toContain('Linked local project directory: (none)')
  })
})
