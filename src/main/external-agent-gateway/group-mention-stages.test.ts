import { describe, expect, it } from 'vitest'
import type { BotGroup, BotGroupMessage } from '../../shared/bots/bot-group'
import type { SmartRouteCandidate } from './smart-router-jev-decision'
import {
  buildJevMentionStagesRequest,
  evaluateJevMentionStagesResponse,
  planMentionStagesWithJev
} from './smart-router-jev-stages'
import {
  findInFlightRootMembers,
  findPendingMentionStageTargets,
  resolveMessageCoordinationHint
} from './group-mention-coordination'
import { stopPendingMentionStages } from './group-mention-stages'

const CODEX: SmartRouteCandidate = {
  audienceId: 'bot-codex',
  memberKey: 'local:bot-codex',
  name: 'Codex',
  kind: 'local',
  role: 'Code and image asset generator'
}

const GROK: SmartRouteCandidate = {
  audienceId: 'external:ext-grok',
  memberKey: 'external:ext-grok',
  name: 'Grok',
  kind: 'external',
  platform: 'grok',
  role: 'Social conversion reviewer'
}

const CLAUDE: SmartRouteCandidate = {
  audienceId: 'bot-claude',
  memberKey: 'local:bot-claude',
  name: 'Claude Code',
  kind: 'local',
  role: 'Final synthesizer and lead engineer'
}

const BASE_CONFIG = {
  apiKey: 'ts_test_123456',
  endpointUrl: 'https://api.typesafe.ai/v1/systemone',
  model: 'jev-latest',
  threshold: 0.55,
  maxResponders: 3
}

function makeMessage(overrides: Partial<BotGroupMessage>): BotGroupMessage {
  return {
    id: 'msg-root',
    groupId: 'grp-1',
    sequence: 10,
    author: { kind: 'owner' },
    text: '@Codex draft v1 then @Grok review it',
    createdAt: 1_700_000_000_000,
    turns: [],
    ...overrides
  }
}

describe('Jev semantic mention staging', () => {
  it('plans 2-member inverted phrasing with upstream actor first', () => {
    const req = buildJevMentionStagesRequest({
      groupName: 'E-commerce',
      latestMessageText: '@Grok 待会儿审一下 @Codex 出的图',
      recentContext: [],
      candidates: [GROK, CODEX],
      config: BASE_CONFIG
    })
    expect(Object.keys(req.questions)).toEqual(['has_dependency', 'first_actor'])

    const outcome = evaluateJevMentionStagesResponse(
      {
        model: 'jev-latest',
        answers: {
          has_dependency: { noul: 0.91 },
          first_actor: { choice: 'm_1' }
        }
      },
      [GROK, CODEX],
      'jev-latest',
      180
    )
    expect(outcome).toEqual({
      kind: 'staged',
      model: 'jev-latest',
      latencyMs: 180,
      stages: [
        { memberKeys: ['bot-codex'], memberNames: ['Codex'], status: 'active' },
        { memberKeys: ['external:ext-grok'], memberNames: ['Grok'], status: 'pending' }
      ]
    })
  })

  it('returns parallel when dependency score is below threshold', () => {
    const outcome = evaluateJevMentionStagesResponse(
      {
        answers: {
          has_dependency: { noul: 0.25 },
          first_actor: { choice: 'm_0' }
        }
      },
      [CODEX, GROK],
      'jev-latest',
      120
    )
    expect(outcome).toEqual({ kind: 'parallel', model: 'jev-latest', latencyMs: 120 })
  })

  it('buckets 3+ members into stages and collapses empty intermediate buckets', () => {
    const outcome = evaluateJevMentionStagesResponse(
      {
        answers: {
          has_dependency: { noul: 0.88 },
          stage_m_0: { choice: 'stage_1' },
          stage_m_1: { choice: 'stage_1' },
          stage_m_2: { choice: 'stage_3' }
        }
      },
      [CODEX, GROK, CLAUDE],
      'jev-latest',
      240
    )
    expect(outcome).toEqual({
      kind: 'staged',
      model: 'jev-latest',
      latencyMs: 240,
      stages: [
        {
          memberKeys: ['bot-codex', 'external:ext-grok'],
          memberNames: ['Codex', 'Grok'],
          status: 'active'
        },
        {
          memberKeys: ['bot-claude'],
          memberNames: ['Claude Code'],
          status: 'pending'
        }
      ]
    })
  })

  it('falls back cleanly when API key is unconfigured or fetch fails', async () => {
    const unconfigured = await planMentionStagesWithJev({
      groupName: 'Team',
      latestMessageText: '@Codex @Grok',
      recentContext: [],
      candidates: [CODEX, GROK],
      config: { ...BASE_CONFIG, apiKey: null }
    })
    expect(unconfigured).toEqual({ kind: 'fallback', reason: 'unconfigured' })

    const errored = await planMentionStagesWithJev(
      {
        groupName: 'Team',
        latestMessageText: '@Codex @Grok',
        recentContext: [],
        candidates: [CODEX, GROK],
        config: BASE_CONFIG
      },
      async () => new Response('boom', { status: 503 })
    )
    expect(errored).toEqual({ kind: 'fallback', reason: 'error' })
  })
})

describe('Multi-mention coordination hints', () => {
  it('gives Stage 0 a backend-managed handoff note without self-wait instructions', () => {
    const root = makeMessage({
      mentionStages: {
        status: 'running',
        currentStageIndex: 0,
        stages: [
          {
            memberKeys: ['bot-codex'],
            memberNames: ['Codex'],
            status: 'active',
            dispatchedMessageId: 'msg-root'
          },
          {
            memberKeys: ['external:ext-grok'],
            memberNames: ['Grok'],
            status: 'pending'
          }
        ]
      }
    })
    const stage0Hint = resolveMessageCoordinationHint(root, root, 'Codex')
    expect(stage0Hint).toContain('automatically wake the next stage (Grok)')
    expect(stage0Hint).toContain('Do NOT @-mention Grok')

    const stage1Message = makeMessage({
      id: 'stage:msg-root:1',
      rootRequestId: 'msg-root'
    })
    const withStage1 = makeMessage({
      mentionStages: {
        status: 'running',
        currentStageIndex: 1,
        stages: [
          {
            memberKeys: ['bot-codex'],
            memberNames: ['Codex'],
            status: 'done',
            dispatchedMessageId: 'msg-root'
          },
          {
            memberKeys: ['external:ext-grok'],
            memberNames: ['Grok'],
            status: 'active',
            dispatchedMessageId: 'stage:msg-root:1'
          }
        ]
      }
    })
    expect(resolveMessageCoordinationHint(stage1Message, withStage1, 'Grok')).toBeUndefined()
  })

  it('gives non-smart parallel multi-mention turns a natural waiting hint forbidding @ in waits', () => {
    const root = makeMessage({
      turns: [
        {
          operationId: 'op-1',
          botId: 'bot-codex',
          botName: 'Codex',
          avatar: null,
          agent: 'codex',
          sessionId: 's-1'
        }
      ],
      externalAsks: [
        {
          requestId: 'req-1',
          externalAgentId: 'ext-grok',
          name: 'Grok',
          platform: 'grok',
          avatar: null,
          state: 'queued'
        }
      ]
    })
    const hint = resolveMessageCoordinationHint(root, root, 'Grok')
    expect(hint).toContain('own natural voice')
    expect(hint).toContain('NEVER put "@" before their name')
    expect(hint).toContain('NOT @Codex')
  })
})

describe('In-flight anti-loop guard and stop cancellation', () => {
  const room: Pick<BotGroup, 'id' | 'members'> = {
    id: 'grp-1',
    members: [{ botId: 'bot-codex', sessionId: 's-1' }]
  }

  it('blocks re-waking in-flight members under the same rootRequestId and allows after completion', () => {
    const activeRoot = makeMessage({
      turns: [
        {
          operationId: 'op-1',
          botId: 'bot-codex',
          botName: 'Codex',
          avatar: null,
          agent: 'codex',
          sessionId: 's-1'
        }
      ],
      externalAsks: [
        {
          requestId: 'req-1',
          externalAgentId: 'ext-grok',
          name: 'Grok',
          platform: 'grok',
          avatar: null,
          state: 'queued'
        }
      ]
    })
    const inFlight = findInFlightRootMembers(
      { roomMessages: () => [activeRoot] },
      room,
      undefined,
      'msg-root',
      10
    )
    expect(inFlight.has('bot-codex')).toBe(true)
    expect(inFlight.has('external:ext-grok')).toBe(true)

    const settledRoot = makeMessage({
      turns: [
        {
          ...activeRoot.turns[0],
          reply: 'Finished v1 image'
        }
      ],
      externalAsks: [
        {
          ...activeRoot.externalAsks![0],
          state: 'sent',
          reply: { kind: 'answer', text: 'Looks good', at: 1_700_000_010_000 }
        }
      ]
    })
    const afterSettle = findInFlightRootMembers(
      { roomMessages: () => [settledRoot] },
      room,
      undefined,
      'msg-root',
      10
    )
    expect(afterSettle.size).toBe(0)
  })

  it('marks pending mention stages stopped and clears pending target set', () => {
    let stored = makeMessage({
      mentionStages: {
        status: 'running',
        currentStageIndex: 0,
        stages: [
          {
            memberKeys: ['bot-codex'],
            memberNames: ['Codex'],
            status: 'active',
            dispatchedMessageId: 'msg-root'
          },
          {
            memberKeys: ['external:ext-grok'],
            memberNames: ['Grok'],
            status: 'pending'
          }
        ]
      }
    })
    expect([...findPendingMentionStageTargets(stored)]).toEqual(['external:ext-grok'])

    stopPendingMentionStages(
      {
        roomMessages: () => [stored],
        update: (next) => {
          stored = next
        }
      },
      'grp-1',
      undefined
    )
    expect(stored.mentionStages?.status).toBe('stopped')
    expect(stored.mentionStages?.stages[1].status).toBe('stopped')
    expect(findPendingMentionStageTargets(stored).size).toBe(0)
  })
})
