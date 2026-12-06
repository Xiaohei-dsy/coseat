import { botAgentLabel } from '@/components/bots/bot-presentation'
import type { Translate } from '@/i18n/use-translate'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { botGroupMemberBots, botGroupRowLine } from '../../../shared/bots/bot-sidebar-entries'
import { formatExternalPlatformName } from '../../../shared/external-agents/external-agent-presets'
import {
  externalDirectMember,
  type ExternalAgentRecord
} from '../../../shared/external-agents/external-agent-types'
import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import type { CoseatSocialConversation } from '../../../shared/external-agents/coseat-social-types'
import { conversationPinKey, type ImSidebarConversationItem } from './ImConversationRow'
import type { DemoConversationSpec } from './demo/demo-conversations-types'
import { externalStatusLabel } from './external-bots/ExternalDirectChatParts'
import { resolveExternalPresence } from './external-bots/external-agent-presence'
import type { ImChatFilter, ImChatGroup, ImConversationRef } from './store/use-im-shell-store'

export function isSidebarItemActive(
  item: ImSidebarConversationItem,
  activeConversation: ImConversationRef | null
): boolean {
  if (!activeConversation) {
    return false
  }
  if (item.kind === 'demo') {
    return activeConversation.kind === 'demo' && activeConversation.demoId === item.demo.id
  }
  if (item.kind === 'cloud') {
    return (
      activeConversation.kind === 'cloud' &&
      activeConversation.conversationId === item.conversation.id
    )
  }
  if (item.kind === 'group') {
    return activeConversation.kind === 'group' && activeConversation.roomId === item.group.id
  }
  if (item.kind === 'bot') {
    return (
      activeConversation.kind === 'bot' &&
      activeConversation.botId === item.bot.id &&
      activeConversation.hostId === item.bot.hostId
    )
  }
  return false
}

function workspaceActivityTimestamp(
  home: FolderWorkspace | undefined,
  fallback: number | string | undefined
): number {
  const value = home?.lastActivityAt ?? fallback
  const parsed =
    typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : 0
  return Number.isFinite(parsed) ? parsed : 0
}

export function stripMarkdownPreview(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?|```/g, ' '))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/(^|\s)>\s+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function isMultiMemberGroupItem(item: ImSidebarConversationItem): boolean {
  return (
    item.kind === 'demo' ||
    (item.kind === 'group' && !item.directExternal) ||
    (item.kind === 'cloud' && item.conversation.kind === 'collab_group')
  )
}

export function buildSidebarConversationItems({
  groups,
  bots,
  externalAgents,
  externalById,
  homesById,
  demoConversations = [],
  cloudConversations = [],
  upgradedLocalGroupIds,
  chatFilter,
  chatGroups,
  pinnedSet,
  t
}: {
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  externalById: ReadonlyMap<string, ExternalAgentRecord>
  homesById: ReadonlyMap<string, FolderWorkspace>
  demoConversations?: readonly DemoConversationSpec[]
  cloudConversations?: readonly CoseatSocialConversation[]
  upgradedLocalGroupIds?: ReadonlySet<string>
  chatFilter: ImChatFilter
  chatGroups: readonly ImChatGroup[]
  pinnedSet: ReadonlySet<string>
  t: Translate
}): ImSidebarConversationItem[] {
  const youLabel = t('bots.groups.you', 'You')
  const pausedLabel = t('imShell.status.paused', 'Paused')
  const directExternalIdsWithChat = new Set<string>()

  const visibleGroups = upgradedLocalGroupIds?.size
    ? groups.filter((group) => !upgradedLocalGroupIds.has(group.id))
    : groups

  const groupItems: ImSidebarConversationItem[] = visibleGroups.map((group) => {
    const members = botGroupMemberBots(group, bots)
    const directMember = externalDirectMember(group)
    const directLive = directMember ? externalById.get(directMember.externalAgentId) : undefined
    if (directMember) {
      directExternalIdsWithChat.add(directMember.externalAgentId)
    }
    const totalMembers = members.length + (group.externalMembers?.length ?? 0)
    const home = homesById.get(group.folderWorkspaceId)
    const rowLine = botGroupRowLine(group, members, youLabel)
    const cleanedRowText = rowLine.text ? stripMarkdownPreview(rowLine.text) : ''
    const preview =
      cleanedRowText ||
      (directMember
        ? `${formatExternalPlatformName(directLive?.platform ?? directMember.platform)} · ${externalStatusLabel(t, directLive, directMember.checkinEveryMinutes)}`
        : t('imShell.sidebar.memberCount', '{{count}} members', { count: totalMembers }))
    const latestThreadTag =
      !directMember && group.latestThreadId
        ? group.threads?.find((thread) => thread.id === group.latestThreadId)?.title?.trim() ||
          t('imShell.groupThreads.newThreadFallback', 'New thread')
        : undefined
    return {
      kind: 'group',
      key: `group:${group.id}`,
      group,
      members,
      ...(directMember
        ? {
            directExternal: {
              agentId: directMember.externalAgentId,
              name: directLive?.name ?? directMember.name,
              platform: directLive?.platform ?? directMember.platform,
              avatar: directLive?.avatar ?? directMember.avatar,
              tone: resolveExternalPresence(directLive, directMember.checkinEveryMinutes).tone
            }
          }
        : {}),
      preview,
      ...(latestThreadTag ? { previewTopicTag: latestThreadTag } : {}),
      unreadCount: Math.max(group.unreadCount ?? 0, home?.isUnread ? 1 : 0),
      activityAt: workspaceActivityTimestamp(home, group.latest?.at ?? group.createdAt)
    }
  })

  const botItems: ImSidebarConversationItem[] = bots.map((bot) => {
    const home = homesById.get(bot.folderWorkspaceId)
    return {
      kind: 'bot',
      key: `bot:${bot.hostId}:${bot.id}`,
      bot,
      preview: bot.paused ? pausedLabel : botAgentLabel(bot.agent),
      unreadCount: home?.isUnread ? 1 : 0,
      activityAt: workspaceActivityTimestamp(home, bot.updatedAt)
    }
  })

  const externalChatItems: ImSidebarConversationItem[] = externalAgents
    .filter((agent) => !directExternalIdsWithChat.has(agent.id))
    .map((agent) => ({
      kind: 'external',
      key: `external:${agent.id}`,
      agent,
      preview: `${formatExternalPlatformName(agent.platform)} · ${externalStatusLabel(t, agent)}`,
      unreadCount: 0,
      activityAt: agent.lastSeenAt ?? agent.createdAt
    }))

  const demoItems: ImSidebarConversationItem[] = demoConversations.map((demo) => ({
    kind: 'demo',
    key: `demo:${demo.id}`,
    demo,
    preview: demo.preview,
    unreadCount: 0,
    activityAt: 0
  }))

  const cloudItems: ImSidebarConversationItem[] = cloudConversations.map((conv) => {
    const latest = conv.latestPreview
    const latestText = latest?.text?.trim() ?? ''
    const formattedLatest = latestText
      ? `${latest?.senderName ? `${latest.senderName}: ` : ''}${latestText}`
      : ''
    const fallbackPreview =
      conv.kind === 'dm'
        ? conv.peer?.statusText ||
          (conv.peer?.online
            ? t('imShell.social.online', 'Online')
            : t('imShell.social.offline', 'Offline'))
        : t('imShell.social.collabSummary', '{{members}} people · {{assistants}} assistants', {
            members: conv.members.length,
            assistants: conv.assistants.length
          })
    const previewTopicTag =
      conv.kind === 'collab_group' && latest?.topicId
        ? latest.topicTitle?.trim() || t('imShell.groupThreads.newThreadFallback', 'New thread')
        : undefined
    return {
      kind: 'cloud',
      key: `cloud:${conv.id}`,
      conversation: conv,
      preview: formattedLatest || fallbackPreview,
      ...(previewTopicTag ? { previewTopicTag } : {}),
      unreadCount: conv.totalUnreadCount ?? Math.max(0, conv.nextSeq - conv.lastReadSeq),
      activityAt: Date.parse(conv.lastMessageAt ?? conv.updatedAt) || 0
    }
  })

  const realItems: ImSidebarConversationItem[] = [
    ...cloudItems,
    ...groupItems,
    ...botItems,
    ...externalChatItems
  ]

  const filteredReal = (() => {
    if (chatFilter === 'all') {
      return realItems
    }
    if (chatFilter === 'groups') {
      return realItems.filter((item) => isMultiMemberGroupItem(item))
    }
    if (chatFilter === 'direct') {
      return realItems.filter((item) => !isMultiMemberGroupItem(item))
    }
    const customGroup = chatGroups.find((group) => group.id === chatFilter)
    if (!customGroup) {
      return realItems
    }
    const memberKeys = new Set(customGroup.conversationKeys)
    return realItems.filter((item) => memberKeys.has(conversationPinKey(item)))
  })()

  const sortedReal = filteredReal.sort((a, b) => {
    const aPinned = pinnedSet.has(conversationPinKey(a)) ? 1 : 0
    const bPinned = pinnedSet.has(conversationPinKey(b)) ? 1 : 0
    if (aPinned !== bPinned) {
      return bPinned - aPinned
    }
    return b.activityAt - a.activityAt
  })

  if (chatFilter === 'all' || chatFilter === 'groups') {
    return [...sortedReal, ...demoItems]
  }
  return sortedReal
}

export function pickUnreadCloudTopicId(
  conv: CoseatSocialConversation,
  currentTopicId: string | null
): string | null | undefined {
  if (conv.kind !== 'collab_group') {
    return undefined
  }
  const unread = conv.unreadByTopic ?? {}
  if ((unread[currentTopicId ?? 'main'] ?? 0) > 0) {
    return undefined
  }
  const latestTopicId = conv.latestPreview?.topicId ?? null
  if ((unread[latestTopicId ?? 'main'] ?? 0) > 0) {
    return latestTopicId
  }
  const hit = [...(conv.topics ?? [])]
    .sort(
      (a, b) =>
        (Date.parse(b.lastMessageAt ?? b.createdAt) || 0) -
        (Date.parse(a.lastMessageAt ?? a.createdAt) || 0)
    )
    .find((topic) => (unread[topic.id] ?? 0) > 0)
  if (hit) {
    return hit.id
  }
  return (unread.main ?? 0) > 0 ? null : undefined
}

export function pickUnreadLocalThreadId(
  group: BotGroup,
  currentThreadId: string | null
): string | null | undefined {
  const unread = group.unreadByThread ?? {}
  if ((unread[currentThreadId ?? ''] ?? 0) > 0) {
    return undefined
  }
  if (group.latestThreadId && (unread[group.latestThreadId] ?? 0) > 0) {
    return group.latestThreadId
  }
  const hit = [...(group.threads ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .find((thread) => (unread[thread.id] ?? 0) > 0)
  if (hit) {
    return hit.id
  }
  return (unread[''] ?? 0) > 0 ? null : undefined
}
