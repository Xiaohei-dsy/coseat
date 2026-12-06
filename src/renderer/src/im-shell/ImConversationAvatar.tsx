import React from 'react'
import { Users } from 'lucide-react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import type { Bot } from '../../../shared/bot-types'
import { demoMembersToGroupExternalMembers } from './demo/demo-conversations-types'
import { ExternalAgentAvatar } from './external-bots/ExternalAgentAvatar'
import type { ImSidebarConversationItem } from './ImConversationRow'
import { ImUserAvatar } from './ImUserAvatar'
import { ImGroupAvatar } from './messages/ImGroupAvatar'

const EMPTY_BOTS: readonly Bot[] = []

export function ImConversationAvatar({
  item,
  title
}: {
  item: ImSidebarConversationItem
  title: string
}): React.JSX.Element {
  if (item.kind === 'demo') {
    return (
      <ImGroupAvatar
        groupId={`demo:${item.demo.id}`}
        localMembers={EMPTY_BOTS}
        externalMembers={demoMembersToGroupExternalMembers(item.demo.members)}
        className="size-10"
        slot={40}
      />
    )
  }
  if (item.kind === 'cloud') {
    if (item.conversation.kind === 'dm') {
      return (
        <ImUserAvatar
          displayName={title}
          avatarUrl={item.conversation.peer?.avatarUrl ?? null}
          size="md"
        />
      )
    }
    return (
      <div className="flex size-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
        <Users className="size-5" />
      </div>
    )
  }
  if (item.kind === 'group') {
    if (item.directExternal) {
      return (
        <ExternalAgentAvatar
          platform={item.directExternal.platform}
          avatar={item.directExternal.avatar}
          iconSize={20}
          className="size-10"
        />
      )
    }
    return (
      <ImGroupAvatar
        groupId={item.group.id}
        localMembers={item.members}
        externalMembers={item.group.externalMembers}
        className="size-10"
        slot={40}
      />
    )
  }
  if (item.kind === 'bot') {
    return (
      <BotAvatar
        bot={item.bot}
        className="size-10 rounded-full border border-border/80 bg-background text-sm shadow-xs"
      />
    )
  }
  return (
    <ExternalAgentAvatar
      platform={item.agent.platform}
      avatar={item.agent.avatar}
      iconSize={20}
      className="size-10"
    />
  )
}
