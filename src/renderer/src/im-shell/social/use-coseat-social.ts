import { useCallback, useEffect, useRef, useState } from 'react'
import { useImShellStore } from '../store/use-im-shell-store'
import { toast } from 'sonner'
import type { CoseatSocialSnapshot } from '../../../../shared/external-agents/coseat-social-types'
import { coseatSocialApi } from './coseat-social-rpc'
import { setSocialRailBadges } from './social-rail-badges'

const EMPTY_SNAPSHOT: CoseatSocialSnapshot = {
  connected: false,
  signedIn: false,
  me: null,
  friends: [],
  friendRequests: [],
  blockedUsers: [],
  conversations: [],
  upgradeLinks: [],
  assistantPolicies: [],
  localProjectLinks: [],
  pendingApprovals: [],
  liveActivities: [],
  revision: 0
}

export function useCoseatSocial(refreshTrigger?: unknown) {
  const [snapshot, setSnapshot] = useState<CoseatSocialSnapshot>(EMPTY_SNAPSHOT)
  const [loading, setLoading] = useState(false)
  const [activeTopicByConvId, setActiveTopicByConvId] = useState<Record<string, string | null>>({})
  const mountedRef = useRef(true)
  const initializedRef = useRef(false)
  const seenIncomingReqIdsRef = useRef<Set<string>>(new Set())
  const seenGroupNamesRef = useRef<Map<string, string>>(new Map())

  const applySnap = useCallback((next?: CoseatSocialSnapshot) => {
    if (!mountedRef.current || !next) {
      return
    }
    setSnapshot(next)

    const meId = next.me?.id ?? null
    const incomingPending = next.friendRequests.filter(
      (r) => r.status === 'pending' && r.recipientId === meId
    )
    const unreadMessages = next.conversations.reduce(
      (sum, c) => sum + (c.totalUnreadCount ?? Math.max(0, c.nextSeq - c.lastReadSeq)),
      0
    )
    setSocialRailBadges({
      unreadMessages,
      pendingFriendRequests: incomingPending.length
    })

    const nextReqIds = new Set(incomingPending.map((r) => r.id))
    const nextGroupMap = new Map(
      next.conversations.filter((c) => c.kind === 'collab_group').map((c) => [c.id, c.name])
    )
    if (initializedRef.current && next.signedIn) {
      for (const req of incomingPending) {
        if (!seenIncomingReqIdsRef.current.has(req.id)) {
          toast.info(`收到来自 ${req.requester?.displayName ?? '新用户'} 的好友申请`)
        }
      }
      for (const [id, name] of nextGroupMap) {
        if (!seenGroupNamesRef.current.has(id)) {
          const conv = next.conversations.find((c) => c.id === id)
          if (conv && conv.ownerUserId !== meId) {
            toast.info(`你已被邀请加入协作群「${name}」`)
          }
        }
      }
      for (const [id, name] of seenGroupNamesRef.current) {
        if (!nextGroupMap.has(id)) {
          toast.info(`你已离开或被移出协作群「${name}」`)
        }
      }
    }
    initializedRef.current = next.signedIn
    seenIncomingReqIdsRef.current = nextReqIds
    seenGroupNamesRef.current = nextGroupMap
  }, [])

  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await coseatSocialApi.snapshot()
      applySnap(res.snapshot)
    } catch {
      // Ignore transient startup RPC errors
    }
  }, [applySnap])

  const syncAll = useCallback(async () => {
    setLoading(true)
    try {
      const res = await coseatSocialApi.sync()
      applySnap(res.snapshot)
    } finally {
      if (mountedRef.current) {
        setLoading(false)
      }
    }
  }, [applySnap])

  useEffect(() => {
    mountedRef.current = true
    void refreshSnapshot()
    const timer = window.setInterval(() => {
      void refreshSnapshot()
    }, 1500)
    return () => {
      mountedRef.current = false
      window.clearInterval(timer)
    }
  }, [refreshSnapshot])

  useEffect(() => {
    void refreshSnapshot()
  }, [refreshTrigger, refreshSnapshot])

  const setActiveTopic = useCallback((conversationId: string, topicId: string | null) => {
    setActiveTopicByConvId((prev) =>
      prev[conversationId] === topicId ? prev : { ...prev, [conversationId]: topicId }
    )
  }, [])

  return {
    snapshot,
    loading,
    activeTopicByConvId,
    setActiveTopic,
    refreshSnapshot,
    syncAll,
    lookupUser: coseatSocialApi.lookupUser,
    sendFriendRequest: useCallback(
      async (id: string, message?: string) =>
        applySnap((await coseatSocialApi.sendFriendRequest(id, message)).snapshot),
      [applySnap]
    ),
    respondFriendRequest: useCallback(
      async (requestId: string, action: 'accept' | 'reject') => {
        const res = await coseatSocialApi.respondFriendRequest(requestId, action)
        applySnap(res.snapshot)
        return res.dmConversation
      },
      [applySnap]
    ),
    removeFriend: useCallback(
      async (id: string) => applySnap((await coseatSocialApi.removeFriend(id)).snapshot),
      [applySnap]
    ),
    blockUser: useCallback(
      async (id: string) => applySnap((await coseatSocialApi.blockUser(id)).snapshot),
      [applySnap]
    ),
    unblockUser: useCallback(
      async (id: string) => applySnap((await coseatSocialApi.unblockUser(id)).snapshot),
      [applySnap]
    ),
    createGroup: useCallback(
      async (input: Parameters<typeof coseatSocialApi.createGroup>[0]) => {
        const res = await coseatSocialApi.createGroup(input)
        applySnap(res.snapshot)
        return res.conversation
      },
      [applySnap]
    ),
    renameGroup: useCallback(
      async (conversationId: string, name: string) => {
        const res = await coseatSocialApi.renameGroup(conversationId, name)
        applySnap(res.snapshot)
        return res.conversation
      },
      [applySnap]
    ),
    inviteMembers: useCallback(
      async (conversationId: string, memberUserIds: string[]) => {
        const res = await coseatSocialApi.inviteMembers(conversationId, memberUserIds)
        applySnap(res.snapshot)
        return res.conversation
      },
      [applySnap]
    ),
    removeMember: useCallback(
      async (cid: string, uid: string) =>
        applySnap((await coseatSocialApi.removeMember(cid, uid)).snapshot),
      [applySnap]
    ),
    disbandGroup: useCallback(
      async (cid: string) => applySnap((await coseatSocialApi.disbandGroup(cid)).snapshot),
      [applySnap]
    ),
    addAssistant: useCallback(
      async (cid: string, assistant: Parameters<typeof coseatSocialApi.addAssistant>[1]) =>
        applySnap((await coseatSocialApi.addAssistant(cid, assistant)).snapshot),
      [applySnap]
    ),
    updateAssistantPolicy: useCallback(
      async (input: Parameters<typeof coseatSocialApi.updateAssistantPolicy>[0]) =>
        applySnap((await coseatSocialApi.updateAssistantPolicy(input)).snapshot),
      [applySnap]
    ),
    removeAssistant: useCallback(
      async (cid: string, aid: string) =>
        applySnap((await coseatSocialApi.removeAssistant(cid, aid)).snapshot),
      [applySnap]
    ),
    listMessages: coseatSocialApi.listMessages,
    sendMessage: useCallback(
      async (input: Parameters<typeof coseatSocialApi.sendMessage>[0]) => {
        const msg = await coseatSocialApi.sendMessage(input)
        useImShellStore.getState().markFirstRealMessageSent()
        void refreshSnapshot()
        return msg
      },
      [refreshSnapshot]
    ),
    markRead: useCallback(
      async (conversationId: string, lastReadSeq: number, topicId?: string | null) => {
        await coseatSocialApi.markRead(conversationId, lastReadSeq, topicId)
        void refreshSnapshot()
      },
      [refreshSnapshot]
    ),
    uploadImage: coseatSocialApi.uploadImage,
    getAttachment: coseatSocialApi.getAttachment,
    createTopic: useCallback(
      async (conversationId: string, title: string) => {
        const res = await coseatSocialApi.createTopic(conversationId, title)
        applySnap(res.snapshot)
        setActiveTopic(conversationId, res.topic.id)
        return res.topic
      },
      [applySnap, setActiveTopic]
    ),
    renameTopic: useCallback(
      async (conversationId: string, topicId: string, title: string) => {
        const res = await coseatSocialApi.renameTopic(conversationId, topicId, title)
        applySnap(res.snapshot)
        return res.topic
      },
      [applySnap]
    ),
    deleteTopic: useCallback(
      async (conversationId: string, topicId: string) => {
        const res = await coseatSocialApi.deleteTopic(conversationId, topicId)
        applySnap(res.snapshot)
        setActiveTopicByConvId((prev) =>
          prev[conversationId] === topicId ? { ...prev, [conversationId]: null } : prev
        )
        return res.deleted
      },
      [applySnap]
    ),
    listFiles: coseatSocialApi.listFiles,
    uploadGroupFile: useCallback(
      async (input: Parameters<typeof coseatSocialApi.uploadGroupFile>[0]) => {
        const file = await coseatSocialApi.uploadGroupFile(input)
        void refreshSnapshot()
        return file
      },
      [refreshSnapshot]
    ),
    deleteGroupFile: useCallback(
      async (conversationId: string, attachmentId: string) => {
        const deleted = await coseatSocialApi.deleteGroupFile(conversationId, attachmentId)
        void refreshSnapshot()
        return deleted
      },
      [refreshSnapshot]
    ),
    setLocalProject: useCallback(
      async (input: Parameters<typeof coseatSocialApi.setLocalProject>[0]) => {
        const res = await coseatSocialApi.setLocalProject(input)
        applySnap(res.snapshot)
        return res.link
      },
      [applySnap]
    ),
    toggleReaction: useCallback(
      async (conversationId: string, messageId: string, emoji: string) => {
        const reactions = await coseatSocialApi.toggleReaction(conversationId, messageId, emoji)
        void refreshSnapshot()
        return reactions
      },
      [refreshSnapshot]
    ),
    decideApproval: useCallback(
      async (approvalId: string, decision: 'approve' | 'reject') => {
        const res = await coseatSocialApi.decideApproval(approvalId, decision)
        applySnap(res.snapshot)
        return res.ok
      },
      [applySnap]
    ),
    cancelDelegation: useCallback(
      async (conversationId: string, delegationId: string) => {
        const res = await coseatSocialApi.cancelDelegation(conversationId, delegationId)
        applySnap(res.snapshot)
        return res.cancelled
      },
      [applySnap]
    ),
    submitReport: coseatSocialApi.submitReport
  }
}
