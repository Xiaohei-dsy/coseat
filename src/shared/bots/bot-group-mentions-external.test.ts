import { describe, expect, it } from 'vitest'
import {
  BOT_GROUP_MAX_HANDOFF_DEPTH,
  externalMemberKey
} from '../external-agents/external-agent-types'
import { botGroupAudience, botGroupReplyMentions } from './bot-group-mentions'
import {
  isHandoffDepthExceeded,
  nextHandoffDepth
} from '../../main/external-agent-gateway/external-mention-handoff'

describe('external assistant group mention routing and handoff depth guard', () => {
  const localBots = [{ id: 'bot-claude', name: 'Claude Code' }]
  const hybridGroup = {
    members: [{ botId: 'bot-claude', sessionId: 'bot-group-member-1' }],
    externalMembers: [
      { externalAgentId: 'muse-1', name: 'Research Muse' },
      { externalAgentId: 'grok-1', name: 'Grok Bot' }
    ],
    replyMode: { kind: 'mentions' as const }
  }

  it('routes human @mentions and @everyone across local and external members, including external-only groups', () => {
    expect(botGroupAudience('@Research Muse check portfolio', hybridGroup, localBots)).toEqual([
      externalMemberKey('muse-1')
    ])

    expect(botGroupAudience('@everyone sync up', hybridGroup, localBots)).toEqual([
      'bot-claude',
      externalMemberKey('muse-1'),
      externalMemberKey('grok-1')
    ])

    const externalOnlyGroup = {
      members: [],
      externalMembers: hybridGroup.externalMembers,
      replyMode: { kind: 'mentions' as const }
    }
    expect(botGroupAudience('@Grok Bot summarize', externalOnlyGroup, [])).toEqual([
      externalMemberKey('grok-1')
    ])
  })

  it('allows bidirectional reply mentions (local -> external and external -> local/external) without self-mention', () => {
    const localToExternal = botGroupReplyMentions(
      'Done refactoring. @Research Muse please verify and @Grok Bot check news.',
      hybridGroup,
      localBots,
      'bot-claude'
    )
    expect(localToExternal.map((entry) => entry.id)).toEqual([
      externalMemberKey('muse-1'),
      externalMemberKey('grok-1')
    ])

    const externalToLocalAndPeer = botGroupReplyMentions(
      '@Research Muse self-ref ignored; @Claude Code please patch and @Grok Bot review.',
      hybridGroup,
      localBots,
      externalMemberKey('muse-1')
    )
    expect(externalToLocalAndPeer.map((entry) => entry.id)).toEqual([
      'bot-claude',
      externalMemberKey('grok-1')
    ])
  })

  it('enforces the numeric handoff depth cap to prevent cross-agent mention loops', () => {
    expect(BOT_GROUP_MAX_HANDOFF_DEPTH).toBe(6)
    expect(nextHandoffDepth(undefined)).toBe(1)
    expect(nextHandoffDepth(5)).toBe(6)
    expect(isHandoffDepthExceeded(5)).toBe(false)
    expect(isHandoffDepthExceeded(6)).toBe(true)
  })
})
