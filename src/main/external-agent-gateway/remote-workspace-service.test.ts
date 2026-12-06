import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyRemoteWorkspaceOperations,
  prepareRemoteWorkspaceOperations,
  revertRemoteWorkspaceSnapshots
} from './remote-workspace-changesets'
import { runReadOnlyRemoteGit } from './remote-workspace-git'
import {
  RemoteWorkspaceError,
  isSensitiveWorkspacePath,
  listRemoteWorkspaceFiles,
  readRemoteWorkspaceFile,
  searchRemoteWorkspace
} from './remote-workspace-service'

describe('remote workspace service, git, and changesets', () => {
  const tempDirs: string[] = []

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      if (dir) {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  })

  function makeDir(prefix = 'orca-rw-'): string {
    const dir = mkdtempSync(path.join(os.tmpdir(), prefix))
    tempDirs.push(dir)
    return dir
  }

  it('blocks sensitive files while allowing env templates and blocks traversal/symlinks', async () => {
    const root = makeDir('orca-rw-root-')
    const outside = makeDir('orca-rw-out-')
    writeFileSync(path.join(outside, 'secret.txt'), 'outside-secret', 'utf8')
    writeFileSync(path.join(root, '.env'), 'SECRET=1', 'utf8')
    writeFileSync(path.join(root, '.env.local'), 'SECRET=2', 'utf8')
    writeFileSync(path.join(root, '.env.example'), 'SECRET=changeme', 'utf8')
    writeFileSync(path.join(root, 'private.key'), 'KEY', 'utf8')
    writeFileSync(path.join(root, 'app.ts'), 'export const answer = 42\n', 'utf8')
    mkdirSync(path.join(root, '.git'), { recursive: true })
    writeFileSync(path.join(root, '.git', 'config'), '[core]\n', 'utf8')
    symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'escape.txt'))

    expect(isSensitiveWorkspacePath('.env')).toBe(true)
    expect(isSensitiveWorkspacePath('.env.production')).toBe(true)
    expect(isSensitiveWorkspacePath('.env.example')).toBe(false)
    expect(isSensitiveWorkspacePath('.git/hooks/pre-commit')).toBe(true)
    expect(isSensitiveWorkspacePath('certs/server.pem')).toBe(true)

    const listed = await listRemoteWorkspaceFiles(root, 'project')
    expect(listed.entries.map((e) => e.name).sort()).toEqual(['.env.example', 'app.ts'])

    await expect(readRemoteWorkspaceFile(root, 'project', '.env')).rejects.toThrow(
      RemoteWorkspaceError
    )
    await expect(readRemoteWorkspaceFile(root, 'project', '.git/config')).rejects.toThrow(
      RemoteWorkspaceError
    )
    await expect(readRemoteWorkspaceFile(root, 'project', '../secret.txt')).rejects.toThrow(
      RemoteWorkspaceError
    )
    await expect(readRemoteWorkspaceFile(root, 'project', 'escape.txt')).rejects.toThrow(
      RemoteWorkspaceError
    )

    const example = await readRemoteWorkspaceFile(root, 'project', '.env.example')
    expect(example.content).toBe('SECRET=changeme')

    const search = await searchRemoteWorkspace(root, {
      scope: 'project',
      query: 'SECRET'
    })
    expect(search.matches.map((m) => m.path)).toEqual(['.env.example'])
  })

  it('handles read-only git inspection for both plain folders and git repos', async () => {
    const plain = makeDir('orca-rw-plain-')
    const nonGit = await runReadOnlyRemoteGit(plain, { action: 'status' })
    expect(nonGit.isGitRepo).toBe(false)

    const repo = makeDir('orca-rw-git-')
    execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' })
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo })
    execFileSync('git', ['config', 'user.name', 'Test'], { cwd: repo })
    writeFileSync(path.join(repo, 'hello.txt'), 'line1\n', 'utf8')
    execFileSync('git', ['add', 'hello.txt'], { cwd: repo })
    execFileSync('git', ['commit', '-m', 'init'], { cwd: repo, stdio: 'ignore' })
    writeFileSync(path.join(repo, 'hello.txt'), 'line1\nline2\n', 'utf8')

    const status = await runReadOnlyRemoteGit(repo, { action: 'status' })
    expect(status.isGitRepo).toBe(true)
    expect(status.output).toContain('hello.txt')

    const diff = await runReadOnlyRemoteGit(repo, { action: 'diff' })
    expect(diff.output).toContain('+line2')

    const log = await runReadOnlyRemoteGit(repo, { action: 'log', limit: 5 })
    expect(log.output).toContain('init')
  })

  it('enforces sha256 optimistic lock on apply and undo without partial writes', async () => {
    const root = makeDir('orca-rw-cs-')
    writeFileSync(path.join(root, 'a.ts'), 'const a = 1\n', 'utf8')
    writeFileSync(path.join(root, 'b.ts'), 'const b = 1\n', 'utf8')

    const readA = await readRemoteWorkspaceFile(root, 'project', 'a.ts')
    const readB = await readRemoteWorkspaceFile(root, 'project', 'b.ts')

    const prepared = await prepareRemoteWorkspaceOperations(root, 'project', [
      {
        kind: 'modify',
        path: 'a.ts',
        expectedSha256: readA.sha256,
        edits: [{ oldText: 'const a = 1', newText: 'const a = 2' }]
      },
      {
        kind: 'create',
        path: 'c.ts',
        content: 'export const c = 3\n'
      },
      {
        kind: 'delete',
        path: 'b.ts',
        expectedSha256: readB.sha256
      }
    ])

    // Simulate external modification to a.ts before apply -> must abort atomically without touching c.ts or b.ts
    writeFileSync(path.join(root, 'a.ts'), 'const a = 999\n', 'utf8')
    await expect(applyRemoteWorkspaceOperations(root, 'project', prepared)).rejects.toThrow(
      /local files changed: a\.ts/
    )
    expect(readFileSync(path.join(root, 'b.ts'), 'utf8')).toBe('const b = 1\n')

    // Restore a.ts and apply cleanly
    writeFileSync(path.join(root, 'a.ts'), 'const a = 1\n', 'utf8')
    const snapshots = await applyRemoteWorkspaceOperations(root, 'project', prepared)
    expect(readFileSync(path.join(root, 'a.ts'), 'utf8')).toBe('const a = 2\n')
    expect(readFileSync(path.join(root, 'c.ts'), 'utf8')).toBe('export const c = 3\n')

    // Diverge c.ts after apply -> undo must refuse
    writeFileSync(path.join(root, 'c.ts'), 'export const c = 300\n', 'utf8')
    await expect(revertRemoteWorkspaceSnapshots(root, 'project', snapshots)).rejects.toThrow(
      /modified after apply: c\.ts/
    )

    // Restore c.ts to post-apply state -> undo restores a.ts, b.ts, and deletes c.ts
    writeFileSync(path.join(root, 'c.ts'), 'export const c = 3\n', 'utf8')
    await revertRemoteWorkspaceSnapshots(root, 'project', snapshots)
    expect(readFileSync(path.join(root, 'a.ts'), 'utf8')).toBe('const a = 1\n')
    expect(readFileSync(path.join(root, 'b.ts'), 'utf8')).toBe('const b = 1\n')
    await expect(readRemoteWorkspaceFile(root, 'project', 'c.ts')).rejects.toThrow(
      RemoteWorkspaceError
    )
  })
})
