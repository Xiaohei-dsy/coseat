import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  utimes,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  copyCodexThreadIntoIsolatedHome,
  isBotIsolatedCodexHomePath,
  prepareBotIsolatedCodexHome,
  resolveBotIsolatedCodexHomePath
} from './bot-isolated-codex-home'

describe('bot-isolated-codex-home', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      if (dir) {
        await rm(dir, { recursive: true, force: true })
      }
    }
  })

  async function makeTempDir(prefix: string): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), prefix))
    tempDirs.push(dir)
    return dir
  }

  it('recognizes resolved isolated home paths and keeps sessions/locks private', async () => {
    const root = await makeTempDir('orca-bot-codex-home-')
    const sourceHome = join(root, 'source-codex')
    const isolatedHome = resolveBotIsolatedCodexHomePath(join(root, 'profile'))
    expect(isBotIsolatedCodexHomePath(isolatedHome)).toBe(true)
    expect(isBotIsolatedCodexHomePath(sourceHome)).toBe(false)

    await mkdir(join(sourceHome, 'sessions'), { recursive: true })
    await writeFile(join(sourceHome, 'auth.json'), JSON.stringify({ token: 'source-v1' }))
    await writeFile(join(sourceHome, 'config.toml'), 'model = "gpt-5"\n')

    // Pre-seed a rogue symlink at sessions to verify prepare replaces it with a private directory.
    await mkdir(isolatedHome, { recursive: true })
    await symlink(join(sourceHome, 'sessions'), join(isolatedHome, 'sessions'))

    await prepareBotIsolatedCodexHome({
      sourceHome,
      isolatedHome,
      skipSystemResourceSync: true
    })

    const sessionsInfo = await lstat(join(isolatedHome, 'sessions'))
    expect(sessionsInfo.isSymbolicLink()).toBe(false)
    expect(sessionsInfo.isDirectory()).toBe(true)

    const locksInfo = await lstat(join(isolatedHome, 'thread-writer-locks'))
    expect(locksInfo.isSymbolicLink()).toBe(false)
    expect(locksInfo.isDirectory()).toBe(true)

    expect(await readFile(join(isolatedHome, 'auth.json'), 'utf8')).toBe(
      JSON.stringify({ token: 'source-v1' })
    )
    if (process.platform !== 'win32') {
      const authStat = await stat(join(isolatedHome, 'auth.json'))
      expect(authStat.mode & 0o777).toBe(0o600)
    }
  })

  it('syncs auth.json only when source is newer without clobbering refreshed isolated tokens', async () => {
    const root = await makeTempDir('orca-bot-codex-auth-')
    const sourceHome = join(root, 'source-codex')
    const isolatedHome = resolveBotIsolatedCodexHomePath(join(root, 'profile'))
    await mkdir(sourceHome, { recursive: true })
    await mkdir(isolatedHome, { recursive: true })

    const sourceAuth = join(sourceHome, 'auth.json')
    const isolatedAuth = join(isolatedHome, 'auth.json')
    await writeFile(sourceAuth, JSON.stringify({ token: 'older-source' }))
    await writeFile(isolatedAuth, JSON.stringify({ token: 'newer-isolated' }))
    const tOld = new Date(1_700_000_000_000)
    const tNew = new Date(1_700_000_060_000)
    await utimes(sourceAuth, tOld, tOld)
    await utimes(isolatedAuth, tNew, tNew)

    await prepareBotIsolatedCodexHome({
      sourceHome,
      isolatedHome,
      skipSystemResourceSync: true
    })
    expect(await readFile(isolatedAuth, 'utf8')).toBe(JSON.stringify({ token: 'newer-isolated' }))

    // Now simulate the user re-logging in on the desktop app (source becomes newer).
    await writeFile(sourceAuth, JSON.stringify({ token: 'fresh-desktop-login' }))
    const tNewest = new Date(1_700_000_120_000)
    await utimes(sourceAuth, tNewest, tNewest)

    await prepareBotIsolatedCodexHome({
      sourceHome,
      isolatedHome,
      skipSystemResourceSync: true
    })
    expect(await readFile(isolatedAuth, 'utf8')).toBe(
      JSON.stringify({ token: 'fresh-desktop-login' })
    )
  })

  it('copies an existing rollout with an independent inode and never overwrites isolated history', async () => {
    const root = await makeTempDir('orca-bot-codex-rollout-')
    const fromHome = join(root, 'system-codex')
    const toHome = resolveBotIsolatedCodexHomePath(join(root, 'profile'))
    const threadId = '01a21fc9-17f0-77c0-9d8d-8d4cba387fb7'
    const relative = join('2026', '11', '28', `rollout-2026-11-28T09-33-23-${threadId}.jsonl`)
    const sourceRollout = join(fromHome, 'sessions', relative)
    const targetRollout = join(toHome, 'sessions', relative)

    await mkdir(join(fromHome, 'sessions', '2026', '11', '28'), { recursive: true })
    await writeFile(sourceRollout, '{"type":"turn","text":"hello"}\n')

    const copied = await copyCodexThreadIntoIsolatedHome({ threadId, fromHome, toHome })
    expect(copied).toBe(true)

    const [sourceStat, targetStat] = await Promise.all([lstat(sourceRollout), lstat(targetRollout)])
    expect(targetStat.isSymbolicLink()).toBe(false)
    expect(targetStat.isFile()).toBe(true)
    expect(targetStat.ino).not.toBe(sourceStat.ino)
    expect(await readFile(targetRollout, 'utf8')).toBe('{"type":"turn","text":"hello"}\n')

    // Subsequent turns appended in isolated home must never be overwritten by old source file.
    await writeFile(
      targetRollout,
      '{"type":"turn","text":"hello"}\n{"type":"turn","text":"next"}\n'
    )
    const copiedAgain = await copyCodexThreadIntoIsolatedHome({ threadId, fromHome, toHome })
    expect(copiedAgain).toBe(false)
    expect(await readFile(targetRollout, 'utf8')).toContain('"next"')
  })
})
