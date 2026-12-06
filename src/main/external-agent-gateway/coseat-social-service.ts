import path from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type {
  CoseatFriendRequest,
  CoseatSocialConversation,
  CoseatSocialMessage,
  CoseatSocialPeer,
  CoseatSocialSnapshot,
  CoseatUserLookupResult
} from '../../shared/external-agents/coseat-social-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { getValidCoseatAccessToken } from './coseat-cloud-auth'
import { CoseatCollabBotDispatcher } from './coseat-collab-bot-dispatcher'
import {
  CoseatSocialEventRouter,
  createCollabDispatcherTransport
} from './coseat-social-event-handler'
import { CoseatSocialCollabActions } from './coseat-social-collab-actions'
import { CoseatSocialGroupActions } from './coseat-social-group-actions'
import { CoseatSocialHttpClient } from './coseat-social-http-client'
import { CoseatSocialStore } from './coseat-social-store'
import { CoseatSocialWsClient } from './coseat-social-ws-client'

const socialServices = new WeakMap<OrcaRuntimeService, CoseatSocialService>()

export function runtimeCoseatSocialService(runtime: OrcaRuntimeService): CoseatSocialService {
  let service = socialServices.get(runtime)
  if (!service) {
    service = new CoseatSocialService(runtime)
    socialServices.set(runtime, service)
  }
  return service
}

export class CoseatSocialService {
  readonly store: CoseatSocialStore
  readonly http: CoseatSocialHttpClient
  readonly wsClient: CoseatSocialWsClient
  readonly dispatcher: CoseatCollabBotDispatcher
  readonly events: CoseatSocialEventRouter
  readonly groups: CoseatSocialGroupActions
  readonly collab: CoseatSocialCollabActions

  private revision = 1
  private signedIn = false
  private started = false
  private bootstrapInFlight: Promise<void> | null = null

  constructor(private readonly runtime: OrcaRuntimeService) {
    const userDataRoot = getAppEnvironment().getPath('userData')
    this.store = new CoseatSocialStore(path.join(userDataRoot, 'coseat-social.db'))
    this.http = new CoseatSocialHttpClient(
      this.store,
      path.join(userDataRoot, 'coseat-social-attachments')
    )

    this.dispatcher = new CoseatCollabBotDispatcher(
      runtime,
      this.store,
      userDataRoot,
      createCollabDispatcherTransport({
        store: this.store,
        http: this.http,
        getWsClient: () => this.wsClient,
        getEvents: () => this.events,
        bumpAndNotify: () => this.bumpAndNotify()
      })
    )

    this.events = new CoseatSocialEventRouter(
      this.store,
      this.dispatcher,
      async () => {
        await this.syncAll({ catchUpMessages: false })
      },
      () => this.bumpAndNotify()
    )

    this.wsClient = new CoseatSocialWsClient({
      getConnectionInfo: () => getValidCoseatAccessToken(),
      onEvent: (event) => {
        void this.events.handleEvent(event)
      },
      onConnectedChanged: () => this.bumpAndNotify(),
      onAuthenticated: () => {
        this.signedIn = true
        void this.syncAll({ catchUpMessages: true })
      }
    })

    this.groups = new CoseatSocialGroupActions(
      runtime,
      this.store,
      this.http,
      userDataRoot,
      () => this.syncAll(),
      () => this.bumpAndNotify(),
      (conv, msg) => {
        const me = this.store.getMe()
        if (me) {
          if (conv.kind === 'collab_group') {
            this.collab.syncOwnAssistantRoleSummaries(me.id, [conv])
          }
          void this.dispatcher.handleIncomingMessage(conv, msg, me.id)
        }
      }
    )
    this.collab = new CoseatSocialCollabActions(runtime, this.store, this.http, () =>
      this.bumpAndNotify()
    )
    this.collab.bindRoleSummarySyncListener(() => this.signedIn)
  }

  ensureStarted(): void {
    if (this.started) {
      return
    }
    this.started = true
    void this.refreshAuthAndConnect()
  }

  async refreshAuthAndConnect(): Promise<void> {
    const auth = await getValidCoseatAccessToken()
    if (!auth) {
      this.signedIn = false
      this.wsClient.stop()
      this.bumpAndNotify()
      return
    }
    this.signedIn = true
    this.wsClient.start()
    await this.syncAll({ catchUpMessages: true }).catch(() => undefined)
  }

  handleSignedOut(): void {
    this.signedIn = false
    this.wsClient.stop()
    this.events.clear()
    this.store.clearAccountCache()
    this.bumpAndNotify()
  }

  getSnapshot(): CoseatSocialSnapshot {
    this.ensureStarted()
    return {
      connected: this.wsClient.isConnected(),
      signedIn: this.signedIn || Boolean(this.store.getMe()),
      me: this.store.getMe(),
      friends: this.store.getFriends(),
      friendRequests: this.store.getFriendRequests(),
      blockedUsers: this.store.getBlockedUsers(),
      conversations: this.store.listConversationsWithSummary(),
      upgradeLinks: this.store.listLocalGroupUpgrades(),
      assistantPolicies: this.store.listAssistantPolicies(),
      localProjectLinks: this.store.listLocalProjectLinks(),
      pendingApprovals: this.store.listPendingApprovals(),
      liveActivities: this.events.pruneAndListLiveActivities(),
      revision: this.revision
    }
  }

  async syncAll(options?: { catchUpMessages?: boolean }): Promise<CoseatSocialSnapshot> {
    if (!this.bootstrapInFlight) {
      this.bootstrapInFlight = (async () => {
        const auth = await getValidCoseatAccessToken()
        if (!auth) {
          this.signedIn = false
          return
        }
        this.signedIn = true
        const data = await this.http.json<{
          me: CoseatSocialPeer
          friends: CoseatSocialPeer[]
          friendRequests: CoseatFriendRequest[]
          blockedUsers: CoseatSocialPeer[]
          conversations: CoseatSocialConversation[]
        }>('/v1/social/bootstrap', { method: 'GET' })

        this.store.setMe(data.me)
        this.store.setFriends(data.friends)
        this.store.setFriendRequests(data.friendRequests)
        this.store.setBlockedUsers(data.blockedUsers)
        this.store.replaceConversations(data.conversations)
        this.collab.syncOwnAssistantMetadata(data.me.id, data.conversations)
        this.bumpAndNotify()

        if (options?.catchUpMessages) {
          for (const conv of data.conversations) {
            const cachedSeq = this.store.getCachedMaxSeq(conv.id)
            if (conv.nextSeq > cachedSeq) {
              await this.catchUpConversationMessages(conv.id, cachedSeq).catch(() => undefined)
            }
          }
        }
      })().finally(() => {
        this.bootstrapInFlight = null
      })
    }
    await this.bootstrapInFlight
    return this.getSnapshot()
  }

  async catchUpConversationMessages(
    conversationId: string,
    afterSeq?: number
  ): Promise<CoseatSocialMessage[]> {
    let cursor = afterSeq ?? this.store.getCachedMaxSeq(conversationId)
    const collected: CoseatSocialMessage[] = []
    for (let page = 0; page < 10; page += 1) {
      const res = await this.http.json<{ messages: CoseatSocialMessage[] }>(
        `/v1/social/conversations/${conversationId}/messages?afterSeq=${cursor}&limit=100`,
        { method: 'GET' }
      )
      if (!res.messages.length) {
        break
      }
      this.store.upsertMessages(res.messages)
      collected.push(...res.messages)
      cursor = res.messages.at(-1)!.seq
      if (res.messages.length < 100) {
        break
      }
    }
    if (collected.length > 0) {
      this.bumpAndNotify()
    }
    return collected
  }

  async listMessages(
    conversationId: string,
    afterSeq = 0,
    limit = 200,
    topicFilter?: { topicId: string | null }
  ): Promise<CoseatSocialMessage[]> {
    this.ensureStarted()
    if (this.signedIn) {
      const conv = this.store.getConversation(conversationId)
      const cachedMax = this.store.getCachedMaxSeq(conversationId)
      if (!conv || conv.nextSeq > cachedMax) {
        await this.catchUpConversationMessages(conversationId, cachedMax).catch(() => undefined)
      }
    }
    return this.store.listMessages(conversationId, afterSeq, limit, topicFilter)
  }

  lookupUser = (query: string) =>
    this.http.json<CoseatUserLookupResult>(
      `/v1/social/users/lookup?q=${encodeURIComponent(query)}`,
      { method: 'GET' }
    )
  private mutateAndSync = async (url: string, init: RequestInit) => {
    await this.http.json(url, init)
    await this.syncAll()
  }
  sendFriendRequest = (targetUserId: string, message?: string) =>
    this.mutateAndSync('/v1/social/friend-requests', {
      method: 'POST',
      body: JSON.stringify({ targetUserId, message: message ?? '' })
    })
  async respondFriendRequest(requestId: string, action: 'accept' | 'reject') {
    const res = await this.http.json<{ dmConversation: CoseatSocialConversation | null }>(
      `/v1/social/friend-requests/${requestId}/respond`,
      { method: 'POST', body: JSON.stringify({ action }) }
    )
    await this.syncAll()
    return res
  }
  removeFriend = (targetUserId: string) =>
    this.mutateAndSync(`/v1/social/friends/${targetUserId}`, { method: 'DELETE' })
  blockUser = (targetUserId: string) =>
    this.mutateAndSync('/v1/social/blocks', {
      method: 'POST',
      body: JSON.stringify({ targetUserId })
    })
  unblockUser = (targetUserId: string) =>
    this.mutateAndSync(`/v1/social/blocks/${targetUserId}`, { method: 'DELETE' })

  createCollabGroup = (i: Parameters<CoseatSocialGroupActions['createCollabGroup']>[0]) =>
    this.groups.createCollabGroup(i)
  renameCollabGroup = (id: string, name: string) => this.groups.renameCollabGroup(id, name)
  inviteMembers = (id: string, userIds: string[]) => this.groups.inviteMembers(id, userIds)
  removeMember = (id: string, userId: string) => this.groups.removeMember(id, userId)
  disbandGroup = (id: string) => this.groups.disbandGroup(id)
  addGroupAssistant = (i: Parameters<CoseatSocialGroupActions['addGroupAssistant']>[0]) =>
    this.groups.addGroupAssistant(i)
  updateAssistantPolicy = (i: Parameters<CoseatSocialGroupActions['updateAssistantPolicy']>[0]) =>
    this.groups.updateAssistantPolicy(i)
  removeGroupAssistant = (id: string, aid: string) => this.groups.removeGroupAssistant(id, aid)
  sendMessage = (i: Parameters<CoseatSocialGroupActions['sendMessage']>[0]) =>
    this.groups.sendMessage(i)
  toggleReaction = (cid: string, mid: string, e: string) =>
    this.collab.toggleMessageReaction(cid, mid, e)
  submitReport = (i: Parameters<CoseatSocialCollabActions['submitReport']>[0]) =>
    this.collab.submitReport(i)

  markRead = (conversationId: string, lastReadSeq: number, topicId?: string | null) =>
    this.collab.markRead(conversationId, lastReadSeq, topicId)

  uploadImageAttachment = (input: Parameters<CoseatSocialHttpClient['uploadImageAttachment']>[0]) =>
    this.http.uploadImageAttachment(input)
  getAttachmentDataUrl = (attachmentId: string) => this.http.getAttachmentDataUrl(attachmentId)

  private bumpAndNotify = () => {
    this.revision += 1
    this.runtime.notifyBotsChanged({ kinds: ['groups'] })
  }
  decideApproval = (approvalId: string, decision: 'approve' | 'reject') => {
    const me = this.store.getMe()
    return Promise.resolve(
      me ? this.dispatcher.decidePendingApproval(approvalId, decision, me.id) : false
    )
  }

  cancelDelegation = async (conversationId: string, delegationId: string) => {
    const cancelled = await this.collab.cancelDelegation(conversationId, delegationId)
    for (const item of cancelled) {
      this.dispatcher.handleDelegationCancelled(item)
    }
    return cancelled
  }
}
