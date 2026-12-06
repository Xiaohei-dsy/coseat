import React from 'react'
import { LoaderCircle, Reply, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatMarkdown } from '@/components/native-chat/markdown/NativeChatMarkdown'
import { NativeChatCopyButton } from '@/components/native-chat/messages/actions/NativeChatCopyButton'
import type { BotGroupMessageReplyTo } from '../../../../shared/bots/bot-group'
import {
  externalMemberKey,
  type BotGroupExternalAsk
} from '../../../../shared/external-agents/external-agent-types'
import {
  formatAgentPlatformLabel,
  ImMessageBubble,
  type ImMessageQuote
} from '../messages/ImMessageBubble'
import { ImReactionPickerButton } from '../messages/ImReactionBar'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'
import { ExternalAgentAvatar } from './ExternalAgentAvatar'
import { formatExternalAskWaitingCopy } from './external-agent-presence'
import { useExternalBots } from './use-external-bots'
import { ImRemoteChangesetList } from '../group-workspace/ImRemoteChangesetCard'

function buildExcerpt(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim()
  return compact.length > 160 ? `${compact.slice(0, 159)}…` : compact
}

export function BotGroupExternalAskCard({
  ask,
  groupId,
  parentMessageId,
  quote,
  onQuoteClick,
  onReply,
  onStop,
  readReceipt,
  reactions,
  onToggleReaction
}: {
  ask: BotGroupExternalAsk
  groupId?: string
  parentMessageId?: string
  quote?: ImMessageQuote | null
  onQuoteClick?: (messageId: string) => void
  onReply?: (replyTo: BotGroupMessageReplyTo) => void
  onStop?: (memberKey: string) => void
  readReceipt?: React.ReactNode
  reactions?: readonly BotGroupReactionSummary[]
  onToggleReaction?: (emoji: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { agents } = useExternalBots()
  const liveAgent = agents.find((agent) => agent.id === ask.externalAgentId) ?? null
  const isThinking = !ask.reply && !ask.stopped && ask.thinkingUntil !== undefined
  const isWaiting = !ask.reply && !ask.stopped && ask.state !== 'failed'
  const waitingCopy = formatExternalAskWaitingCopy(t, liveAgent)

  const statusText = ask.reply
    ? null
    : ask.stopped
      ? t('imShell.external.askStopped', 'Stopped')
      : ask.state === 'failed'
        ? (ask.error ?? t('imShell.external.askFailed', 'Delivery failed'))
        : isThinking
          ? t('imShell.external.askThinking', 'Thinking…')
          : waitingCopy

  const replyText = ask.reply?.text ?? ''

  return (
    <section data-group-external-ask={ask.requestId} data-external-agent={ask.externalAgentId}>
      <ImMessageBubble
        tone="assistant"
        avatar={
          <ExternalAgentAvatar
            platform={ask.platform}
            avatar={ask.avatar}
            iconSize={11}
            className="size-5"
          />
        }
        senderName={ask.name}
        senderBadge={t('imShell.badge.externalAgentType', 'External · {{type}}', {
          type: formatAgentPlatformLabel(ask.platform)
        })}
        timestamp={ask.reply?.at ?? null}
        headerExtra={
          statusText || (isWaiting && onStop) ? (
            <span className="flex items-center gap-1.5">
              {statusText ? (
                <>
                  {isThinking || isWaiting ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3 shrink-0 animate-spin text-chat-foreground-faint motion-reduce:animate-none"
                    />
                  ) : null}
                  <span
                    role="status"
                    title={statusText}
                    className={
                      ask.state === 'failed'
                        ? 'max-w-[200px] truncate text-xs text-chat-warning'
                        : 'max-w-[200px] truncate text-xs text-chat-foreground-faint'
                    }
                  >
                    {statusText}
                  </span>
                </>
              ) : null}
              {isWaiting && onStop ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('bots.groups.stopValue', 'Stop {{value0}}', {
                    value0: ask.name
                  })}
                  onClick={() => onStop(externalMemberKey(ask.externalAgentId))}
                >
                  <Square className="size-3" />
                </Button>
              ) : null}
            </span>
          ) : null
        }
        quote={quote}
        onQuoteClick={onQuoteClick}
        readReceipt={ask.reply ? readReceipt : null}
        reactions={reactions}
        onToggleReaction={onToggleReaction}
        hoverActions={
          replyText ? (
            <>
              {onToggleReaction ? <ImReactionPickerButton onSelect={onToggleReaction} /> : null}
              <NativeChatCopyButton text={replyText} />
              {onReply ? (
                <button
                  type="button"
                  onClick={() =>
                    onReply({
                      messageId: parentMessageId ?? ask.requestId,
                      authorName: ask.name,
                      excerpt: buildExcerpt(replyText),
                      targetKey: externalMemberKey(ask.externalAgentId)
                    })
                  }
                  aria-label={t('bots.groups.replyToValue', 'Reply to {{value0}}', {
                    value0: ask.name
                  })}
                  title={t('imShell.reply.action', 'Reply')}
                  className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Reply className="size-3.5" />
                </button>
              ) : null}
            </>
          ) : null
        }
      >
        {replyText ? (
          <NativeChatMarkdown content={replyText} variant="document" />
        ) : (
          <p className="text-xs text-chat-foreground-faint">{statusText ?? waitingCopy}</p>
        )}
        {groupId ? (
          <ImRemoteChangesetList
            groupId={groupId}
            requestId={ask.requestId}
            refreshKey={`${ask.reply?.at ?? ''}:${ask.thinkingUntil ?? ''}:${ask.stopped ? '1' : '0'}`}
          />
        ) : null}
      </ImMessageBubble>
    </section>
  )
}
