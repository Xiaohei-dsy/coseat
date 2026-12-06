import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Reply } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { callBotRpc } from '@/lib/bot-hosts'
import { BotAvatar } from '@/components/bots/BotAvatar'
import type { NativeChatComposerHandle } from '@/components/native-chat/composer/native-chat-composer-types'
import {
  readNativeChatDraftCache,
  writeNativeChatDraftCache
} from '@/components/native-chat/drafts/native-chat-draft-views'
import { botGroupReplyDraft } from '../../../../shared/bots/bot-group-mentions'
import type { Bot } from '../../../../shared/bot-types'
import type {
  BotGroup,
  BotGroupMessage,
  BotGroupMessageReplyTo
} from '../../../../shared/bots/bot-group'
import { externalMemberKey } from '../../../../shared/external-agents/external-agent-types'
import { NativeChatCopyButton } from '@/components/native-chat/messages/actions/NativeChatCopyButton'
import { ExternalAgentAvatar } from '../external-bots/ExternalAgentAvatar'
import type { NativeChatTranscriptSlot } from '@/components/native-chat/conversation/slots/native-chat-transcript-slots'
import { formatAgentPlatformLabel, ImMessageBubble, type ImMessageQuote } from './ImMessageBubble'
import { ImMentionStagesStatusLine, ImSmartRouteStatusLine } from './ImMentionStagesStatusLine'
import { ImReactionPickerButton } from './ImReactionBar'
import { ImReadReceiptBadge, type ImReadParticipant } from './ImReadReceiptBadge'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'

/** Keep tool/reasoning/intermediate rows outside the answer bubble both while running and after settling. */
export function splitGroupTurnSlots(slots: readonly NativeChatTranscriptSlot[]): {
  activityRows: NativeChatTranscriptSlot[]
  answerRows: NativeChatTranscriptSlot[]
} {
  const activityRows: NativeChatTranscriptSlot[] = []
  const answerRows: NativeChatTranscriptSlot[] = []
  for (const slot of slots) {
    const isProseOnly =
      slot.kind === 'message' &&
      !slot.workRun &&
      slot.message.role === 'assistant' &&
      slot.message.blocks.every((block) => block.type === 'text' || block.type === 'image-ref') &&
      slot.message.blocks.some(
        (block) =>
          (block.type === 'text' && block.text.trim().length > 0) || block.type === 'image-ref'
      )
    ;(isProseOnly && (slot.endsResponse === true || !slot.continuesTurn)
      ? answerRows
      : activityRows
    ).push(slot)
  }
  return { activityRows, answerRows }
}

export function buildGroupQuoteExcerpt(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim()
  if (!compact) {
    return '[Attachment]'
  }
  return compact.length > 160 ? `${compact.slice(0, 159)}…` : compact
}

export function deriveParentMessageQuote(
  message: BotGroupMessage,
  ownerLabel: string,
  directExternal: boolean
): ImMessageQuote | null {
  if (directExternal) {
    return null
  }
  if (message.author.kind === 'owner' || message.requester?.id === 'system:stage-relay') {
    return {
      messageId: message.rootRequestId ?? message.id,
      authorName: ownerLabel,
      excerpt: buildGroupQuoteExcerpt(message.text)
    }
  }
  return {
    messageId: message.id,
    authorName: message.author.name,
    excerpt: buildGroupQuoteExcerpt(message.text)
  }
}

export function mergeMessageReadWatermarks(
  watermarks: Readonly<Record<string, number>> | undefined,
  messages: readonly BotGroupMessage[]
): Record<string, number> {
  const merged: Record<string, number> = { ...watermarks }
  for (const message of messages) {
    for (const turn of message.turns) {
      if (!turn.error && !turn.revoked) {
        const key = `local:${turn.botId}`
        if ((merged[key] ?? 0) < message.sequence) {
          merged[key] = message.sequence
        }
      }
    }
    for (const ask of message.externalAsks ?? []) {
      if (ask.reply || ask.state === 'sent') {
        const key = externalMemberKey(ask.externalAgentId)
        if ((merged[key] ?? 0) < message.sequence) {
          merged[key] = message.sequence
        }
      }
    }
  }
  return merged
}

export function useGroupReadParticipants(
  group: BotGroup | undefined,
  bots: readonly Bot[]
): ImReadParticipant[] {
  const t = useTranslate()
  return useMemo<ImReadParticipant[]>(() => {
    if (!group) {
      return []
    }
    const list: ImReadParticipant[] = [
      {
        key: 'owner',
        name: t('imShell.owner.displayName', 'You'),
        role: 'owner',
        badge: t('imShell.badge.you', 'You'),
        avatarNode: (
          <span className="flex size-4 items-center justify-center rounded-full border border-border/70 bg-muted text-2xs font-semibold text-foreground">
            {t('imShell.owner.initial', 'Y')}
          </span>
        )
      }
    ]
    for (const member of group.members) {
      const bot = bots.find((entry) => entry.id === member.botId && entry.hostId === group.hostId)
      if (!bot) {
        continue
      }
      list.push({
        key: `local:${bot.id}`,
        name: bot.name,
        role: 'native',
        badge: t('imShell.badge.localAgentType', 'Local · {{type}}', {
          type: formatAgentPlatformLabel(bot.agent)
        }),
        statusText: bot.paused
          ? t('imShell.status.paused', 'Paused')
          : t('imShell.status.ready', 'Ready'),
        avatarNode: <BotAvatar bot={bot} className="size-4 shrink-0 rounded-full text-2xs" />
      })
    }
    for (const member of group.externalMembers ?? []) {
      list.push({
        key: externalMemberKey(member.externalAgentId),
        name: member.name,
        role: 'external',
        badge: t('imShell.badge.externalAgentType', 'External · {{type}}', {
          type: formatAgentPlatformLabel(member.platform)
        }),
        statusText: member.checkinEveryMinutes
          ? t('imShell.external.cadenceEvery', 'Every {{minutes}} min', {
              minutes: member.checkinEveryMinutes
            })
          : t('imShell.status.ready', 'Ready'),
        joinedAfter: member.joinedAfter,
        avatarNode: (
          <ExternalAgentAvatar
            platform={member.platform}
            avatar={member.avatar}
            iconSize={10}
            className="size-4"
          />
        )
      })
    }
    return list
  }, [bots, group, t])
}

export function useGroupQuoteAndReadControls({
  roomId,
  threadId,
  group,
  bots,
  directExternal,
  isVisible,
  latestSequence,
  composerRef,
  surfaceRootRef
}: {
  roomId: string
  threadId: string | undefined
  group: BotGroup | undefined
  bots: readonly Bot[]
  directExternal: boolean
  isVisible: boolean
  latestSequence: number
  composerRef: React.RefObject<NativeChatComposerHandle | null>
  surfaceRootRef: React.RefObject<HTMLElement | null>
}) {
  const [pendingReplyTo, setPendingReplyTo] = useState<BotGroupMessageReplyTo | null>(null)
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null)
  const lastMarkedSeqRef = useRef(0)

  useEffect(() => {
    lastMarkedSeqRef.current = 0
  }, [roomId])

  useEffect(() => {
    if (!group || !isVisible || latestSequence <= 0 || latestSequence <= lastMarkedSeqRef.current) {
      return
    }
    lastMarkedSeqRef.current = latestSequence
    void callBotRpc(group, 'bots.groups.markRead', {
      groupId: group.id,
      threadId,
      lastReadSequence: latestSequence
    }).catch(() => undefined)
  }, [group, isVisible, latestSequence, threadId])

  const replyWithQuote = useCallback(
    (quoteTarget: BotGroupMessageReplyTo) => {
      if (!group) {
        return
      }
      setPendingReplyTo(quoteTarget)
      if (quoteTarget.targetKey && !directExternal) {
        const scope = `bot-group:${roomId}`
        writeNativeChatDraftCache(
          scope,
          botGroupReplyDraft(quoteTarget.targetKey, readNativeChatDraftCache(scope), group, bots)
        )
      }
      composerRef.current?.focus()
    },
    [bots, composerRef, directExternal, group, roomId]
  )

  const scrollToMessage = useCallback(
    (messageId: string) => {
      const root = surfaceRootRef.current
      if (!root) {
        return
      }
      const target = root.querySelector<HTMLElement>(
        `[data-group-message-id="${CSS.escape(messageId)}"]`
      )
      if (!target) {
        return
      }
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setHighlightedMessageId(messageId)
      window.setTimeout(() => {
        setHighlightedMessageId((current) => (current === messageId ? null : current))
      }, 1500)
    },
    [surfaceRootRef]
  )

  const toggleReaction = useCallback(
    (targetId: string, emoji: string) => {
      if (!group) {
        return
      }
      void callBotRpc(group, 'bots.groups.toggleReaction', {
        groupId: group.id,
        threadId,
        targetId,
        emoji
      }).catch(() => undefined)
    },
    [group, threadId]
  )

  const clearReplyTo = useCallback(() => setPendingReplyTo(null), [])
  return {
    pendingReplyTo,
    highlightedMessageId,
    replyWithQuote,
    scrollToMessage,
    toggleReaction,
    clearReplyTo
  }
}

export function ImGroupOwnerMessageBubble({
  message,
  highlighted,
  participants,
  watermarks,
  hideReadReceipt = false,
  reactions,
  onToggleReaction,
  onQuoteClick,
  onReply,
  children
}: {
  message: BotGroupMessage
  highlighted: boolean
  participants: readonly ImReadParticipant[]
  watermarks: Readonly<Record<string, number>>
  hideReadReceipt?: boolean
  reactions?: readonly BotGroupReactionSummary[]
  onToggleReaction?: (emoji: string) => void
  onQuoteClick: (messageId: string) => void
  onReply: (replyTo: BotGroupMessageReplyTo) => void
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const ownerName = t('imShell.owner.displayName', 'You')
  return (
    <div className="space-y-1">
      <ImMessageBubble
        tone="owner"
        timestamp={message.createdAt}
        quote={message.replyTo ?? null}
        onQuoteClick={onQuoteClick}
        highlighted={highlighted}
        reactions={reactions}
        onToggleReaction={onToggleReaction}
        readReceipt={
          hideReadReceipt ? null : (
            <ImReadReceiptBadge
              sequence={message.sequence}
              senderKey="owner"
              participants={participants}
              watermarks={watermarks}
            />
          )
        }
        hoverActions={
          <>
            {onToggleReaction ? <ImReactionPickerButton onSelect={onToggleReaction} /> : null}
            {message.text.trim().length > 0 ? <NativeChatCopyButton text={message.text} /> : null}
            <button
              type="button"
              onClick={() =>
                onReply({
                  messageId: message.id,
                  authorName: ownerName,
                  excerpt: buildGroupQuoteExcerpt(message.text)
                })
              }
              aria-label={t('imShell.reply.action', 'Reply')}
              title={t('imShell.reply.action', 'Reply')}
              className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Reply className="size-3.5" />
            </button>
          </>
        }
      >
        {children}
      </ImMessageBubble>
      {message.mentionStages && message.mentionStages.stages.length >= 2 ? (
        <ImMentionStagesStatusLine mentionStages={message.mentionStages} />
      ) : message.smartRoute ? (
        <ImSmartRouteStatusLine route={message.smartRoute} />
      ) : null}
    </div>
  )
}

export function extractTurnCopyAndExcerpt(
  answer: string | null | undefined,
  messages: readonly { blocks: readonly { type: string; text?: string }[] }[]
): { fullCopyText: string; replyExcerpt: string } {
  const fullCopyText = (
    answer ??
    messages
      .flatMap((msg) => msg.blocks)
      .filter(
        (block): block is { type: 'text'; text: string } =>
          block.type === 'text' && typeof block.text === 'string'
      )
      .map((block) => block.text)
      .join('\n\n')
  ).trim()
  const compact = fullCopyText.replace(/\s+/g, ' ').trim()
  return {
    fullCopyText,
    replyExcerpt: compact.length > 160 ? `${compact.slice(0, 159)}…` : compact
  }
}
