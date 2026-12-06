import { useMemo, useState } from 'react'
import type { BotGroup } from '../../../shared/bots/bot-group'
import type { ImNewGroupInitialMembers } from './ImGroupEditorDialog'
import { getCachedCloudAccount, getCloudAccount } from './external-bots/coseat-cloud-account-client'
import { countEligibleLocalGroups, shouldGateGuestGroupCreation } from './guest-access-policy'

export type ImGroupEditorState =
  | { mode: 'create'; initialMembers?: ImNewGroupInitialMembers }
  | { mode: 'edit'; group: BotGroup }
  | null

export function useImGroupEditorGate({
  groups,
  upgradedLocalGroupIds,
  socialSignedIn,
  onSyncSocialAfterSignIn
}: {
  groups: readonly BotGroup[]
  upgradedLocalGroupIds?: ReadonlySet<string>
  socialSignedIn: boolean
  onSyncSocialAfterSignIn: () => Promise<unknown>
}) {
  const [groupEditor, setGroupEditor] = useState<ImGroupEditorState>(null)
  const [guestGroupGate, setGuestGroupGate] = useState<{
    open: boolean
    initialMembers?: ImNewGroupInitialMembers
  }>({ open: false })

  const eligibleLocalGroupCount = useMemo(
    () => countEligibleLocalGroups(groups, upgradedLocalGroupIds),
    [groups, upgradedLocalGroupIds]
  )

  const requestCreateGroup = (initialMembers?: ImNewGroupInitialMembers): void => {
    const checkAndOpen = (signedIn: boolean) => {
      if (shouldGateGuestGroupCreation({ signedIn, groups, upgradedLocalGroupIds })) {
        setGuestGroupGate({ open: true, initialMembers })
        return
      }
      setGroupEditor({ mode: 'create', initialMembers })
    }

    if (socialSignedIn) {
      checkAndOpen(true)
      return
    }
    const cached = getCachedCloudAccount()
    if (cached !== null) {
      checkAndOpen(Boolean(cached.signedIn && cached.user))
      return
    }
    void getCloudAccount(false)
      .then((account) => checkAndOpen(Boolean(account.signedIn && account.user)))
      .catch(() => checkAndOpen(false))
  }

  const closeGuestGroupGate = () => setGuestGroupGate({ open: false })

  const handleGuestGateSignedIn = () => {
    const pendingInitialMembers = guestGroupGate.initialMembers
    setGuestGroupGate({ open: false })
    void onSyncSocialAfterSignIn().catch(() => undefined)
    setGroupEditor({ mode: 'create', initialMembers: pendingInitialMembers })
  }

  return {
    groupEditor,
    setGroupEditor,
    guestGroupGateOpen: guestGroupGate.open,
    eligibleLocalGroupCount,
    requestCreateGroup,
    closeGuestGroupGate,
    handleGuestGateSignedIn
  }
}
