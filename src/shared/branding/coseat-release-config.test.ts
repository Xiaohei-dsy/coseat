import { afterEach, describe, expect, it } from 'vitest'
import {
  buildCoseatFeedbackIssueUrl,
  COSEAT_GITHUB_SLUG,
  COSEAT_GITHUB_URL,
  COSEAT_UPDATE_FEED_URL,
  DEFAULT_COSEAT_GITHUB_OWNER,
  DEFAULT_COSEAT_GITHUB_REPO,
  DEFAULT_COSEAT_UPDATE_FEED_URL,
  resolveCoseatReleaseRepo,
  resolveCoseatUpdateFeedUrl
} from './coseat-release-config'

afterEach(() => {
  delete globalThis.COSEAT_BUILD_PUBLISH_OWNER
  delete globalThis.COSEAT_BUILD_PUBLISH_REPO
  delete globalThis.COSEAT_BUILD_UPDATE_FEED_URL
})

describe('coseat-release-config', () => {
  it('resolves the default Coseat GitHub repository without referencing upstream stablyai/orca', () => {
    expect(COSEAT_GITHUB_SLUG).toBe(`${DEFAULT_COSEAT_GITHUB_OWNER}/${DEFAULT_COSEAT_GITHUB_REPO}`)
    expect(COSEAT_GITHUB_URL).toBe('https://github.com/Xiaohei-dsy/coseat')
    expect(COSEAT_GITHUB_SLUG).not.toContain('stablyai')
  })

  it('supports build-time global overrides and rejects unsafe path segments', () => {
    globalThis.COSEAT_BUILD_PUBLISH_OWNER = 'example-org'
    globalThis.COSEAT_BUILD_PUBLISH_REPO = 'coseat-fork'

    expect(resolveCoseatReleaseRepo()).toEqual({
      owner: 'example-org',
      repo: 'coseat-fork',
      slug: 'example-org/coseat-fork',
      url: 'https://github.com/example-org/coseat-fork'
    })

    // Unsafe segments with slashes or spaces must fall back instead of injecting path traversal.
    expect(
      resolveCoseatReleaseRepo({
        owner: '../evil/owner',
        repo: 'bad repo'
      })
    ).toEqual({
      owner: 'example-org',
      repo: 'coseat-fork',
      slug: 'example-org/coseat-fork',
      url: 'https://github.com/example-org/coseat-fork'
    })
  })

  it('builds a properly encoded GitHub New Issue feedback URL and returns null when disabled', () => {
    expect(buildCoseatFeedbackIssueUrl({}, null)).toBeNull()
    expect(buildCoseatFeedbackIssueUrl({}, '   ')).toBeNull()

    const url = buildCoseatFeedbackIssueUrl(
      {
        appVersion: '0.1.0',
        platform: 'darwin',
        arch: 'arm64',
        osVersion: '15.2'
      },
      'https://github.com/Xiaohei-dsy/coseat/'
    )
    expect(url).not.toBeNull()
    const parsed = new URL(url!)
    expect(parsed.origin).toBe('https://github.com')
    expect(parsed.pathname).toBe('/Xiaohei-dsy/coseat/issues/new')
    expect(parsed.searchParams.get('labels')).toBe('feedback')
    expect(parsed.searchParams.get('body')).toContain('- App Version: 0.1.0')
    expect(parsed.searchParams.get('body')).toContain('- Platform: darwin')
    expect(parsed.searchParams.get('body')).toContain('- OS Version: 15.2')
    expect(parsed.searchParams.get('body')).toContain('- Architecture: arm64')
  })

  it('resolves direct R2 update feed URL with build-time, runtime, disable, and protocol validation', () => {
    expect(COSEAT_UPDATE_FEED_URL).toBe(DEFAULT_COSEAT_UPDATE_FEED_URL)
    expect(resolveCoseatUpdateFeedUrl({ env: {} })).toBe('https://dl.coseat.chat/latest')

    globalThis.COSEAT_BUILD_UPDATE_FEED_URL = 'https://cdn.example.com/coseat/latest///'
    expect(resolveCoseatUpdateFeedUrl({ env: {} })).toBe('https://cdn.example.com/coseat/latest')

    expect(
      resolveCoseatUpdateFeedUrl({
        env: { COSEAT_UPDATE_FEED_URL: 'https://mirror.example.com/updates/' }
      })
    ).toBe('https://mirror.example.com/updates')

    expect(resolveCoseatUpdateFeedUrl({ env: { COSEAT_UPDATE_FEED_URL: '' } })).toBeNull()
    expect(resolveCoseatUpdateFeedUrl({ env: { COSEAT_UPDATE_FEED_URL: 'OFF' } })).toBeNull()
    expect(resolveCoseatUpdateFeedUrl({ url: null, env: {} })).toBeNull()

    // Non-HTTP protocols must be rejected and fall back safely.
    expect(
      resolveCoseatUpdateFeedUrl({
        env: { COSEAT_UPDATE_FEED_URL: 'javascript:alert(1)' }
      })
    ).toBe('https://cdn.example.com/coseat/latest')
  })
})
