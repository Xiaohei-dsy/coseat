import { describe, expect, it } from 'vitest'
import { translate } from '@/i18n/i18n'
import type { Bot } from '../../../shared/bot-types'
import { getDemoConversations } from './demo/demo-conversations-data'
import {
  buildSidebarConversationItems,
  pickUnreadCloudTopicId,
  pickUnreadLocalThreadId,
  stripMarkdownPreview
} from './im-sidebar-conversations'

function makeBot(id: string, updatedAt: number): Bot {
  return {
    id,
    name: `Bot ${id}`,
    hostId: 'local',
    folder: `bot-${id}`,
    folderWorkspaceId: `ws:${id}`,
    agent: 'claude',
    avatar: null,
    paused: false,
    notifications: { needsPermission: false, taskComplete: false, couldNotFinish: false },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: null,
    createdAt: updatedAt,
    updatedAt
  }
}

describe('stripMarkdownPreview', () => {
  it('strips bold, italic, code, headings, quotes, and links into clean plain text', () => {
    expect(stripMarkdownPreview('噜噜: 大家好，我是 **噜噜**，团队的 __Leader__。')).toBe(
      '噜噜: 大家好，我是 噜噜，团队的 Leader。'
    )
    expect(
      stripMarkdownPreview('## 进展\n> 已更新 `README.md` 和 [设计稿](https://example.com)')
    ).toBe('进展 已更新 README.md 和 设计稿')
    expect(stripMarkdownPreview('![preview](img.png) ~~旧方案~~ *新方案*')).toBe(
      'preview 旧方案 新方案'
    )
  })
})

describe('buildSidebarConversationItems demo placement and filtering', () => {
  const demos = getDemoConversations('zh-CN')
  const baseArgs = {
    groups: [],
    bots: [makeBot('alpha', 1_700_000_000_000)],
    externalAgents: [],
    externalById: new Map(),
    homesById: new Map(),
    demoConversations: demos,
    chatGroups: [{ id: 'chat:work', name: 'Work', conversationKeys: ['bot:local:alpha'] }],
    pinnedSet: new Set<string>(),
    t: translate
  }

  it('places visible demos after real conversations under all and groups filters only', () => {
    const allItems = buildSidebarConversationItems({ ...baseArgs, chatFilter: 'all' })
    expect(allItems.map((item) => item.key)).toEqual([
      'bot:local:alpha',
      'demo:ecommerce-team',
      'demo:stock-research',
      'demo:engineering-squad'
    ])
    expect(allItems.slice(1).every((item) => item.unreadCount === 0)).toBe(true)

    const groupItems = buildSidebarConversationItems({ ...baseArgs, chatFilter: 'groups' })
    expect(groupItems.map((item) => item.key)).toEqual([
      'demo:ecommerce-team',
      'demo:stock-research',
      'demo:engineering-squad'
    ])

    const directItems = buildSidebarConversationItems({ ...baseArgs, chatFilter: 'direct' })
    expect(directItems.map((item) => item.key)).toEqual(['bot:local:alpha'])

    const customItems = buildSidebarConversationItems({ ...baseArgs, chatFilter: 'chat:work' })
    expect(customItems.map((item) => item.key)).toEqual(['bot:local:alpha'])
  })

  it('shows [topic] preview tags, uses totalUnreadCount, and routes to the newest unread topic', () => {
    const cloudConv = {
      id: 'cloud-1',
      kind: 'collab_group' as const,
      name: 'Collab Team',
      ownerUserId: 'u-1',
      status: 'active' as const,
      moderationReason: '',
      nextSeq: 12,
      lastReadSeq: 10,
      lastMessageAt: '2026-12-06T02:00:00.000Z',
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-06T02:00:00.000Z',
      peer: null,
      members: [],
      assistants: [],
      topics: [
        {
          id: 'topic-a',
          conversationId: 'cloud-1',
          title: '架构讨论',
          createdByUserId: 'u-1',
          lastMessageAt: '2026-12-06T02:00:00.000Z',
          messageCount: 2,
          createdAt: '2026-12-06T01:00:00.000Z',
          updatedAt: '2026-12-06T02:00:00.000Z'
        }
      ],
      unreadByTopic: { 'topic-a': 2 },
      totalUnreadCount: 2,
      latestPreview: {
        topicId: 'topic-a',
        topicTitle: '架构讨论',
        senderName: 'alice',
        text: '接口已更新',
        seq: 12,
        createdAt: '2026-12-06T02:00:00.000Z'
      }
    }
    const items = buildSidebarConversationItems({
      ...baseArgs,
      cloudConversations: [cloudConv],
      chatFilter: 'all'
    })
    const cloudItem = items.find((i) => i.key === 'cloud:cloud-1')
    expect(cloudItem?.kind).toBe('cloud')
    if (cloudItem?.kind === 'cloud') {
      expect(cloudItem.previewTopicTag).toBe('架构讨论')
      expect(cloudItem.preview).toBe('alice: 接口已更新')
      expect(cloudItem.unreadCount).toBe(2)
    }

    expect(pickUnreadCloudTopicId(cloudConv, null)).toBe('topic-a')
    expect(pickUnreadCloudTopicId(cloudConv, 'topic-a')).toBeUndefined()

    const localGroup = {
      id: 'g-1',
      name: 'Local Team',
      hostId: 'local' as const,
      revision: 1,
      folder: 'g1',
      folderWorkspaceId: 'ws:g1',
      createdAt: 1_700_000_000_000,
      members: [],
      replyMode: { kind: 'mentions' as const },
      threads: [{ id: 't-1', createdAt: 1_700_000_100_000, members: [], title: 'Bug排查' }],
      unreadCount: 1,
      unreadByThread: { 't-1': 1 },
      latestThreadId: 't-1'
    }
    expect(pickUnreadLocalThreadId(localGroup, null)).toBe('t-1')
    expect(pickUnreadLocalThreadId(localGroup, 't-1')).toBeUndefined()
  })
})
