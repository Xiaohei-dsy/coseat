import { useCallback, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { CoseatSocialConversation } from '../../../../shared/external-agents/coseat-social-types'
import {
  externalDirectMember,
  type ExternalAgentRecord
} from '../../../../shared/external-agents/external-agent-types'
import { openOrCreateExternalDirectChat } from '../external-bots/use-external-bots'
import { useImShellStore } from '../store/use-im-shell-store'
import {
  computeOnboardingChecklistProgress,
  type ImOnboardingChecklistProgress
} from './im-onboarding-state'

function focusStageComposer(): void {
  window.requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(
      '[data-slot="im-conversation-stage"] [contenteditable="true"], [data-slot="im-conversation-stage"] textarea, [data-slot="cloud-conversation-stage"] textarea'
    )
    target?.focus()
  })
}

export function useImOnboardingChecklist(input: {
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  cloudConversations: readonly CoseatSocialConversation[]
  primaryRealGroup: BotGroup | null
}): {
  shouldRenderChecklist: boolean
  collapsed: boolean
  progress: ImOnboardingChecklistProgress
  onToggleCollapsed: () => void
  onDismiss: () => void
  onSendMessage: () => void
} {
  const { groups, bots, externalAgents, cloudConversations, primaryRealGroup } = input
  const navSection = useImShellStore((state) => state.navSection)
  const setNavSection = useImShellStore((state) => state.setNavSection)
  const setActiveConversation = useImShellStore((state) => state.setActiveConversation)
  const openAssistantHub = useImShellStore((state) => state.openAssistantHub)
  const onboarding = useImShellStore((state) => state.onboarding)
  const onboardingTourOpen = useImShellStore((state) => state.onboardingTourOpen)
  const setOnboardingChecklistCollapsed = useImShellStore(
    (state) => state.setOnboardingChecklistCollapsed
  )
  const dismissOnboardingChecklist = useImShellStore((state) => state.dismissOnboardingChecklist)
  const markFirstRealMessageSent = useImShellStore((state) => state.markFirstRealMessageSent)
  const markOnboardingChecklistCompletedSeen = useImShellStore(
    (state) => state.markOnboardingChecklistCompletedSeen
  )
  const suppressOnboardingForExistingUser = useImShellStore(
    (state) => state.suppressOnboardingForExistingUser
  )

  const realGroupCount = useMemo(
    () =>
      groups.filter((group) => !externalDirectMember(group)).length +
      cloudConversations.filter((conv) => conv.kind === 'collab_group').length,
    [cloudConversations, groups]
  )
  const hasGroupOrCloudActivity = useMemo(
    () =>
      groups.some((group) => Boolean(group.latest)) ||
      cloudConversations.some((conv) => Boolean(conv.latestPreview)),
    [cloudConversations, groups]
  )
  const progress = useMemo(
    () =>
      computeOnboardingChecklistProgress({
        assistantCount: bots.length + externalAgents.length,
        realGroupCount,
        hasGroupOrCloudActivity,
        firstRealMessageSent: onboarding.firstRealMessageSent
      }),
    [
      bots.length,
      externalAgents.length,
      hasGroupOrCloudActivity,
      onboarding.firstRealMessageSent,
      realGroupCount
    ]
  )

  useEffect(() => {
    if (
      onboarding.tourStatus === 'unseen' &&
      !onboardingTourOpen &&
      cloudConversations.length > 0
    ) {
      suppressOnboardingForExistingUser()
    }
  }, [
    cloudConversations.length,
    onboarding.tourStatus,
    onboardingTourOpen,
    suppressOnboardingForExistingUser
  ])

  useEffect(() => {
    if (hasGroupOrCloudActivity && !onboarding.firstRealMessageSent) {
      markFirstRealMessageSent()
    }
  }, [hasGroupOrCloudActivity, markFirstRealMessageSent, onboarding.firstRealMessageSent])

  useEffect(() => {
    if (
      !onboarding.checklistDismissed &&
      progress.allCompleted &&
      !onboarding.checklistCompletedSeen
    ) {
      markOnboardingChecklistCompletedSeen()
    }
  }, [
    markOnboardingChecklistCompletedSeen,
    onboarding.checklistCompletedSeen,
    onboarding.checklistDismissed,
    progress.allCompleted
  ])

  const onToggleCollapsed = useCallback(() => {
    setOnboardingChecklistCollapsed(!onboarding.checklistCollapsed)
  }, [onboarding.checklistCollapsed, setOnboardingChecklistCollapsed])

  const onSendMessage = useCallback(() => {
    if (primaryRealGroup) {
      setNavSection('chats')
      setActiveConversation({ kind: 'group', roomId: primaryRealGroup.id })
      focusStageComposer()
      return
    }
    const firstCloud = cloudConversations[0]
    if (firstCloud) {
      setNavSection('chats')
      setActiveConversation({ kind: 'cloud', conversationId: firstCloud.id })
      focusStageComposer()
      return
    }
    const firstBot = bots[0]
    if (firstBot) {
      setNavSection('chats')
      setActiveConversation({ kind: 'bot', botId: firstBot.id, hostId: firstBot.hostId })
      focusStageComposer()
      return
    }
    const firstExternal = externalAgents[0]
    if (firstExternal) {
      setNavSection('chats')
      void openOrCreateExternalDirectChat(firstExternal, groups)
        .then((room) => {
          setActiveConversation({ kind: 'group', roomId: room.id })
          focusStageComposer()
        })
        .catch((error) => toast.error(error instanceof Error ? error.message : String(error)))
      return
    }
    openAssistantHub('local')
  }, [
    bots,
    cloudConversations,
    externalAgents,
    groups,
    openAssistantHub,
    primaryRealGroup,
    setActiveConversation,
    setNavSection
  ])

  return {
    shouldRenderChecklist:
      !onboarding.checklistDismissed &&
      (onboarding.tourStatus !== 'unseen' || onboardingTourOpen) &&
      navSection === 'chats',
    collapsed: onboarding.checklistCollapsed,
    progress,
    onToggleCollapsed,
    onDismiss: dismissOnboardingChecklist,
    onSendMessage
  }
}
