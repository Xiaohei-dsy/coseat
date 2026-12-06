import { afterEach, describe, expect, it } from 'vitest'
import { resetCoseatCloudAuthCacheForTests } from './coseat-cloud-auth'
import { getCachedCloudSession, setCachedCloudSession } from './coseat-cloud-session-store'
import {
  buildJevSmartRouteRequest,
  evaluateJevSmartRouteResponse,
  routeGroupMessageWithJev,
  type SmartRouteCandidate
} from './smart-router-jev'

const CANDIDATES: SmartRouteCandidate[] = [
  {
    audienceId: 'bot-fe',
    memberKey: 'local:bot-fe',
    name: '前端助手',
    kind: 'local',
    platform: 'claude',
    role: '负责 React、Tailwind CSS 和 UI 交互'
  },
  {
    audienceId: 'external:ext-be',
    memberKey: 'external:ext-be',
    name: '后端架构师',
    kind: 'external',
    platform: 'codex',
    role: '负责数据库、SQLite Schema 和 API 设计'
  },
  {
    audienceId: 'remote:env-1:bot-qa',
    memberKey: 'remote:env-1:bot-qa',
    name: 'QA Bot',
    kind: 'remote',
    platform: 'claude',
    role: '负责自动化测试与回归验证'
  }
]

const BASE_CONFIG = {
  apiKey: 'ts_secret_abc123456',
  endpointUrl: 'https://api.typesafe.ai/v1/systemone',
  model: 'jev-latest',
  threshold: 0.55,
  maxResponders: 2
}

describe('smart-router-jev decision logic and HTTP client', () => {
  afterEach(() => {
    resetCoseatCloudAuthCacheForTests()
  })
  it('builds a single parallel System One payload with positional keys and masked paths', () => {
    const req = buildJevSmartRouteRequest({
      groupName: 'Dev Team',
      latestMessageText: '请看 /Users/alice/src/App.tsx 的按钮样式',
      recentContext: [
        {
          id: 'm1',
          sequence: 1,
          author: { name: 'Owner', human: true, isOwner: true },
          text: '昨天改了 /Users/alice/db/schema.sql',
          createdAt: 1_000
        }
      ],
      candidates: CANDIDATES,
      config: BASE_CONFIG
    })

    expect(req.model).toBe('jev-latest')
    expect(req.state.latestMessage.text).not.toContain('/Users/alice/')
    expect(req.state.recentMessages[0].text).not.toContain('/Users/alice/')
    expect(Object.keys(req.questions)).toEqual([
      'needs_reply',
      'm_0',
      'm_1',
      'm_2',
      'primary_responder'
    ])
    expect(req.questions.primary_responder).toMatchObject({ type: 'choice' })
  })

  it('returns 0 members when needs_reply is below threshold', () => {
    const outcome = evaluateJevSmartRouteResponse(
      {
        model: 'jev-1.14.0',
        answers: {
          needs_reply: { type: 'noul', noul: 0.18 },
          m_0: { type: 'noul', noul: 0.8 },
          m_1: { type: 'noul', noul: 0.7 },
          m_2: { type: 'noul', noul: 0.2 }
        }
      },
      CANDIDATES,
      BASE_CONFIG,
      120
    )

    expect(outcome.audienceIds).toEqual([])
    expect(outcome.smartRoute).toMatchObject({
      status: 'no_reply',
      model: 'jev-1.14.0',
      needsReplyScore: 0.18,
      selected: []
    })
  })

  it('selects multiple members above threshold sorted descending and capped at maxResponders', () => {
    const outcome = evaluateJevSmartRouteResponse(
      {
        model: 'jev-latest',
        answers: {
          needs_reply: { type: 'noul', noul: 0.94 },
          m_0: { type: 'noul', noul: 0.82 },
          m_1: { type: 'noul', noul: 0.91 },
          m_2: { type: 'noul', noul: 0.65 }
        }
      },
      CANDIDATES,
      BASE_CONFIG,
      95
    )

    expect(outcome.audienceIds).toEqual(['external:ext-be', 'bot-fe'])
    expect(outcome.smartRoute.status).toBe('routed')
    expect(outcome.smartRoute.selected).toEqual([
      { memberKey: 'external:ext-be', name: '后端架构师', score: 0.91 },
      { memberKey: 'local:bot-fe', name: '前端助手', score: 0.82 }
    ])
  })

  it('falls back to primary_responder choice or selected field when needs_reply is high but individual nouls are below threshold', () => {
    const outcome = evaluateJevSmartRouteResponse(
      {
        model: 'jev-latest',
        answers: {
          needs_reply: { type: 'noul', noul: 0.88 },
          m_0: { type: 'noul', noul: 0.41 },
          m_1: { type: 'noul', noul: 0.44 },
          m_2: { type: 'noul', noul: 0.2 },
          primary_responder: {
            type: 'choice',
            selected: 'm_1',
            probabilities: { m_0: 0.2, m_1: 0.72, m_2: 0.05, none: 0.03 }
          }
        }
      },
      CANDIDATES,
      BASE_CONFIG,
      110
    )

    expect(outcome.audienceIds).toEqual(['external:ext-be'])
    expect(outcome.smartRoute.selected?.[0]).toEqual({
      memberKey: 'external:ext-be',
      name: '后端架构师',
      score: 0.72
    })
  })

  it('returns unconfigured without calling fetch when apiKey is missing', async () => {
    let called = false
    const fakeFetch = async (): Promise<Response> => {
      called = true
      throw new Error('should not be called')
    }

    const outcome = await routeGroupMessageWithJev(
      {
        groupName: 'Dev Team',
        latestMessageText: 'Hi',
        recentContext: [],
        candidates: CANDIDATES,
        config: { ...BASE_CONFIG, apiKey: null }
      },
      fakeFetch
    )

    expect(called).toBe(false)
    expect(outcome.audienceIds).toEqual([])
    expect(outcome.smartRoute.status).toBe('unconfigured')
  })

  it('redacts API key from error details and handles HTTP failures safely', async () => {
    const fakeFetch = async (): Promise<Response> =>
      new Response(`Unauthorized for key ${BASE_CONFIG.apiKey}`, {
        status: 401
      })

    const outcome = await routeGroupMessageWithJev(
      {
        groupName: 'Dev Team',
        latestMessageText: 'Help me debug',
        recentContext: [],
        candidates: CANDIDATES,
        config: BASE_CONFIG
      },
      fakeFetch
    )

    expect(outcome.audienceIds).toEqual([])
    expect(outcome.smartRoute.status).toBe('error')
    expect(outcome.smartRoute.error).toContain('HTTP 401')
    expect(outcome.smartRoute.error).not.toContain(BASE_CONFIG.apiKey)
  })

  it('captures Coseat Cloud quota headers and surfaces clean 429 quota messages', async () => {
    setCachedCloudSession(
      {
        apiBaseUrl: 'http://127.0.0.1:8787',
        accessToken: 'cloud_access_1',
        accessExpiresAtMs: Date.UTC(2099, 0, 1),
        refreshToken: 'cloud_refresh_1',
        user: {
          id: 'u_quota',
          email: 'quota@coseat.chat',
          handle: 'quota_user',
          displayName: 'Quota User',
          avatarUrl: null,
          statusText: '',
          status: 'active',
          role: 'user'
        },
        quota: { enabled: true, dateUtc: '2026-12-04', used: 1, limit: 200, remaining: 199 },
        announcementText: null
      },
      '/tmp/test-cloud-session.json'
    )

    const okFetch = async (): Promise<Response> =>
      new Response(
        JSON.stringify({
          model: 'jev-latest',
          answers: {
            needs_reply: { type: 'noul', noul: 0.92 },
            m_0: { type: 'noul', noul: 0.9 },
            m_1: { type: 'noul', noul: 0.1 },
            m_2: { type: 'noul', noul: 0.1 }
          }
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Coseat-Quota-Used': '2',
            'X-Coseat-Quota-Limit': '200',
            'X-Coseat-Quota-Remaining': '198'
          }
        }
      )

    const routed = await routeGroupMessageWithJev(
      {
        groupName: 'Dev Team',
        latestMessageText: 'Button spacing looks off',
        recentContext: [],
        candidates: CANDIDATES,
        config: {
          ...BASE_CONFIG,
          apiKey: 'cloud_access_1',
          endpointUrl: 'http://127.0.0.1:8787/v1/smart-router/systemone',
          source: 'coseat_cloud'
        }
      },
      okFetch
    )
    expect(routed.smartRoute.status).toBe('routed')
    expect(getCachedCloudSession()?.quota).toMatchObject({ used: 2, limit: 200, remaining: 198 })

    const quotaExhaustedFetch = async (): Promise<Response> =>
      new Response(JSON.stringify({ error: 'Daily free smart-routing quota reached (200/day).' }), {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'X-Coseat-Quota-Used': '200',
          'X-Coseat-Quota-Limit': '200',
          'X-Coseat-Quota-Remaining': '0'
        }
      })

    const exhausted = await routeGroupMessageWithJev(
      {
        groupName: 'Dev Team',
        latestMessageText: 'Another question',
        recentContext: [],
        candidates: CANDIDATES,
        config: {
          ...BASE_CONFIG,
          apiKey: 'cloud_access_1',
          endpointUrl: 'http://127.0.0.1:8787/v1/smart-router/systemone',
          source: 'coseat_cloud'
        }
      },
      quotaExhaustedFetch
    )
    expect(exhausted.smartRoute.status).toBe('error')
    expect(exhausted.smartRoute.error).toContain(
      'Daily free smart-routing quota reached (200/day).'
    )
    expect(getCachedCloudSession()?.quota?.remaining).toBe(0)
  })
})
