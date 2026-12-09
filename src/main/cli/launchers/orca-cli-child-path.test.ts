import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveBundledCliLauncherOnStartup } from './cli-dev-launcher'
import { prependOrcaCliDirToChildPath } from './orca-cli-child-path'

describe('prependOrcaCliDirToChildPath packaged launcher resolution', () => {
  it('prefers bin/coseat(.exe) when present and falls back to legacy bin/orca(.exe)', async () => {
    const resourcesPath = '/Applications/Coseat.app/Contents/Resources'
    const primaryMac = join(resourcesPath, 'bin', 'coseat')
    const legacyMac = join(resourcesPath, 'bin', 'orca')

    const envPrimary: Record<string, string> = { PATH: '/usr/bin' }
    expect(
      prependOrcaCliDirToChildPath(envPrimary, {
        isPackaged: true,
        userDataPath: '/Users/alice/Library/Application Support/Coseat',
        resourcesPath,
        platform: 'darwin',
        exists: (p) => p === primaryMac
      })
    ).toBe(primaryMac)

    const envFallback: Record<string, string> = { PATH: '/usr/bin' }
    expect(
      prependOrcaCliDirToChildPath(envFallback, {
        isPackaged: true,
        userDataPath: '/Users/alice/Library/Application Support/Coseat',
        resourcesPath,
        platform: 'darwin',
        exists: (p) => p === legacyMac
      })
    ).toBe(legacyMac)

    const envMissing: Record<string, string> = { PATH: '/usr/bin' }
    expect(
      prependOrcaCliDirToChildPath(envMissing, {
        isPackaged: true,
        userDataPath: '/Users/alice/Library/Application Support/Coseat',
        resourcesPath,
        platform: 'darwin',
        exists: () => false
      })
    ).toBeNull()
    expect(envMissing.PATH).toBe('/usr/bin')

    const tempResources = await mkdtemp(join(tmpdir(), 'coseat-launcher-probe-'))
    try {
      await mkdir(join(tempResources, 'bin'), { recursive: true })
      const legacyOnDisk = join(tempResources, 'bin', 'orca')
      await writeFile(legacyOnDisk, '#!/bin/sh\n', 'utf8')
      await expect(
        resolveBundledCliLauncherOnStartup({
          isPackaged: true,
          platform: 'darwin',
          resourcesPath: tempResources
        })
      ).resolves.toBe(legacyOnDisk)
      const envCached: Record<string, string> = { PATH: '/usr/bin' }
      expect(
        prependOrcaCliDirToChildPath(envCached, {
          isPackaged: true,
          userDataPath: '/Users/alice/Library/Application Support/Coseat',
          resourcesPath: tempResources,
          platform: 'darwin'
        })
      ).toBe(legacyOnDisk)
    } finally {
      await rm(tempResources, { recursive: true, force: true })
    }
  })
})
