import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type {
  CoseatSocialConversation,
  CoseatSocialMessage
} from '../../shared/external-agents/coseat-social-types'
import { CoseatSocialStore } from './coseat-social-store'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

function openTempStore(): CoseatSocialStore {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'coseat-social-store-'))
  tempDirs.push(dir)
  return new CoseatSocialStore(path.join(dir, 'coseat-social.db'))
}

describe('CoseatSocialStore', () => {
  it('deduplicates messages by (conversationId, seq), advances cached_max_seq, and preserves local upgrade links', () => {
    const store = openTempStore()
    try {
      const conv: CoseatSocialConversation = {
        id: 'conv-1',
        kind: 'collab_group',
        name: 'Team Room',
        ownerUserId: 'u-1',
        status: 'active',
        moderationReason: '',
        nextSeq: 0,
        lastReadSeq: 0,
        lastMessageAt: null,
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
        peer: null,
        members: [],
        assistants: []
      }
      store.upsertConversation(conv)
      store.saveLocalGroupUpgrade({
        localGroupId: 'local-g-1',
        cloudConversationId: 'conv-1',
        lastLocalSequence: 12,
        upgradedAt: 1700000000000
      })

      const msg1: CoseatSocialMessage = {
        id: 'm-1',
        conversationId: 'conv-1',
        seq: 1,
        clientMessageId: 'cid-1',
        senderType: 'user',
        senderUserId: 'u-1',
        assistantId: null,
        assistantSnapshot: null,
        contentMd: 'First cloud message',
        replyToMessageId: null,
        mentions: [],
        attachments: [],
        createdAt: '2026-12-05T00:01:00.000Z'
      }
      store.upsertMessages([msg1, msg1])
      expect(store.getCachedMaxSeq('conv-1')).toBe(1)
      expect(store.listMessages('conv-1', 0, 50)).toHaveLength(1)

      const loaded = store.getConversation('conv-1')
      expect(loaded?.upgradedFromLocalGroupId).toBe('local-g-1')
      expect(loaded?.upgradedLastLocalSeq).toBe(12)
      expect(loaded?.nextSeq).toBe(1)
    } finally {
      store.close()
    }
  })

  it('defaults assistant policies to owner_only and expires stale pending approvals', () => {
    const store = openTempStore()
    try {
      const def = store.getAssistantPolicy('conv-1', 'asst-1')
      expect(def.policy).toBe('owner_only')

      store.upsertAssistantPolicy({
        conversationId: 'conv-1',
        assistantId: 'asst-1',
        policy: 'confirm_each_ask',
        sandboxDir: '/tmp/sandbox-1'
      })
      expect(store.getAssistantPolicy('conv-1', 'asst-1').policy).toBe('confirm_each_ask')

      store.createPendingApproval({
        id: 'apr-expired',
        conversationId: 'conv-1',
        messageId: 'm-1',
        assistantId: 'asst-1',
        assistantName: 'Claude',
        requesterUserId: 'u-2',
        requesterName: 'Bob',
        promptText: 'old ask',
        status: 'pending',
        createdAt: Date.now() - 10_000,
        expiresAt: Date.now() - 1_000
      })
      store.createPendingApproval({
        id: 'apr-live',
        conversationId: 'conv-1',
        messageId: 'm-2',
        assistantId: 'asst-1',
        assistantName: 'Claude',
        requesterUserId: 'u-2',
        requesterName: 'Bob',
        promptText: 'fresh ask',
        status: 'pending',
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000
      })
      const pending = store.listPendingApprovals()
      expect(pending.map((p) => p.id)).toEqual(['apr-live'])
      expect(store.getPendingApproval('apr-expired')?.status).toBe('expired')
    } finally {
      store.close()
    }
  })

  it('isolates cached messages and assistant sessions by topic and persists local project links', () => {
    const store = openTempStore()
    try {
      const baseMsg: CoseatSocialMessage = {
        id: 'm-main',
        conversationId: 'conv-t',
        topicId: null,
        seq: 1,
        clientMessageId: 'c-1',
        senderType: 'user',
        senderUserId: 'u-1',
        assistantId: null,
        assistantSnapshot: null,
        contentMd: 'Main message',
        replyToMessageId: null,
        mentions: [],
        attachments: [],
        createdAt: '2026-12-06T00:00:00.000Z'
      }
      store.upsertMessages([
        baseMsg,
        { ...baseMsg, id: 'm-sub', topicId: 'topic-1', seq: 2, contentMd: 'Sub topic message' }
      ])
      expect(store.listMessages('conv-t', 0, 50, { topicId: null }).map((m) => m.id)).toEqual([
        'm-main'
      ])
      expect(store.listMessages('conv-t', 0, 50, { topicId: 'topic-1' }).map((m) => m.id)).toEqual([
        'm-sub'
      ])

      store.saveCollabAssistantTopicSession({
        conversationId: 'conv-t',
        assistantId: 'a-1',
        topicId: null,
        sessionId: 'sess-main',
        folderWorkspaceId: 'ws-main'
      })
      store.saveCollabAssistantTopicSession({
        conversationId: 'conv-t',
        assistantId: 'a-1',
        topicId: 'topic-1',
        sessionId: 'sess-sub',
        folderWorkspaceId: 'ws-sub'
      })
      expect(store.getCollabAssistantTopicSession('conv-t', 'a-1', null)?.sessionId).toBe(
        'sess-main'
      )
      expect(store.getCollabAssistantTopicSession('conv-t', 'a-1', 'topic-1')?.sessionId).toBe(
        'sess-sub'
      )

      const linked = store.setLocalProjectLink({
        conversationId: 'conv-t',
        folderPath: '/tmp/my-local-repo'
      })
      expect(linked?.folderPath).toBe('/tmp/my-local-repo')
      expect(linked?.allowOwnerAssistants).toBe(true)

      const disabled = store.setLocalProjectLink({
        conversationId: 'conv-t',
        folderPath: '/tmp/my-local-repo',
        allowOwnerAssistants: false
      })
      expect(disabled?.allowOwnerAssistants).toBe(false)

      const repointed = store.setLocalProjectLink({
        conversationId: 'conv-t',
        folderPath: '/tmp/my-local-repo-v2'
      })
      expect(repointed?.folderPath).toBe('/tmp/my-local-repo-v2')
      expect(repointed?.allowOwnerAssistants).toBe(false)

      expect(store.setLocalProjectLink({ conversationId: 'conv-t', folderPath: null })).toBeNull()
      expect(store.getLocalProjectLink('conv-t')).toBeNull()
    } finally {
      store.close()
    }
  })

  it('tracks independent per-topic unreads, mentions, latestPreview, and safe server watermark progression', () => {
    const store = openTempStore()
    try {
      store.setMe({
        id: 'u-bob',
        handle: 'bob',
        displayName: 'bob',
        avatarUrl: null,
        statusText: '',
        online: true
      })
      const conv: CoseatSocialConversation = {
        id: 'conv-unread',
        kind: 'collab_group',
        name: 'Alpha Group',
        ownerUserId: 'u-alice',
        status: 'active',
        moderationReason: '',
        nextSeq: 10,
        lastReadSeq: 10,
        lastMessageAt: '2026-12-06T00:00:00.000Z',
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
        peer: null,
        members: [
          {
            userId: 'u-alice',
            role: 'owner',
            lastReadSeq: 10,
            joinedAt: '2026-12-05T00:00:00.000Z',
            user: {
              id: 'u-alice',
              handle: 'alice',
              displayName: 'alice',
              avatarUrl: null,
              statusText: '',
              online: true
            }
          }
        ],
        assistants: [
          {
            id: 'asst-bob',
            conversationId: 'conv-unread',
            ownerUserId: 'u-bob',
            ownerDisplayName: 'bob',
            sourceKind: 'local',
            localSourceId: 'bot-1',
            displayName: 'bob的worker',
            avatarUrl: null,
            agentType: 'claude',
            accessLabel: 'allow_direct_ask',
            addedAt: '2026-12-05T00:00:00.000Z'
          }
        ],
        topics: [
          {
            id: 'topic-arch',
            conversationId: 'conv-unread',
            title: '架构讨论',
            createdByUserId: 'u-alice',
            lastMessageAt: '2026-12-06T00:02:00.000Z',
            messageCount: 1,
            createdAt: '2026-12-06T00:01:00.000Z',
            updatedAt: '2026-12-06T00:02:00.000Z'
          }
        ]
      }
      store.upsertConversation(conv)

      const makeMsg = (overrides: Partial<CoseatSocialMessage>): CoseatSocialMessage => ({
        id: `m-${overrides.seq ?? 1}`,
        conversationId: 'conv-unread',
        topicId: null,
        seq: 1,
        clientMessageId: null,
        senderType: 'user',
        senderUserId: 'u-alice',
        assistantId: null,
        assistantSnapshot: null,
        contentMd: 'hello',
        replyToMessageId: null,
        mentions: [],
        attachments: [],
        createdAt: '2026-12-06T00:01:00.000Z',
        ...overrides
      })

      // Baseline seq <= 10 must not produce false historical unreads
      store.upsertMessages([
        makeMsg({ seq: 10, topicId: 'topic-arch', contentMd: 'old read message' }),
        makeMsg({
          seq: 11,
          topicId: 'topic-arch',
          contentMd: '**接口**已上传',
          mentions: ['asst-bob']
        }),
        makeMsg({ seq: 12, topicId: null, contentMd: '主话题新消息' })
      ])

      const beforeRead = store.listConversationsWithSummary()[0]
      expect(beforeRead.unreadByTopic).toEqual({ 'topic-arch': 1, main: 1 })
      expect(beforeRead.mentionByTopic).toEqual({ 'topic-arch': true })
      expect(beforeRead.totalUnreadCount).toBe(2)
      expect(beforeRead.latestPreview?.topicId).toBeNull()
      expect(beforeRead.latestPreview?.senderName).toBe('alice')

      // Reading main topic (seq 12) must NOT clear topic-arch unread or advance server lastReadSeq past seq 10
      const safeAfterMain = store.updateTopicReadCursor('conv-unread', null, 12)
      expect(safeAfterMain).toBe(10)
      const afterMain = store.listConversationsWithSummary()[0]
      expect(afterMain.unreadByTopic).toEqual({ 'topic-arch': 1 })
      expect(afterMain.totalUnreadCount).toBe(1)

      // Reading topic-arch (seq 11) clears remaining unread and safely advances server lastReadSeq to 12
      const safeAfterArch = store.updateTopicReadCursor('conv-unread', 'topic-arch', 11)
      expect(safeAfterArch).toBe(12)
      const afterArch = store.listConversationsWithSummary()[0]
      expect(afterArch.unreadByTopic).toEqual({})
      expect(afterArch.totalUnreadCount).toBe(0)
      expect(afterArch.lastReadSeq).toBe(12)

      // Latest message in sub-topic carries topicTitle and strips markdown
      store.upsertMessages([
        makeMsg({ seq: 13, topicId: 'topic-arch', contentMd: '**确认**完毕', mentions: [] })
      ])
      const withSubLatest = store.listConversationsWithSummary()[0]
      expect(withSubLatest.latestPreview?.topicTitle).toBe('架构讨论')
      expect(withSubLatest.latestPreview?.text).toBe('确认完毕')
      expect(withSubLatest.unreadByTopic).toEqual({ 'topic-arch': 1 })
    } finally {
      store.close()
    }
  })

  it('isolates scoped topic sessions by trustScope and overlays cached delegations onto messages', () => {
    const store = openTempStore()
    try {
      store.saveCollabAssistantTopicSession({
        conversationId: 'conv-scope',
        assistantId: 'asst-1',
        topicId: 'topic-1',
        trustScope: 'owner_linked',
        sessionId: 'sess-linked',
        folderWorkspaceId: 'ws-linked',
        rosterDigest: 'digest-linked',
        lastRosterStatusJson: '{"a1":"direct"}'
      })
      store.saveCollabAssistantTopicSession({
        conversationId: 'conv-scope',
        assistantId: 'asst-1',
        topicId: 'topic-1',
        trustScope: 'sandbox',
        sessionId: 'sess-sandbox',
        folderWorkspaceId: 'ws-sandbox',
        rosterDigest: 'digest-sandbox',
        lastRosterStatusJson: '{"a1":"blocked"}'
      })

      expect(
        store.getCollabAssistantTopicSession('conv-scope', 'asst-1', 'topic-1', 'owner_linked')
      ).toEqual({
        sessionId: 'sess-linked',
        folderWorkspaceId: 'ws-linked',
        rosterDigest: 'digest-linked',
        lastRosterStatusJson: '{"a1":"direct"}'
      })
      expect(
        store.getCollabAssistantTopicSession('conv-scope', 'asst-1', 'topic-1', 'sandbox')
      ).toEqual({
        sessionId: 'sess-sandbox',
        folderWorkspaceId: 'ws-sandbox',
        rosterDigest: 'digest-sandbox',
        lastRosterStatusJson: '{"a1":"blocked"}'
      })

      store.upsertMessages([
        {
          id: 'm-parent',
          conversationId: 'conv-scope',
          topicId: 'topic-1',
          seq: 1,
          clientMessageId: 'c-p',
          senderType: 'assistant',
          senderUserId: 'u-bob',
          assistantId: 'asst-bob',
          assistantSnapshot: null,
          contentMd: 'Delegated',
          replyToMessageId: null,
          mentions: [],
          attachments: [],
          createdAt: '2026-12-06T00:00:00.000Z'
        }
      ])
      store.upsertDelegation({
        id: 'del-1',
        conversationId: 'conv-scope',
        topicId: 'topic-1',
        rootMessageId: 'm-root',
        originUserId: 'u-bob',
        originUserName: 'Bob',
        originMessageId: 'm-root',
        originPromptPreview: 'Check API',
        parentMessageId: 'm-parent',
        parentDelegationId: null,
        fromAssistantId: 'asst-bob',
        fromAssistantSnapshot: {
          assistantId: 'asst-bob',
          ownerUserId: 'u-bob',
          ownerDisplayName: 'Bob',
          displayName: 'Bob Worker',
          avatarUrl: null,
          sourceKind: 'local',
          agentType: 'claude'
        },
        toAssistantId: 'asst-alice',
        toAssistantSnapshot: {
          assistantId: 'asst-alice',
          ownerUserId: 'u-alice',
          ownerDisplayName: 'Alice',
          displayName: 'Alice Worker',
          avatarUrl: null,
          sourceKind: 'local',
          agentType: 'claude'
        },
        mode: 'consult',
        hop: 1,
        delegationChain: [
          { assistantId: 'asst-bob', ownerUserId: 'u-bob', displayName: 'Bob Worker' }
        ],
        taskMd: 'Review error codes',
        status: 'pending_approval',
        statusDetail: '等待 Alice 确认…',
        childReplyMessageId: null,
        returnReplyMessageId: null,
        cancelledByUserId: null,
        createdAt: '2026-12-06T00:00:01.000Z',
        updatedAt: '2026-12-06T00:00:01.000Z'
      })

      const listed = store.listMessages('conv-scope', 0, 50, { topicId: 'topic-1' })
      expect(listed[0].outgoingDelegations?.map((d) => `${d.id}:${d.status}`)).toEqual([
        'del-1:pending_approval'
      ])
    } finally {
      store.close()
    }
  })
})
