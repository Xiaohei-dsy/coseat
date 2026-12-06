import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import * as z from 'zod'
import {
  getCoseatCloudAccountStatus,
  getValidCoseatAccessToken,
  resetCoseatCloudAuthCacheForTests,
  signInCoseatCloudAccount,
  signOutCoseatCloudAccount,
  updateCoseatCloudProfile
} from './coseat-cloud-auth'

const tempDirs: string[] = []

function makeSessionPath(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'coseat-cloud-auth-test-'))
  tempDirs.push(dir)
  return path.join(dir, 'cloud-session.json')
}

afterEach(() => {
  resetCoseatCloudAuthCacheForTests()
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('coseat-cloud-auth', () => {
  it('completes PKCE loopback sign-in, encrypts refresh token on disk, refreshes after restart, and signs out', async () => {
    const sessionPath = makeSessionPath()
    let refreshCalls = 0
    let logoutCalls = 0

    const mockCodec = {
      async encrypt(plaintext: string) {
        return { encrypted: Buffer.from(`enc:${plaintext}`, 'utf8').toString('base64') }
      },
      async decrypt(record: { encrypted?: string; plaintext?: string }) {
        if (!record.encrypted) {
          return null
        }
        const decoded = Buffer.from(record.encrypted, 'base64').toString('utf8')
        return decoded.startsWith('enc:') ? decoded.slice(4) : null
      }
    }

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.endsWith('/v1/auth/desktop/exchange')) {
        return new Response(
          JSON.stringify({
            accessToken: 'jwt-initial',
            refreshToken: 'rt-initial',
            expiresInSeconds: 900,
            user: {
              id: 'u-1',
              email: 'dev@coseat.chat',
              displayName: 'Dev',
              avatarUrl: null,
              role: 'user',
              status: 'active'
            },
            quota: { enabled: true, dateUtc: '2026-12-04', used: 3, limit: 50, remaining: 47 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.endsWith('/v1/auth/refresh')) {
        refreshCalls += 1
        const body = z
          .object({ refreshToken: z.string().optional() })
          .parse(JSON.parse(String(init?.body ?? '{}')))
        expect(body.refreshToken).toBe('rt-initial')
        return new Response(
          JSON.stringify({
            accessToken: 'jwt-rotated',
            refreshToken: 'rt-rotated',
            expiresInSeconds: 900,
            user: {
              id: 'u-1',
              email: 'dev@coseat.chat',
              displayName: 'Dev',
              avatarUrl: null,
              role: 'user',
              status: 'active'
            },
            quota: { enabled: true, dateUtc: '2026-12-04', used: 4, limit: 50, remaining: 46 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.endsWith('/v1/auth/logout')) {
        logoutCalls += 1
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return new Response('not found', { status: 404 })
    }

    const signedIn = await signInCoseatCloudAccount({
      apiBaseUrl: 'https://api.coseat.chat',
      sessionPath,
      secretCodec: mockCodec,
      fetchImpl: mockFetch,
      openExternal: async (loginUrl) => {
        const parsed = new URL(loginUrl)
        const redirectUri = parsed.searchParams.get('redirect_uri')!
        const state = parsed.searchParams.get('state')!
        const callbackUrl = new URL(redirectUri)
        callbackUrl.searchParams.set('code', 'one-time-auth-code-123456')
        callbackUrl.searchParams.set('state', state)
        await fetch(callbackUrl.toString())
      }
    })

    expect(signedIn.signedIn).toBe(true)
    expect(signedIn.user?.email).toBe('dev@coseat.chat')
    expect(signedIn.quota?.remaining).toBe(47)

    // Plaintext refresh token must not appear on disk when encryption is available.
    const rawDisk = readFileSync(sessionPath, 'utf8')
    expect(rawDisk).not.toContain('rt-initial')

    // Simulate app restart: clear in-memory cache and restore + rotate access token.
    resetCoseatCloudAuthCacheForTests()
    const refreshed = await getValidCoseatAccessToken({
      apiBaseUrl: 'https://api.coseat.chat',
      sessionPath,
      secretCodec: mockCodec,
      fetchImpl: mockFetch
    })
    expect(refreshed?.accessToken).toBe('jwt-rotated')
    expect(refreshCalls).toBe(1)

    const signedOut = await signOutCoseatCloudAccount({
      apiBaseUrl: 'https://api.coseat.chat',
      sessionPath,
      secretCodec: mockCodec,
      fetchImpl: mockFetch
    })
    expect(signedOut.signedIn).toBe(false)
    expect(logoutCalls).toBe(1)

    const afterSignOut = await getCoseatCloudAccountStatus({
      apiBaseUrl: 'https://api.coseat.chat',
      sessionPath,
      secretCodec: mockCodec
    })
    expect(afterSignOut.signedIn).toBe(false)
  })

  it('updates cloud profile with 401 refresh retry and surfaces 409 handle conflict without signing out', async () => {
    const sessionPath = makeSessionPath()
    let patchAttempts = 0

    const mockCodec = {
      async encrypt(plaintext: string) {
        return { encrypted: Buffer.from(`enc:${plaintext}`, 'utf8').toString('base64') }
      },
      async decrypt(record: { encrypted?: string; plaintext?: string }) {
        if (!record.encrypted) {
          return null
        }
        const decoded = Buffer.from(record.encrypted, 'base64').toString('utf8')
        return decoded.startsWith('enc:') ? decoded.slice(4) : null
      }
    }

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.endsWith('/v1/auth/desktop/exchange')) {
        return new Response(
          JSON.stringify({
            accessToken: 'jwt-stale',
            refreshToken: 'rt-1',
            expiresInSeconds: 900,
            user: {
              id: 'u-1',
              email: 'dev@coseat.chat',
              handle: 'dev_user',
              displayName: 'Dev',
              avatarUrl: null,
              statusText: '',
              role: 'user',
              status: 'active'
            },
            quota: { enabled: true, dateUtc: '2026-12-05', used: 0, limit: 50, remaining: 50 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.endsWith('/v1/auth/refresh')) {
        return new Response(
          JSON.stringify({
            accessToken: 'jwt-fresh',
            refreshToken: 'rt-2',
            expiresInSeconds: 900,
            user: {
              id: 'u-1',
              email: 'dev@coseat.chat',
              handle: 'dev_user',
              displayName: 'Dev',
              avatarUrl: null,
              statusText: '',
              role: 'user',
              status: 'active'
            },
            quota: { enabled: true, dateUtc: '2026-12-05', used: 0, limit: 50, remaining: 50 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.endsWith('/v1/me') && init?.method === 'PATCH') {
        patchAttempts += 1
        const auth = new Headers(init.headers).get('Authorization')
        if (auth === 'Bearer jwt-stale') {
          return new Response(JSON.stringify({ error: 'Expired' }), { status: 401 })
        }
        const body = z
          .object({
            handle: z.string().optional(),
            displayName: z.string().optional(),
            statusText: z.string().optional()
          })
          .parse(JSON.parse(String(init.body ?? '{}')))
        if (body.handle === 'taken_id') {
          return new Response(
            JSON.stringify({ error: 'This Coseat ID is already taken.', code: 'handle_taken' }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          )
        }
        return new Response(
          JSON.stringify({
            user: {
              id: 'u-1',
              email: 'dev@coseat.chat',
              handle: body.handle ?? 'dev_user',
              displayName: body.displayName ?? 'Dev',
              avatarUrl: null,
              statusText: body.statusText ?? '',
              role: 'user',
              status: 'active'
            },
            quota: { enabled: true, dateUtc: '2026-12-05', used: 0, limit: 50, remaining: 50 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response('not found', { status: 404 })
    }

    await signInCoseatCloudAccount({
      apiBaseUrl: 'https://api.coseat.chat',
      sessionPath,
      secretCodec: mockCodec,
      fetchImpl: mockFetch,
      openExternal: async (loginUrl) => {
        const parsed = new URL(loginUrl)
        const callbackUrl = new URL(parsed.searchParams.get('redirect_uri')!)
        callbackUrl.searchParams.set('code', 'code-1234567890abcdef')
        callbackUrl.searchParams.set('state', parsed.searchParams.get('state')!)
        await fetch(callbackUrl.toString())
      }
    })

    // First PATCH hits 401 -> refreshes token -> retries and succeeds
    const updated = await updateCoseatCloudProfile(
      { displayName: '小黑', handle: 'XiaoHei', statusText: '专注开发' },
      {
        apiBaseUrl: 'https://api.coseat.chat',
        sessionPath,
        secretCodec: mockCodec,
        fetchImpl: mockFetch
      }
    )
    expect(patchAttempts).toBe(2)
    expect(updated.user?.displayName).toBe('小黑')
    expect(updated.user?.handle).toBe('XiaoHei')
    expect(updated.user?.statusText).toBe('专注开发')

    // 409 handle conflict rejects cleanly without clearing session
    await expect(
      updateCoseatCloudProfile(
        { handle: 'taken_id' },
        {
          apiBaseUrl: 'https://api.coseat.chat',
          sessionPath,
          secretCodec: mockCodec,
          fetchImpl: mockFetch
        }
      )
    ).rejects.toThrow(/HANDLE_TAKEN/)

    const stillSignedIn = await getCoseatCloudAccountStatus({
      apiBaseUrl: 'https://api.coseat.chat',
      sessionPath,
      secretCodec: mockCodec
    })
    expect(stillSignedIn.signedIn).toBe(true)
    expect(stillSignedIn.user?.handle).toBe('XiaoHei')
  })
})
