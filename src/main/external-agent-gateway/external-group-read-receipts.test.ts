import { describe, expect, it } from 'vitest'
import type { BotGroupMessage } from '../../shared/bots/bot-group'
import { buildExternalRecentContext } from './external-group-read-receipts'

function makeMessage(overrides: Partial<BotGroupMessage> = {}): BotGroupMessage {
  return {
    id: 'msg-1',
    groupId: 'group-1',
    sequence: 1,
    author: { kind: 'owner' },
    text: 'Hello group',
    createdAt: 1_000,
    turns: [],
    ...overrides
  }
}

describe('buildExternalRecentContext', () => {
  it('flattens owner posts together with local, remote, and external replies in chronological order and masks local paths', () => {
    const history: BotGroupMessage[] = [
      makeMessage({
        id: 'msg-1',
        sequence: 1,
        text: 'Check /Users/alice/secret/app.ts for the DB choice',
        createdAt: 1_000,
        turns: [
          {
            operationId: 'op-local-1',
            botId: 'bot-arch',
            botName: 'Architect',
            avatar: null,
            agent: 'claude',
            sessionId: 'bot-group-member-1'
          },
          {
            operationId: 'op-local-2',
            botId: 'bot-fallback',
            botName: 'FallbackBot',
            avatar: null,
            agent: 'codex',
            sessionId: 'bot-group-member-2',
            reply: 'Stored reply from /Users/alice/repo/schema.sql'
          }
        ],
        remoteAsks: [
          {
            environmentId: 'env-1',
            botId: 'remote-1',
            chatSessionId: 'chat-1',
            computer: 'MacMini',
            joinedAfter: 0,
            name: 'RemoteOps',
            avatar: null,
            agent: 'claude',
            requestId: 'rem-1',
            state: 'sent',
            reply: { kind: 'answer', text: 'Remote agrees with SQLite.' }
          }
        ],
        externalAsks: [
          {
            requestId: 'ext-1',
            externalAgentId: 'agent-fe',
            name: 'FrontendBot',
            platform: 'codex',
            avatar: null,
            state: 'sent',
            reply: { kind: 'answer', text: 'Frontend ready.', at: 1_500 }
          }
        ]
      })
    ]
    const completed = new Map<string, string>([
      ['op-local-1', 'Use SQLite at /Users/alice/project/data.db']
    ])

    const entries = buildExternalRecentContext(history, completed)
    expect(entries).toHaveLength(5)

    expect(entries[0]).toMatchObject({
      id: 'msg-1',
      sequence: 1,
      author: { name: 'Owner', human: true, isOwner: true }
    })
    expect(entries[0].text).not.toContain('/Users/alice/')

    expect(entries[1]).toMatchObject({
      id: 'op-local-1',
      sequence: 1,
      author: { name: 'Architect', human: false, isOwner: false }
    })
    expect(entries[1].text).toContain('Use SQLite')
    expect(entries[1].text).not.toContain('/Users/alice/')

    expect(entries[2]).toMatchObject({
      id: 'op-local-2',
      author: { name: 'FallbackBot', human: false, isOwner: false }
    })
    expect(entries[2].text).not.toContain('/Users/alice/')

    expect(entries[3]).toEqual({
      id: 'rem-1',
      sequence: 1,
      author: { name: 'RemoteOps', human: false, isOwner: false },
      text: 'Remote agrees with SQLite.',
      createdAt: 1_000
    })
    expect(entries[4]).toEqual({
      id: 'ext-1',
      sequence: 1,
      author: { name: 'FrontendBot', human: false, isOwner: false },
      text: 'Frontend ready.',
      createdAt: 1_500
    })
  })

  it('truncates oversized entries and drops oldest entries first when exceeding budget', () => {
    const history: BotGroupMessage[] = Array.from({ length: 12 }, (_, index) =>
      makeMessage({
        id: `msg-${index + 1}`,
        sequence: index + 1,
        text: `Message ${index + 1}: ${'x'.repeat(500)}`,
        createdAt: 1_000 + index
      })
    )

    const entries = buildExternalRecentContext(history, undefined, {
      maxItems: 10,
      maxEntryChars: 120,
      maxTotalChars: 500
    })

    expect(entries.length).toBeGreaterThan(0)
    expect(entries.length).toBeLessThan(10)
    expect(entries.at(-1)?.id).toBe('msg-12')
    for (const item of entries) {
      expect(item.text.length).toBeLessThanOrEqual(120)
    }
  })
})
