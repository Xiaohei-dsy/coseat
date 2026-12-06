import { describe, expect, it } from 'vitest'
import type { BotGroup } from '../../../shared/bots/bot-group'
import {
  countEligibleLocalGroups,
  GUEST_MAX_LOCAL_GROUPS,
  shouldGateGuestGroupCreation
} from './guest-access-policy'

function makeGroup(overrides: Partial<BotGroup> & { id: string }): BotGroup {
  return {
    name: `Group ${overrides.id}`,
    hostId: 'local',
    folder: `/tmp/${overrides.id}`,
    folderWorkspaceId: `fw-${overrides.id}`,
    members: [{ botId: 'bot-1', sessionId: 'sess-1' }],
    replyMode: { kind: 'all' },
    revision: 1,
    createdAt: 1_700_000_000_000,
    ...overrides
  }
}

describe('guest-access-policy', () => {
  it('excludes external 1:1 direct rooms and upgraded cloud-bridged groups from the 3-group guest cap', () => {
    const directExternalRoom = makeGroup({
      id: 'direct-ext',
      name: 'Remote Codex',
      members: [],
      externalMembers: [
        {
          externalAgentId: 'ext-1',
          name: 'Remote Codex',
          platform: 'codex',
          avatar: null,
          joinedAfter: 0
        }
      ]
    })
    const upgradedLocalGroup = makeGroup({ id: 'upgraded-1' })
    const upgradedIds = new Set(['upgraded-1'])
    const twoSoloGroups = [makeGroup({ id: 'g-1' }), makeGroup({ id: 'g-2' })]

    const mixedBelowCap = [...twoSoloGroups, directExternalRoom, upgradedLocalGroup]
    expect(countEligibleLocalGroups(mixedBelowCap, upgradedIds)).toBe(2)
    expect(
      shouldGateGuestGroupCreation({
        signedIn: false,
        groups: mixedBelowCap,
        upgradedLocalGroupIds: upgradedIds
      })
    ).toBe(false)

    const atCap = [...mixedBelowCap, makeGroup({ id: 'g-3' })]
    expect(countEligibleLocalGroups(atCap, upgradedIds)).toBe(GUEST_MAX_LOCAL_GROUPS)
    expect(
      shouldGateGuestGroupCreation({
        signedIn: false,
        groups: atCap,
        upgradedLocalGroupIds: upgradedIds
      })
    ).toBe(true)
    expect(
      shouldGateGuestGroupCreation({
        signedIn: true,
        groups: atCap,
        upgradedLocalGroupIds: upgradedIds
      })
    ).toBe(false)
  })
})
