import { describe, expect, it } from 'vitest'
import type { CoseatSocialConversation } from '../../shared/external-agents/coseat-social-types'
import { parseCollabDelegationDirectives } from './coseat-collab-delegation-parser'
import {
  buildCollabAssistantShortIds,
  resolveCollabRosterPromptInjection
} from './coseat-collab-roster'

describe('parseCollabDelegationDirectives', () => {
  it('extracts valid fenced JSON directives, strips blocks, deduplicates targets, and enforces fan-out cap', () => {
    const raw = [
      '我先分析架构，再交给两位助手配合。',
      '```coseat-delegate',
      JSON.stringify([
        { targetAssistantId: 'a_111111', task: '检查接口文档', mode: 'consult' },
        { targetAssistantId: 'a_111111', task: '重复目标应去重', mode: 'handoff' },
        { targetAssistantId: 'a_222222', task: '补充单测' },
        { targetAssistantId: 'a_333333', task: '超出扇出上限应截断' }
      ]),
      '```'
    ].join('\n')

    const parsed = parseCollabDelegationDirectives(raw, { canDelegate: true, maxFanOut: 2 })
    expect(parsed.cleanedContentMd).toBe('我先分析架构，再交给两位助手配合。')
    expect(parsed.delegations).toEqual([
      { targetAssistantId: 'a_111111', task: '检查接口文档', mode: 'consult' },
      { targetAssistantId: 'a_222222', task: '补充单测', mode: 'handoff' }
    ])
  })

  it('ignores plain @mentions and degrades safely on malformed JSON or canDelegate=false', () => {
    const mentionOnly = '你可以问 @AliceWorker 确认细节。'
    expect(parseCollabDelegationDirectives(mentionOnly, { canDelegate: true })).toEqual({
      cleanedContentMd: mentionOnly,
      delegations: []
    })

    const badJson = '正文\n```coseat-delegate\n{not-valid-json}\n```'
    expect(parseCollabDelegationDirectives(badJson, { canDelegate: true })).toEqual({
      cleanedContentMd: badJson,
      delegations: []
    })

    const blockedTurn =
      '最终汇总完成。\n```coseat-delegate\n{"targetAssistantId":"a_111111","task":"再分派"}\n```'
    expect(parseCollabDelegationDirectives(blockedTurn, { canDelegate: false })).toEqual({
      cleanedContentMd: '最终汇总完成。',
      delegations: []
    })
  })
})

describe('resolveCollabRosterPromptInjection', () => {
  function makeConversation(): CoseatSocialConversation {
    return {
      id: 'conv-1',
      kind: 'collab_group',
      name: 'Launch Squad',
      ownerUserId: 'u-bob',
      status: 'active',
      moderationReason: '',
      nextSeq: 2,
      lastReadSeq: 1,
      lastMessageAt: null,
      createdAt: '2026-12-06T00:00:00.000Z',
      updatedAt: '2026-12-06T00:00:00.000Z',
      peer: null,
      members: [
        {
          userId: 'u-bob',
          role: 'owner',
          lastReadSeq: 1,
          joinedAt: '2026-12-06T00:00:00.000Z',
          user: {
            id: 'u-bob',
            handle: 'bob',
            displayName: 'Bob',
            avatarUrl: null,
            statusText: '',
            online: true
          }
        },
        {
          userId: 'u-alice',
          role: 'member',
          lastReadSeq: 1,
          joinedAt: '2026-12-06T00:00:00.000Z',
          user: {
            id: 'u-alice',
            handle: 'alice',
            displayName: 'Alice',
            avatarUrl: null,
            statusText: '',
            online: true
          }
        }
      ],
      assistants: [
        {
          id: '111111aa-0000-4000-8000-000000000001',
          conversationId: 'conv-1',
          ownerUserId: 'u-bob',
          ownerDisplayName: 'Bob',
          sourceKind: 'local',
          localSourceId: 'b1',
          displayName: 'Claude Code',
          avatarUrl: null,
          agentType: 'claude',
          roleSummary: '架构师',
          accessLabel: 'allow_direct_ask',
          delegationPolicy: 'allow_with_guardrail',
          addedAt: '2026-12-06T00:00:00.000Z'
        },
        {
          id: '111111bb-0000-4000-8000-000000000002',
          conversationId: 'conv-1',
          ownerUserId: 'u-alice',
          ownerDisplayName: 'Alice',
          sourceKind: 'local',
          localSourceId: 'a1',
          displayName: 'Claude Code',
          avatarUrl: null,
          agentType: 'claude',
          roleSummary: '产品评审',
          accessLabel: 'confirm_each_ask',
          delegationPolicy: 'allow_with_guardrail',
          addedAt: '2026-12-06T00:00:00.000Z'
        }
      ]
    }
  }

  it('disambiguates colliding 6-char prefixes and skips or deltas unchanged sessions via digest', () => {
    const conv = makeConversation()
    const shortIds = buildCollabAssistantShortIds(conv.assistants)
    expect(shortIds.get(conv.assistants[0].id)).toBe('a_111111aa')
    expect(shortIds.get(conv.assistants[1].id)).toBe('a_111111bb')

    const first = resolveCollabRosterPromptInjection({
      conversation: conv,
      selfAssistant: conv.assistants[0],
      originUserId: 'u-bob',
      originUserName: 'Bob',
      delegationChain: [],
      hop: 0,
      canDelegate: true,
      previousRosterDigest: null,
      previousStatusJson: null
    })
    expect(first.hasDispatchablePeer).toBe(true)
    expect(first.text).toContain('a_111111bb | Claude Code | 归属:Alice')
    expect(first.text).toContain('可分派(需Alice审批,在线)')

    // Unchanged turn -> 0 tokens repeated
    const second = resolveCollabRosterPromptInjection({
      conversation: conv,
      selfAssistant: conv.assistants[0],
      originUserId: 'u-bob',
      originUserName: 'Bob',
      delegationChain: [],
      hop: 0,
      canDelegate: true,
      previousRosterDigest: first.rosterDigest,
      previousStatusJson: first.statusJson
    })
    expect(second.text).toBeNull()

    // Alice goes offline -> 1-line delta only
    conv.members[1].user!.online = false
    const third = resolveCollabRosterPromptInjection({
      conversation: conv,
      selfAssistant: conv.assistants[0],
      originUserId: 'u-bob',
      originUserName: 'Bob',
      delegationChain: [],
      hop: 0,
      canDelegate: true,
      previousRosterDigest: first.rosterDigest,
      previousStatusJson: first.statusJson
    })
    expect(third.text).toContain('[名册状态更新]')
    expect(third.text).toContain('a_111111bb')
    expect(third.hasDispatchablePeer).toBe(false)
  })
})
