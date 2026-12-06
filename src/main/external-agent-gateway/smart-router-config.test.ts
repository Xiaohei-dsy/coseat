import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resetCoseatCloudAuthCacheForTests } from './coseat-cloud-auth'
import { setCachedCloudSession } from './coseat-cloud-session-store'
import {
  defaultSmartRouterConfigPath,
  inspectSmartRouterConfig,
  loadSmartRouterConfig,
  saveSmartRouterConfig,
  validateSmartRouterEndpointUrl
} from './smart-router-config'

describe('loadSmartRouterConfig', () => {
  const tempDirs: string[] = []

  function makeTempConfig(content?: string): string {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'orca-smart-router-cfg-'))
    tempDirs.push(dir)
    const file = path.join(dir, 'smart-router.json')
    if (content !== undefined) {
      writeFileSync(file, content, 'utf8')
    }
    return file
  }

  function seedCloudSession(cloudSessionPath: string): void {
    setCachedCloudSession(
      {
        apiBaseUrl: 'http://127.0.0.1:8787',
        accessToken: 'coseat_access_live_token',
        accessExpiresAtMs: 4_102_444_800_000,
        refreshToken: 'coseat_refresh_live_token',
        user: {
          id: 'u_cloud_1',
          email: 'cloud@coseat.chat',
          handle: 'cloud_user',
          displayName: 'Cloud User',
          avatarUrl: null,
          statusText: '',
          status: 'active',
          role: 'user'
        },
        quota: { enabled: true, dateUtc: '2026-12-04', used: 12, limit: 200, remaining: 188 },
        announcementText: null
      },
      cloudSessionPath
    )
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

  it('returns unconfigured defaults when signed out even if legacy BYOK file keys and env vars exist', async () => {
    const configPath = makeTempConfig(
      JSON.stringify({
        apiKey: 'ts_legacy_file_key_123',
        model: 'jev-custom',
        endpointUrl: 'https://custom.example/v1/systemone',
        threshold: 0.72,
        maxResponders: 5
      })
    )
    const missingSession = path.join(path.dirname(configPath), 'missing-cloud-session.json')
    const env = {
      COSEAT_CLOUD_SESSION_PATH: missingSession,
      TYPESAFE_API_KEY: 'ts_env_key_999',
      TYPESAFE_SMART_ROUTER_MODEL: 'jev-env',
      TYPESAFE_SMART_ROUTER_THRESHOLD: '0.8',
      TYPESAFE_SMART_ROUTER_ENDPOINT: 'https://env.example/v1/systemone',
      TYPESAFE_SMART_ROUTER_MAX_RESPONDERS: '9'
    }

    const cfg = await loadSmartRouterConfig({ configPath, env })
    expect(cfg).toEqual({
      apiKey: null,
      endpointUrl: '',
      model: 'jev-latest',
      threshold: 0.55,
      maxResponders: 5,
      source: 'none'
    })

    const view = await inspectSmartRouterConfig({ configPath, env })
    expect(view).toEqual({
      configured: false,
      apiKeySource: 'none',
      cloudQuota: null,
      maxResponders: 5
    })
  })

  it('uses signed-in Coseat Cloud hosted router exclusively while applying local maxResponders preference', async () => {
    const configPath = makeTempConfig(
      JSON.stringify({
        apiKey: 'ts_should_be_ignored',
        endpointUrl: 'https://ignored.example/v1/systemone',
        model: 'jev-ignored',
        threshold: 0.9,
        maxResponders: 4
      })
    )
    const cloudSessionPath = path.join(path.dirname(configPath), 'cloud-session.json')
    seedCloudSession(cloudSessionPath)

    const env = {
      COSEAT_CLOUD_API_URL: 'http://127.0.0.1:8787',
      COSEAT_CLOUD_SESSION_PATH: cloudSessionPath,
      TYPESAFE_API_KEY: 'ts_env_also_ignored'
    }
    const cloudCfg = await loadSmartRouterConfig({ configPath, env })
    expect(cloudCfg).toEqual({
      apiKey: 'coseat_access_live_token',
      endpointUrl: 'http://127.0.0.1:8787/v1/smart-router/systemone',
      model: 'jev-latest',
      threshold: 0.55,
      maxResponders: 4,
      source: 'coseat_cloud'
    })

    const inspectedCloud = await inspectSmartRouterConfig({ configPath, env })
    expect(inspectedCloud).toEqual({
      configured: true,
      apiKeySource: 'coseat_cloud',
      cloudQuota: {
        enabled: true,
        dateUtc: '2026-12-04',
        used: 12,
        limit: 200,
        remaining: 188
      },
      maxResponders: 4
    })
  })

  it('respects COSEAT_SMART_ROUTER_CONFIG with fallback to legacy ORCA_SMART_ROUTER_CONFIG for maxResponders', async () => {
    expect(defaultSmartRouterConfigPath()).toBe(
      path.join(os.homedir(), '.coseat', 'smart-router.json')
    )
    const legacyPath = makeTempConfig(JSON.stringify({ maxResponders: 2 }))
    const coseatPath = makeTempConfig(JSON.stringify({ maxResponders: 6 }))
    const missingSession = path.join(path.dirname(coseatPath), 'missing-cloud.json')

    const cfgLegacy = await loadSmartRouterConfig({
      env: { ORCA_SMART_ROUTER_CONFIG: legacyPath, COSEAT_CLOUD_SESSION_PATH: missingSession }
    })
    expect(cfgLegacy.maxResponders).toBe(2)

    const cfgCoseat = await loadSmartRouterConfig({
      env: {
        COSEAT_SMART_ROUTER_CONFIG: coseatPath,
        ORCA_SMART_ROUTER_CONFIG: legacyPath,
        COSEAT_CLOUD_SESSION_PATH: missingSession
      }
    })
    expect(cfgCoseat.maxResponders).toBe(6)
  })

  it('saves and resets maxResponders atomically with 0o600 permissions while stripping legacy BYOK fields', async () => {
    const configPath = makeTempConfig(
      JSON.stringify({
        apiKey: 'ts_legacy_secret_to_strip',
        endpointUrl: 'https://api.typesafe.ai/v1/systemone',
        model: 'jev-1.15.0',
        threshold: 0.7,
        maxResponders: 2
      })
    )
    const missingSession = path.join(path.dirname(configPath), 'missing-cloud.json')
    const env = { COSEAT_CLOUD_SESSION_PATH: missingSession }

    const saved = await saveSmartRouterConfig({ maxResponders: 7 }, { configPath, env })
    expect(saved).toEqual({
      configured: false,
      apiKeySource: 'none',
      cloudQuota: null,
      maxResponders: 7
    })
    expect(JSON.parse(readFileSync(configPath, 'utf8'))).toEqual({ maxResponders: 7 })
    if (process.platform !== 'win32') {
      expect(statSync(configPath).mode & 0o777).toBe(0o600)
    }

    const clamped = await saveSmartRouterConfig({ maxResponders: 99 }, { configPath, env })
    expect(clamped.maxResponders).toBe(10)

    const reset = await saveSmartRouterConfig({ maxResponders: null }, { configPath, env })
    expect(reset.maxResponders).toBe(3)
    expect(JSON.parse(readFileSync(configPath, 'utf8'))).toEqual({})

    expect(() => validateSmartRouterEndpointUrl('http://insecure.example/v1/systemone')).toThrow(
      'HTTPS'
    )
    expect(validateSmartRouterEndpointUrl('http://127.0.0.1:8787/v1/smart-router/systemone')).toBe(
      'http://127.0.0.1:8787/v1/smart-router/systemone'
    )
  })
})
