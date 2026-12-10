import { describe, expect, it } from 'vitest'
import { probeDirectReleaseFeed } from './coseat-direct-release-feed'

const MAC_MANIFEST = `version: 0.1.2
files:
  - url: Coseat-0.1.2-arm64-mac.zip
    sha512: aaa
    size: 100
  - url: coseat-macos-arm64.dmg
    sha512: bbb
    size: 100
path: Coseat-0.1.2-arm64-mac.zip
vendor:
  daemonProtocolVersion: 69
releaseDate: '2026-12-10T00:00:00.000Z'
`

describe('probeDirectReleaseFeed', () => {
  it('returns ready when platform manifest and all referenced assets exist on R2', async () => {
    const probedUrls: string[] = []
    const result = await probeDirectReleaseFeed('https://dl.coseat.chat/latest/', '0.1.1', {
      manifestName: 'latest-mac.yml',
      runningDaemonProtocolVersion: 69,
      fetchManifest: async (url) => {
        expect(url).toBe('https://dl.coseat.chat/latest/latest-mac.yml')
        return MAC_MANIFEST
      },
      probeAsset: async (url) => {
        probedUrls.push(url)
        return true
      }
    })
    expect(result).toEqual({
      state: 'ready',
      feedUrl: 'https://dl.coseat.chat/latest',
      tag: 'v0.1.2',
      version: '0.1.2'
    })
    expect(probedUrls).toEqual([
      'https://dl.coseat.chat/latest/Coseat-0.1.2-arm64-mac.zip',
      'https://dl.coseat.chat/latest/coseat-macos-arm64.dmg'
    ])
  })

  it('holds updates that would downgrade the running daemon protocol version', async () => {
    const result = await probeDirectReleaseFeed('https://dl.coseat.chat/latest', '0.1.1', {
      manifestName: 'latest-mac.yml',
      runningDaemonProtocolVersion: 70,
      fetchManifest: async () => MAC_MANIFEST,
      probeAsset: async () => true
    })
    expect(result).toEqual({
      state: 'held-daemon-protocol',
      tag: 'v0.1.2',
      version: '0.1.2'
    })
  })

  it('holds newer releases inside the configured update delay window without falling back', async () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z')
    const result = await probeDirectReleaseFeed('https://dl.coseat.chat/latest', '0.1.1', {
      manifestName: 'latest-mac.yml',
      runningDaemonProtocolVersion: 69,
      minReleaseAgeMs: 2 * 24 * 60 * 60 * 1000,
      now,
      fetchManifest: async () => MAC_MANIFEST,
      probeAsset: async () => true
    })
    expect(result).toEqual({
      state: 'held-delay',
      heldRelease: {
        tag: 'v0.1.2',
        version: '0.1.2',
        releasedAt: Date.parse('2026-12-10T00:00:00.000Z')
      }
    })
  })

  it('returns unavailable on prereleases, missing assets, or unreachable feed so GitHub fallback runs', async () => {
    const prerelease = await probeDirectReleaseFeed('https://dl.coseat.chat/latest', '0.1.1', {
      manifestName: 'latest.yml',
      fetchManifest: async () =>
        `version: 0.2.0-rc.1\nfiles:\n  - url: coseat-windows-setup.exe\npath: coseat-windows-setup.exe\n`,
      probeAsset: async () => true
    })
    expect(prerelease).toEqual({ state: 'unavailable' })

    const missingAsset = await probeDirectReleaseFeed('https://dl.coseat.chat/latest', '0.1.1', {
      manifestName: 'latest-mac.yml',
      runningDaemonProtocolVersion: 69,
      fetchManifest: async () => MAC_MANIFEST,
      probeAsset: async (url) => !url.endsWith('.zip')
    })
    expect(missingAsset).toEqual({ state: 'unavailable' })

    const networkError = await probeDirectReleaseFeed('https://dl.coseat.chat/latest', '0.1.1', {
      manifestName: 'latest.yml',
      fetchManifest: async () => {
        throw new Error('ECONNRESET')
      }
    })
    expect(networkError).toEqual({ state: 'unavailable' })
  })
})
