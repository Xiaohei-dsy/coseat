import type { BotGroup } from '../../../shared/bots/bot-group'
import { externalDirectMember } from '../../../shared/external-agents/external-agent-types'

export const GUEST_MAX_LOCAL_GROUPS = 3

export function countEligibleLocalGroups(
  groups: readonly BotGroup[],
  upgradedLocalGroupIds?: ReadonlySet<string>
): number {
  let count = 0
  for (const group of groups) {
    if (externalDirectMember(group) !== null) {
      continue
    }
    if (upgradedLocalGroupIds?.has(group.id)) {
      continue
    }
    count += 1
  }
  return count
}

export function shouldGateGuestGroupCreation(input: {
  signedIn: boolean
  groups: readonly BotGroup[]
  upgradedLocalGroupIds?: ReadonlySet<string>
}): boolean {
  if (input.signedIn) {
    return false
  }
  return (
    countEligibleLocalGroups(input.groups, input.upgradedLocalGroupIds) >= GUEST_MAX_LOCAL_GROUPS
  )
}
