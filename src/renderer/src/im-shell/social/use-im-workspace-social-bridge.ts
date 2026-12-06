import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { CoseatSocialConversation } from '../../../../shared/external-agents/coseat-social-types'
import type { DemoConversationSpec } from '../demo/demo-conversations-types'
import { signInCloudAccount } from '../external-bots/coseat-cloud-account-client'
import type { ImSidebarSocialProps } from '../ImConversationSidebar'
import { pickUnreadCloudTopicId, pickUnreadLocalThreadId } from '../im-sidebar-conversations'
import { useImShellStore, type ImConversationRef } from '../store/use-im-shell-store'
import type { ReportAbuseTarget } from './ReportAbuseDialog'
import { useCoseatSocial } from './use-coseat-social'

export function resolveWorkspaceConversation(input: {
  activeConversation: ImConversationRef | null
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  visibleDemos: readonly DemoConversationSpec[]
  cloudConversations: readonly CoseatSocialConversation[]
  upgradeLinks: readonly { localGroupId: string; cloudConversationId: string }[]
}): {
  group: BotGroup | null
  bot: Bot | null
  demo: DemoConversationSpec | null
  cloud: CoseatSocialConversation | null
} {
  const { activeConversation, groups, bots, visibleDemos, cloudConversations, upgradeLinks } = input
  if (activeConversation?.kind === 'cloud') {
    const matched =
      cloudConversations.find((c) => c.id === activeConversation.conversationId) ?? null
    if (matched) {
      return { group: null, bot: null, demo: null, cloud: matched }
    }
  }
  if (activeConversation?.kind === 'group') {
    const link = upgradeLinks.find((entry) => entry.localGroupId === activeConversation.roomId)
    if (link) {
      const upgraded = cloudConversations.find((c) => c.id === link.cloudConversationId) ?? null
      if (upgraded) {
        return { group: null, bot: null, demo: null, cloud: upgraded }
      }
    }
    const matched = groups.find((group) => group.id === activeConversation.roomId) ?? null
    if (matched) {
      return { group: matched, bot: null, demo: null, cloud: null }
    }
  }
  if (activeConversation?.kind === 'bot') {
    const matched =
      bots.find(
        (bot) => bot.id === activeConversation.botId && bot.hostId === activeConversation.hostId
      ) ?? null
    if (matched) {
      return { group: null, bot: matched, demo: null, cloud: null }
    }
  }
  if (activeConversation?.kind === 'demo') {
    const matched = visibleDemos.find((demo) => demo.id === activeConversation.demoId) ?? null
    if (matched) {
      return { group: null, bot: null, demo: matched, cloud: null }
    }
  }
  if (cloudConversations.length > 0) {
    return { group: null, bot: null, demo: null, cloud: cloudConversations[0] }
  }
  if (groups.length > 0) {
    return { group: groups[0], bot: null, demo: null, cloud: null }
  }
  if (bots.length > 0) {
    return { group: null, bot: bots[0], demo: null, cloud: null }
  }
  if (visibleDemos.length > 0) {
    return { group: null, bot: null, demo: visibleDemos[0], cloud: null }
  }
  return { group: null, bot: null, demo: null, cloud: null }
}

export function useImWorkspaceSocialBridge(
  refreshTrigger: number,
  setActiveConversation: (ref: ImConversationRef) => void
) {
  const social = useCoseatSocial(refreshTrigger)
  const [addFriendModal, setAddFriendModal] = useState<{
    open: boolean
    tab: 'search' | 'requests' | 'blocked'
  }>({ open: false, tab: 'search' })
  const [cloudGroupModal, setCloudGroupModal] = useState<{
    open: boolean
    upgradeFrom: BotGroup | null
    initialFriendIds: string[]
  }>({ open: false, upgradeFrom: null, initialFriendIds: [] })
  const [reportTarget, setReportTarget] = useState<ReportAbuseTarget | null>(null)

  const upgradedLocalGroupIds = useMemo(
    () => new Set(social.snapshot.upgradeLinks.map((link) => link.localGroupId)),
    [social.snapshot.upgradeLinks]
  )
  const pendingFriendRequestCount = useMemo(
    () =>
      social.snapshot.friendRequests.filter(
        (r) => r.status === 'pending' && r.recipientId === social.snapshot.me?.id
      ).length,
    [social.snapshot.friendRequests, social.snapshot.me?.id]
  )

  const handleSignInCloud = () => {
    void signInCloudAccount()
      .then((account) => {
        if (account.signedIn) {
          return social.syncAll()
        }
        return undefined
      })
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : String(error))
      })
  }

  const handleOpenFriendDm = (friendUserId: string) => {
    const existingDm = social.snapshot.conversations.find(
      (c) => c.kind === 'dm' && c.peer?.id === friendUserId
    )
    if (existingDm) {
      setActiveConversation({ kind: 'cloud', conversationId: existingDm.id })
      return
    }
    void social.syncAll().then(() => {
      const refreshed = social.snapshot.conversations.find(
        (c) => c.kind === 'dm' && c.peer?.id === friendUserId
      )
      if (refreshed) {
        setActiveConversation({ kind: 'cloud', conversationId: refreshed.id })
      }
    })
  }

  const openCloudGroupOrSignIn = (
    upgradeFrom: BotGroup | null,
    initialFriendIds: string[] = []
  ) => {
    if (!social.snapshot.signedIn) {
      setAddFriendModal({ open: true, tab: 'search' })
      return
    }
    setCloudGroupModal({ open: true, upgradeFrom, initialFriendIds })
  }

  const sidebarSocialProps: ImSidebarSocialProps = {
    cloudConversations: social.snapshot.conversations,
    upgradedLocalGroupIds,
    friends: social.snapshot.friends,
    pendingFriendRequestCount,
    onNewCloudGroup: () => openCloudGroupOrSignIn(null),
    onOpenAddFriend: () => setAddFriendModal({ open: true, tab: 'search' }),
    onOpenFriendRequests: () => setAddFriendModal({ open: true, tab: 'requests' }),
    onOpenFriendDm: handleOpenFriendDm
  }

  const selectConversationWithTopicRouting = (
    next: ImConversationRef,
    groups: readonly BotGroup[],
    current: ImConversationRef | null
  ) => {
    if (
      next.kind === 'cloud' &&
      !(current?.kind === 'cloud' && current.conversationId === next.conversationId)
    ) {
      const conv = social.snapshot.conversations.find((c) => c.id === next.conversationId)
      if (conv) {
        const target = pickUnreadCloudTopicId(conv, social.activeTopicByConvId[conv.id] ?? null)
        if (target !== undefined) {
          social.setActiveTopic(conv.id, target)
        }
      }
    } else if (
      next.kind === 'group' &&
      !(current?.kind === 'group' && current.roomId === next.roomId)
    ) {
      const group = groups.find((g) => g.id === next.roomId)
      if (group) {
        const shellState = useImShellStore.getState()
        const target = pickUnreadLocalThreadId(
          group,
          shellState.activeGroupThreadById[group.id] ?? null
        )
        if (target !== undefined) {
          shellState.setActiveGroupThread(group.id, target)
        }
      }
    }
    setActiveConversation(next)
  }

  return {
    social,
    addFriendModal,
    setAddFriendModal,
    cloudGroupModal,
    setCloudGroupModal,
    reportTarget,
    setReportTarget,
    sidebarSocialProps,
    handleSignInCloud,
    handleOpenFriendDm,
    openCloudGroupOrSignIn,
    selectConversationWithTopicRouting
  }
}
