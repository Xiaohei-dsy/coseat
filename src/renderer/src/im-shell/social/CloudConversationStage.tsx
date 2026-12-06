import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { ownBotHost } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import type {
  CoseatAssistantLiveActivity,
  CoseatPendingAssistantApproval,
  CoseatSocialAttachmentRef,
  CoseatSocialConversation,
  CoseatSocialGroupAssistant,
  CoseatSocialMessage,
  CoseatSocialTopic
} from '../../../../shared/external-agents/coseat-social-types'
import { useAppStore } from '@/store'
import {
  NATIVE_CHAT_APPEARANCE_ROOT_CLASS,
  useNativeChatAppearanceStyle
} from '@/components/native-chat/appearance/native-chat-appearance-style'
import { NativeChatMentionNamesContext } from '@/components/native-chat/native-chat-markdown-mentions'
import { CloudConversationHeader, CloudFrozenGroupBanner } from './CloudConversationHeader'
import { CloudGroupTopicStrip } from './CloudGroupTopicControls'
import { CloudMessageComposer } from './CloudMessageComposer'
import { CloudMessageList, CloudPendingApprovalsBanner } from './CloudMessageList'
import type { ReportAbuseTarget } from './ReportAbuseDialog'

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

export function CloudConversationStage({
  conversation,
  meId,
  bots,
  connected,
  revision,
  activeTopicId,
  inspectorOpen,
  reserveWindowControls,
  pendingApprovals,
  liveActivities,
  onToggleInspector,
  onSelectTopic,
  onCreateTopic,
  onListMessages,
  onSendMessage,
  onMarkRead,
  onUploadImage,
  onGetAttachment,
  onToggleReaction,
  onDecideApproval,
  onCancelDelegation,
  onReportTarget
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  bots: readonly Bot[]
  connected: boolean
  revision: number
  activeTopicId: string | null
  inspectorOpen: boolean
  reserveWindowControls: boolean
  pendingApprovals: readonly CoseatPendingAssistantApproval[]
  liveActivities: readonly CoseatAssistantLiveActivity[]
  onToggleInspector: () => void
  onSelectTopic: (topicId: string | null) => void
  onCreateTopic: (conversationId: string, title: string) => Promise<CoseatSocialTopic>
  onListMessages: (
    conversationId: string,
    afterSeq?: number,
    topicId?: string | null
  ) => Promise<CoseatSocialMessage[]>
  onSendMessage: (input: {
    conversationId: string
    topicId?: string | null
    contentMd?: string
    replyToMessageId?: string | null
    mentions?: string[]
    attachmentIds?: string[]
  }) => Promise<CoseatSocialMessage>
  onMarkRead: (
    conversationId: string,
    lastReadSeq: number,
    topicId?: string | null
  ) => Promise<void>
  onUploadImage: (input: {
    conversationId: string
    topicId?: string | null
    fileName: string
    mimeType: string
    base64Data: string
  }) => Promise<CoseatSocialAttachmentRef>
  onGetAttachment: (attachmentId: string) => Promise<{ dataUrl: string; mimeType: string }>
  onToggleReaction: (
    conversationId: string,
    messageId: string,
    emoji: string
  ) => Promise<{ emoji: string; userIds: string[] }[]>
  onDecideApproval: (approvalId: string, decision: 'approve' | 'reject') => Promise<boolean>
  onCancelDelegation: (conversationId: string, delegationId: string) => Promise<unknown>
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const t = useTranslate()
  const settings = useAppStore((state) => state.settings)
  const appearance = useNativeChatAppearanceStyle(settings)
  const [messages, setMessages] = useState<CoseatSocialMessage[]>([])
  const [localLegacyMessages, setLocalLegacyMessages] = useState<BotGroupMessage[]>([])
  const [draft, setDraft] = useState('')
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false)
  const [replyTo, setReplyTo] = useState<CoseatSocialMessage | null>(null)
  const [pendingAttachments, setPendingAttachments] = useState<
    { ref: CoseatSocialAttachmentRef; previewUrl: string }[]
  >([])
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const convApprovals = useMemo(
    () => pendingApprovals.filter((a) => a.conversationId === conversation.id),
    [pendingApprovals, conversation.id]
  )
  const convActivities = useMemo(
    () => liveActivities.filter((a) => a.conversationId === conversation.id),
    [liveActivities, conversation.id]
  )
  const isCollab = conversation.kind === 'collab_group'
  const topicApprovals = useMemo(
    () =>
      isCollab ? convApprovals.filter((a) => (a.topicId ?? null) === activeTopicId) : convApprovals,
    [convApprovals, isCollab, activeTopicId]
  )
  const topicActivities = useMemo(
    () =>
      isCollab
        ? convActivities.filter((a) => (a.topicId ?? null) === activeTopicId)
        : convActivities,
    [convActivities, isCollab, activeTopicId]
  )
  const activeTopicUnread = conversation.unreadByTopic?.[activeTopicId ?? 'main'] ?? 0
  const activeTopicTitle =
    isCollab && (conversation.topics?.length ?? 0) > 0
      ? activeTopicId
        ? (conversation.topics?.find((item) => item.id === activeTopicId)?.title ?? null)
        : t('imShell.groupThreads.mainRoom', 'Main thread')
      : null
  const memberById = useMemo(
    () => new Map(conversation.members.map((m) => [m.userId, m])),
    [conversation.members]
  )
  const messageById = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])
  const mentionNames = useMemo(
    () => [
      ...new Set(
        [
          ...conversation.assistants.map((a) => a.displayName.trim()),
          ...conversation.members.map((m) => m.user?.displayName.trim() ?? '')
        ].filter(Boolean)
      )
    ],
    [conversation.assistants, conversation.members]
  )

  useEffect(() => {
    let cancelled = false
    const topicFilter = conversation.kind === 'collab_group' ? activeTopicId : undefined
    void onListMessages(conversation.id, 0, topicFilter)
      .then((list) => {
        if (cancelled) {
          return
        }
        setMessages(list)
        if (conversation.kind === 'collab_group') {
          const topicLatestSeq = list.at(-1)?.seq ?? 0
          if (topicLatestSeq > 0 && activeTopicUnread > 0) {
            void onMarkRead(conversation.id, topicLatestSeq, activeTopicId)
          }
        } else {
          const latestSeq = list.at(-1)?.seq ?? conversation.nextSeq
          if (latestSeq > conversation.lastReadSeq) {
            void onMarkRead(conversation.id, latestSeq)
          }
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [
    conversation.id,
    conversation.kind,
    conversation.nextSeq,
    conversation.lastReadSeq,
    activeTopicId,
    activeTopicUnread,
    revision,
    onListMessages,
    onMarkRead
  ])

  useEffect(() => {
    const localGroupId = conversation.upgradedFromLocalGroupId
    if (!localGroupId) {
      setLocalLegacyMessages([])
      return
    }
    let cancelled = false
    void callRuntimeRpc<{ messages: BotGroupMessage[] }>(ownBotHost().target, 'bots.groups.read', {
      groupId: localGroupId
    })
      .then((res) => {
        if (cancelled) {
          return
        }
        const maxSeq = conversation.upgradedLastLocalSeq ?? Number.MAX_SAFE_INTEGER
        setLocalLegacyMessages(
          (res.messages ?? []).filter((m) => (maxSeq > 0 ? m.sequence <= maxSeq : true))
        )
      })
      .catch(() => {
        if (!cancelled) {
          setLocalLegacyMessages([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [conversation.upgradedFromLocalGroupId, conversation.upgradedLastLocalSeq])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, convActivities.length])

  const isFrozen = conversation.status !== 'active'

  const handlePickImage = async (file: File) => {
    if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(
        file.size <= 0
          ? t('imShell.social.fileEmpty', 'Cannot upload an empty file.')
          : t('imShell.social.fileTooLarge', 'File exceeds 5MB limit.')
      )
      return
    }
    setUploading(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Failed to read file'))
        reader.readAsDataURL(file)
      })
      const ref = await onUploadImage({
        conversationId: conversation.id,
        topicId: conversation.kind === 'collab_group' ? activeTopicId : null,
        fileName: file.name || 'file',
        mimeType: file.type || 'application/octet-stream',
        base64Data: dataUrl
      })
      setPendingAttachments((prev) => [...prev, { ref, previewUrl: dataUrl }])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'File upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      try {
        const nextReactions = await onToggleReaction(conversation.id, messageId, emoji)
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: nextReactions } : m))
        )
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Reaction failed')
      }
    },
    [conversation.id, onToggleReaction]
  )

  const handleInsertMention = (assistant: CoseatSocialGroupAssistant) => {
    const token = `@${assistant.displayName} `
    setDraft((prev) => (prev.endsWith('@') ? `${prev.slice(0, -1)}${token}` : `${prev}${token}`))
    setMentionPickerOpen(false)
  }

  const handleSend = useCallback(async () => {
    if (isFrozen || sending) {
      return
    }
    const text = draft.trim()
    if (!text && pendingAttachments.length === 0) {
      return
    }
    const explicitMentions = conversation.assistants
      .filter((asst) => text.includes(`@${asst.displayName}`))
      .map((asst) => asst.id)
    setSending(true)
    try {
      const sent = await onSendMessage({
        conversationId: conversation.id,
        topicId: conversation.kind === 'collab_group' ? activeTopicId : null,
        contentMd: text,
        replyToMessageId: replyTo?.id ?? null,
        mentions: explicitMentions,
        attachmentIds: pendingAttachments.map((item) => item.ref.attachmentId)
      })
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]))
      setDraft('')
      setReplyTo(null)
      setPendingAttachments([])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to send message')
    } finally {
      setSending(false)
    }
  }, [
    isFrozen,
    sending,
    draft,
    pendingAttachments,
    conversation,
    activeTopicId,
    replyTo,
    onSendMessage
  ])

  return (
    <section
      data-slot="cloud-conversation-stage"
      className="flex h-full min-w-0 flex-1 flex-col bg-(--im-stage-surface)"
    >
      <CloudConversationHeader
        conversation={conversation}
        connected={connected}
        inspectorOpen={inspectorOpen}
        reserveWindowControls={reserveWindowControls}
        onCreateTopic={onCreateTopic}
        onToggleInspector={onToggleInspector}
      />

      {conversation.kind === 'collab_group' ? (
        <CloudGroupTopicStrip
          conversation={conversation}
          activeTopicId={activeTopicId}
          liveActivities={convActivities}
          pendingApprovals={convApprovals}
          onSelectTopic={onSelectTopic}
          onCreateTopic={onCreateTopic}
        />
      ) : null}

      <div
        data-native-chat-root="true"
        className={cn(NATIVE_CHAT_APPEARANCE_ROOT_CLASS, 'flex min-h-0 flex-1 flex-col')}
        style={appearance}
        data-native-chat-scheme={appearance.colorScheme}
      >
        <NativeChatMentionNamesContext.Provider value={mentionNames}>
          <CloudFrozenGroupBanner conversation={conversation} />

          <CloudPendingApprovalsBanner
            approvals={topicApprovals}
            onDecideApproval={onDecideApproval}
          />

          <CloudMessageList
            conversation={conversation}
            meId={meId}
            bots={bots}
            messages={messages}
            localLegacyMessages={activeTopicId === null ? localLegacyMessages : []}
            memberById={memberById}
            messageById={messageById}
            activities={topicActivities}
            bottomRef={bottomRef}
            onGetAttachment={onGetAttachment}
            onQuoteMessage={setReplyTo}
            onToggleReaction={(messageId, emoji) => void handleToggleReaction(messageId, emoji)}
            onCancelDelegation={onCancelDelegation}
            onReportTarget={onReportTarget}
          />

          <CloudMessageComposer
            conversation={conversation}
            bots={bots}
            activeTopicTitle={activeTopicTitle}
            draft={draft}
            isFrozen={isFrozen}
            sending={sending}
            uploading={uploading}
            replyTo={replyTo}
            pendingAttachments={pendingAttachments}
            mentionPickerOpen={mentionPickerOpen}
            onChangeDraft={(val) => {
              setDraft(val)
              if (conversation.kind === 'collab_group' && val.endsWith('@')) {
                setMentionPickerOpen(true)
              }
            }}
            onToggleMentionPicker={() => setMentionPickerOpen((prev) => !prev)}
            onInsertMention={handleInsertMention}
            onClearReplyTo={() => setReplyTo(null)}
            onPickImage={(file) => void handlePickImage(file)}
            onRemoveAttachment={(attachmentId) =>
              setPendingAttachments((prev) =>
                prev.filter((p) => p.ref.attachmentId !== attachmentId)
              )
            }
            onSend={() => void handleSend()}
          />
        </NativeChatMentionNamesContext.Provider>
      </div>
    </section>
  )
}
