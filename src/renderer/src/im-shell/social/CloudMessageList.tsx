import React, { useCallback, useRef, useState } from 'react'
import { Flag, Loader2, Reply } from 'lucide-react'
import { NATIVE_CHAT_TRANSCRIPT_COLUMN_CLASS } from '@/components/native-chat/appearance/native-chat-appearance-style'
import { NativeChatMarkdown } from '@/components/native-chat/markdown/NativeChatMarkdown'
import { NativeChatCopyButton } from '@/components/native-chat/messages/actions/NativeChatCopyButton'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import { rewriteBrandCopy } from '../../../../shared/branding/coseat-brand'
import type { BotGroupMessage } from '../../../../shared/bots/bot-group'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'
import type {
  CoseatAssistantLiveActivity,
  CoseatSocialConversation,
  CoseatSocialConversationMember,
  CoseatSocialMessage
} from '../../../../shared/external-agents/coseat-social-types'
import { ImUserAvatar } from '../ImUserAvatar'
import { ImMessageBubble, type ImMessageQuote } from '../messages/ImMessageBubble'
import { ImReactionPickerButton } from '../messages/ImReactionBar'
import { CloudAssistantAvatar } from './CloudAssistantAvatar'
import { CloudAttachmentCard } from './CloudAttachmentCard'
import { CloudDelegationAttributionBadge, CloudDelegationCard } from './CloudDelegationCard'
import type { ReportAbuseTarget } from './ReportAbuseDialog'

export { CloudPendingApprovalsBanner } from './CloudPendingApprovalsBanner'

const HOVER_ACTION_BTN_CLASS =
  'flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function toBubbleReactions(
  reactions: readonly { emoji: string; userIds: string[] }[] | undefined,
  meId: string | null
): BotGroupReactionSummary[] {
  if (!reactions || reactions.length === 0) {
    return []
  }
  return reactions.map((r) => ({
    emoji: r.emoji,
    count: r.userIds.length,
    reactedByMe: Boolean(meId && r.userIds.includes(meId))
  }))
}

function buildQuoteExcerpt(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim()
  if (!compact) {
    return '[Attachment]'
  }
  return compact.length > 160 ? `${compact.slice(0, 159)}…` : compact
}

export function CloudMessageList({
  conversation,
  meId,
  bots,
  messages,
  localLegacyMessages,
  memberById,
  messageById,
  activities,
  bottomRef,
  onGetAttachment,
  onQuoteMessage,
  onToggleReaction,
  onCancelDelegation,
  onReportTarget
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  bots: readonly Bot[]
  messages: readonly CoseatSocialMessage[]
  localLegacyMessages: readonly BotGroupMessage[]
  memberById: ReadonlyMap<string, CoseatSocialConversationMember>
  messageById: ReadonlyMap<string, CoseatSocialMessage>
  activities: readonly CoseatAssistantLiveActivity[]
  bottomRef: React.RefObject<HTMLDivElement | null>
  onGetAttachment: (attachmentId: string) => Promise<{ dataUrl: string; mimeType: string }>
  onQuoteMessage: (msg: CoseatSocialMessage) => void
  onToggleReaction: (messageId: string, emoji: string) => void
  onCancelDelegation: (conversationId: string, delegationId: string) => Promise<unknown>
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const t = useTranslate()
  const listRef = useRef<HTMLDivElement | null>(null)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)

  const resolveAuthorName = useCallback(
    (msg: CoseatSocialMessage): string => {
      if (msg.senderType === 'assistant') {
        return msg.assistantSnapshot?.displayName ?? 'Assistant'
      }
      if (msg.senderUserId === meId) {
        return t('imShell.owner.displayName', 'You')
      }
      return memberById.get(msg.senderUserId ?? '')?.user?.displayName ?? 'Member'
    },
    [meId, memberById, t]
  )

  const handleScrollToMessage = useCallback((messageId: string) => {
    const root = listRef.current
    if (!root) {
      return
    }
    const target = root.querySelector<HTMLElement>(
      `[data-cloud-message-id="${CSS.escape(messageId)}"]`
    )
    if (!target) {
      return
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedId(messageId)
    window.setTimeout(() => {
      setHighlightedId((current) => (current === messageId ? null : current))
    }, 1500)
  }, [])

  return (
    <div ref={listRef} className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-3 py-6 sm:px-4">
      <div className={NATIVE_CHAT_TRANSCRIPT_COLUMN_CLASS}>
        {conversation.upgradedFromLocalGroupId ? (
          <div className="space-y-4">
            {localLegacyMessages.map((legacy) => (
              <div key={legacy.id} className="space-y-4 opacity-80">
                <ImMessageBubble tone="owner" timestamp={legacy.createdAt}>
                  <NativeChatMarkdown content={legacy.text} variant="document" />
                </ImMessageBubble>
                {legacy.turns
                  .filter((turn) => Boolean(turn.reply))
                  .map((turn) => (
                    <ImMessageBubble
                      key={turn.operationId}
                      tone="assistant"
                      avatar={
                        <CloudAssistantAvatar
                          sourceKind="local"
                          localSourceId={turn.botId}
                          displayName={turn.botName}
                          avatarUrl={turn.avatar ?? null}
                          agentType={turn.agent}
                          bots={bots}
                        />
                      }
                      senderName={turn.botName}
                      senderBadge={t('imShell.social.localOnlyTag', 'Local history')}
                      timestamp={legacy.createdAt}
                    >
                      <NativeChatMarkdown content={turn.reply ?? ''} variant="document" />
                    </ImMessageBubble>
                  ))}
              </div>
            ))}
            <div className="flex items-center gap-3 py-2 text-2xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              <span className="shrink-0 rounded-full border border-border/70 bg-muted/40 px-3 py-0.5">
                {t(
                  'imShell.social.upgradeDivider',
                  'Local history above is visible only to you. New messages below sync to the collaborative group.'
                )}
              </span>
              <div className="h-px flex-1 bg-border" />
            </div>
          </div>
        ) : null}

        {messages.length === 0 && !conversation.upgradedFromLocalGroupId ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-muted-foreground">
            <p>
              {conversation.kind === 'dm'
                ? t('imShell.social.dmEmpty', 'Start a real-time 1:1 conversation.')
                : t(
                    'imShell.social.groupEmpty',
                    'Messages here sync in real time. Use @ to ask an assistant in the group.'
                  )}
            </p>
          </div>
        ) : null}

        {messages.map((msg) => {
          if (msg.senderType === 'system') {
            return (
              <div key={msg.id} className="flex justify-center py-1">
                <span className="max-w-[85%] rounded-full bg-muted/65 px-3 py-1 text-center text-2xs text-muted-foreground">
                  {rewriteBrandCopy(msg.contentMd)}
                </span>
              </div>
            )
          }

          const isAssistant = msg.senderType === 'assistant'
          const isMe = !isAssistant && msg.senderUserId === meId
          const senderMember = msg.senderUserId ? memberById.get(msg.senderUserId)?.user : null
          const senderName = isAssistant
            ? (msg.assistantSnapshot?.displayName ?? 'Assistant')
            : (senderMember?.displayName ?? 'Member')
          const senderBadge = isAssistant
            ? t('imShell.social.ownedBy', 'Owned by {{owner}}', {
                owner: msg.assistantSnapshot?.ownerDisplayName ?? 'Member'
              })
            : undefined
          const quotedMsg = msg.replyToMessageId ? messageById.get(msg.replyToMessageId) : null
          const quote: ImMessageQuote | null = quotedMsg
            ? {
                messageId: quotedMsg.id,
                authorName: resolveAuthorName(quotedMsg),
                excerpt: buildQuoteExcerpt(quotedMsg.contentMd)
              }
            : null
          const bubbleReactions = toBubbleReactions(msg.reactions, meId)

          const hoverActions = (
            <>
              <ImReactionPickerButton onSelect={(emoji) => onToggleReaction(msg.id, emoji)} />
              {msg.contentMd.trim().length > 0 ? (
                <NativeChatCopyButton text={msg.contentMd} />
              ) : null}
              <button
                type="button"
                onClick={() => onQuoteMessage(msg)}
                aria-label={t('imShell.social.quote', 'Quote')}
                title={t('imShell.social.quote', 'Quote')}
                className={HOVER_ACTION_BTN_CLASS}
              >
                <Reply className="size-3.5" />
              </button>
              {!isMe ? (
                <button
                  type="button"
                  onClick={() =>
                    onReportTarget({
                      targetType: 'message',
                      targetId: msg.id,
                      conversationId: conversation.id,
                      label: msg.contentMd.slice(0, 48) || 'Message'
                    })
                  }
                  aria-label={t('imShell.social.report', 'Report')}
                  title={t('imShell.social.report', 'Report')}
                  className={HOVER_ACTION_BTN_CLASS}
                >
                  <Flag className="size-3.5" />
                </button>
              ) : null}
            </>
          )

          const liveAssistant =
            isAssistant && msg.assistantId
              ? conversation.assistants.find((a) => a.id === msg.assistantId)
              : undefined
          const avatarNode = isMe ? undefined : isAssistant ? (
            <CloudAssistantAvatar
              sourceKind={liveAssistant?.sourceKind ?? msg.assistantSnapshot?.sourceKind ?? 'local'}
              localSourceId={liveAssistant?.localSourceId ?? null}
              displayName={senderName}
              avatarUrl={liveAssistant?.avatarUrl ?? msg.assistantSnapshot?.avatarUrl ?? null}
              agentType={liveAssistant?.agentType ?? msg.assistantSnapshot?.agentType ?? ''}
              bots={bots}
            />
          ) : (
            <ImUserAvatar
              displayName={senderName}
              avatarUrl={senderMember?.avatarUrl ?? null}
              size="sm"
              className="size-5 rounded-full text-[10px]"
            />
          )

          return (
            <div key={msg.id} data-cloud-message-id={msg.id}>
              <ImMessageBubble
                tone={isMe ? 'owner' : 'assistant'}
                avatar={avatarNode}
                senderName={isMe ? undefined : senderName}
                senderBadge={senderBadge}
                timestamp={Date.parse(msg.createdAt) || null}
                quote={quote}
                onQuoteClick={handleScrollToMessage}
                highlighted={highlightedId === msg.id}
                reactions={bubbleReactions}
                onToggleReaction={(emoji) => onToggleReaction(msg.id, emoji)}
                hoverActions={hoverActions}
                beforeBubble={
                  msg.incomingDelegation ? (
                    <CloudDelegationAttributionBadge
                      delegation={msg.incomingDelegation}
                      role={msg.delegationRole}
                      onJumpToMessage={handleScrollToMessage}
                    />
                  ) : undefined
                }
              >
                {msg.contentMd.trim().length > 0 ? (
                  <NativeChatMarkdown content={msg.contentMd} variant="document" />
                ) : null}
                {msg.attachments.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {msg.attachments.map((att) => (
                      <CloudAttachmentCard
                        key={att.attachmentId}
                        attachment={att}
                        onLoadAttachment={onGetAttachment}
                      />
                    ))}
                  </div>
                ) : null}
                {msg.outgoingDelegations && msg.outgoingDelegations.length > 0 ? (
                  <div className="space-y-1.5">
                    {msg.outgoingDelegations.map((del) => (
                      <CloudDelegationCard
                        key={del.id}
                        delegation={del}
                        meId={meId}
                        groupOwnerUserId={conversation.ownerUserId}
                        onJumpToMessage={handleScrollToMessage}
                        onCancelDelegation={onCancelDelegation}
                      />
                    ))}
                  </div>
                ) : null}
              </ImMessageBubble>
            </div>
          )
        })}

        {activities.map((act) => {
          const liveAsst = conversation.assistants.find((a) => a.id === act.assistantId)
          return (
            <ImMessageBubble
              key={`${act.conversationId}:${act.assistantId}`}
              tone="assistant"
              avatar={
                <CloudAssistantAvatar
                  sourceKind={liveAsst?.sourceKind ?? 'local'}
                  localSourceId={liveAsst?.localSourceId ?? null}
                  displayName={act.assistantName}
                  avatarUrl={liveAsst?.avatarUrl ?? null}
                  agentType={liveAsst?.agentType ?? ''}
                  bots={bots}
                />
              }
              senderName={act.assistantName}
              beforeBubble={
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {act.status === 'thinking' ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
                  ) : null}
                  <span>{rewriteBrandCopy(act.detail || act.status)}</span>
                </div>
              }
            >
              {act.streamText ? (
                <NativeChatMarkdown content={act.streamText} variant="document" />
              ) : null}
            </ImMessageBubble>
          )
        })}

        <div ref={bottomRef} />
      </div>
    </div>
  )
}
