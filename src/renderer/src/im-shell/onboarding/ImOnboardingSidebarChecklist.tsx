import React from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { CoseatSocialConversation } from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { useImShellStore } from '../store/use-im-shell-store'
import { ImGettingStartedChecklist } from './ImGettingStartedChecklist'
import { useImOnboardingChecklist } from './use-im-onboarding-checklist'

export function ImOnboardingSidebarChecklist({
  groups,
  bots,
  externalAgents,
  cloudConversations,
  primaryRealGroup,
  signedIn,
  onCreateGroup,
  onSignIn
}: {
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  cloudConversations: readonly CoseatSocialConversation[]
  primaryRealGroup: BotGroup | null
  signedIn: boolean
  onCreateGroup: () => void
  onSignIn: () => void
}): React.JSX.Element | null {
  const openAssistantHub = useImShellStore((state) => state.openAssistantHub)
  const checklist = useImOnboardingChecklist({
    groups,
    bots,
    externalAgents,
    cloudConversations,
    primaryRealGroup
  })

  if (!checklist.shouldRenderChecklist) {
    return null
  }

  return (
    <ImGettingStartedChecklist
      progress={checklist.progress}
      collapsed={checklist.collapsed}
      signedIn={signedIn}
      onToggleCollapsed={checklist.onToggleCollapsed}
      onDismiss={checklist.onDismiss}
      onAddAssistant={() => openAssistantHub('local')}
      onCreateGroup={onCreateGroup}
      onSendMessage={checklist.onSendMessage}
      onSignIn={onSignIn}
    />
  )
}
