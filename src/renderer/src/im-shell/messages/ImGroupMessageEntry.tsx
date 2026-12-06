import React from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { BotGroupPeerRequestLine } from '@/components/bots/BotGroupPeerRequestLine'
import { BotGroupRemoteAsk } from '@/components/bots/BotGroupRemoteAsk'
import type { BotGroupSession } from '@/components/bots/BotGroupSessionReader'
import type { BotGroupTranscriptRows } from '@/components/bots/bot-group-transcript-rows'
import type { useBotGroupFileContexts } from '@/components/bots/BotGroupTranscriptOwner'
import { BotGroupTurn } from '@/components/bots/BotGroupTurn'
import type { BotGroupRoomLinks } from '@/components/bots/use-bot-group-room-links'
import { NativeChatMarkdown } from '@/components/native-chat/markdown/NativeChatMarkdown'
import { NativeChatImageAttachments } from '@/components/native-chat/media/images/NativeChatImageAttachments'
import type { MessageRow } from '@/components/native-chat/messages/rows/NativeChatMessageRow'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { BotGroupMessage, BotGroupMessageReplyTo } from '../../../../shared/bots/bot-group'
import type {
  BotGroupReactionSummary,
  BotGroupTranscript
} from '../../../../shared/bots/bot-group-transcript'
import {
  externalMemberKey,
  type BotGroupExternalMember
} from '../../../../shared/external-agents/external-agent-types'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { BotGroupExternalAskCard } from '../external-bots/BotGroupExternalAskCard'
import {
  ExternalDirectCreatedDivider,
  ExternalDirectEmptyState,
  GroupEmptyState
} from '../external-bots/ExternalDirectChatParts'
import { deriveParentMessageQuote, ImGroupOwnerMessageBubble } from './ImGroupMessageParts'
import { ImReadReceiptBadge, type ImReadParticipant } from './ImReadReceiptBadge'

const EMPTY_REACTIONS: Record<string, BotGroupReactionSummary[]> = {}

export function ImGroupMessageEntry({
  message,
  hostId,
  tabId,
  isVisible,
  directExternal,
  ownerRow,
  highlighted,
  participants,
  watermarks,
  reactionsByTarget,
  onToggleReaction,
  fileContexts,
  roomLinks,
  roomRows,
  sessions,
  roomRuntimeContext,
  onStop,
  onReply,
  onReplyQuote,
  onQuoteClick,
  scrollMessageToTop
}: {
  message: BotGroupMessage
  hostId: ExecutionHostId
  tabId: string
  isVisible: boolean
  directExternal: boolean
  ownerRow: NativeChatMessage | undefined
  highlighted: boolean
  participants: readonly ImReadParticipant[]
  watermarks: Readonly<Record<string, number>>
  reactionsByTarget: Readonly<Record<string, BotGroupReactionSummary[]>>
  onToggleReaction: (targetId: string, emoji: string) => void
  fileContexts: ReturnType<typeof useBotGroupFileContexts>
  roomLinks: BotGroupRoomLinks
  roomRows: BotGroupTranscriptRows
  sessions: ReadonlyMap<string, BotGroupSession>
  roomRuntimeContext: React.ComponentProps<typeof MessageRow>['runtimeContext']
  onStop: (botId?: string) => void
  onReply: (botId: string) => void
  onReplyQuote: (replyTo: BotGroupMessageReplyTo) => void
  onQuoteClick: (messageId: string) => void
  scrollMessageToTop: (element: HTMLElement) => void
}): React.JSX.Element {
  const t = useTranslate()
  const parentQuote = deriveParentMessageQuote(
    message,
    t('imShell.owner.displayName', 'You'),
    directExternal
  )
  return (
    <div data-group-message-id={message.id} className="space-y-4">
      {ownerRow ? (
        <ImGroupOwnerMessageBubble
          message={message}
          highlighted={highlighted}
          participants={participants}
          watermarks={watermarks}
          hideReadReceipt={directExternal}
          reactions={reactionsByTarget[message.id]}
          onToggleReaction={(emoji) => onToggleReaction(message.id, emoji)}
          onQuoteClick={onQuoteClick}
          onReply={onReplyQuote}
        >
          <NativeChatImageAttachments
            blocks={ownerRow.blocks}
            runtimeContext={roomRuntimeContext}
            enablePreview={roomRuntimeContext !== undefined}
          />
          {message.text.trim().length > 0 ? (
            <NativeChatMarkdown content={message.text} variant="document" linkifyFilePaths />
          ) : null}
        </ImGroupOwnerMessageBubble>
      ) : message.requester?.id === 'system:stage-relay' ? null : (
        <BotGroupPeerRequestLine message={message} />
      )}
      {message.turns.map((turn) => (
        <BotGroupTurn
          key={turn.operationId}
          hostId={hostId}
          turn={turn}
          parentMessageId={message.id}
          quote={parentQuote}
          onQuoteClick={onQuoteClick}
          readReceipt={
            <ImReadReceiptBadge
              sequence={message.sequence}
              senderKey={`local:${turn.botId}`}
              participants={participants}
              watermarks={watermarks}
            />
          }
          reactions={reactionsByTarget[turn.operationId]}
          onToggleReaction={(emoji) => onToggleReaction(turn.operationId, emoji)}
          tabId={tabId}
          isVisible={isVisible}
          files={fileContexts.get(turn.botId) ?? null}
          roomLinks={roomLinks}
          roomRows={roomRows}
          session={sessions.get(turn.sessionId)}
          onStop={onStop}
          onReply={onReply}
          onReplyQuote={onReplyQuote}
          scrollMessageToTop={scrollMessageToTop}
        />
      ))}
      {message.remoteAsks?.map((ask) => (
        <BotGroupRemoteAsk key={ask.requestId} ask={ask} />
      ))}
      {message.externalAsks?.map((ask) => (
        <BotGroupExternalAskCard
          key={ask.requestId}
          ask={ask}
          groupId={message.groupId}
          parentMessageId={message.id}
          quote={parentQuote}
          onQuoteClick={onQuoteClick}
          onReply={onReplyQuote}
          onStop={onStop}
          readReceipt={
            directExternal ? null : (
              <ImReadReceiptBadge
                sequence={message.sequence}
                senderKey={externalMemberKey(ask.externalAgentId)}
                participants={participants}
                watermarks={watermarks}
              />
            )
          }
          reactions={reactionsByTarget[ask.requestId]}
          onToggleReaction={(emoji) => onToggleReaction(ask.requestId, emoji)}
        />
      ))}
    </div>
  )
}

export function ImGroupTranscriptBody({
  data,
  groupName,
  messages,
  directExternal,
  loadEarlier,
  tabId,
  isVisible,
  ownerRows,
  highlightedMessageId,
  participants,
  watermarks,
  onToggleReaction,
  fileContexts,
  roomLinks,
  roomRows,
  sessions,
  roomRuntimeContext,
  onStop,
  onReply,
  onReplyQuote,
  onQuoteClick,
  scrollMessageToTop
}: {
  data: BotGroupTranscript | null
  groupName: string | undefined
  messages: readonly BotGroupMessage[]
  directExternal: BotGroupExternalMember | null
  loadEarlier: () => void
  tabId: string
  isVisible: boolean
  ownerRows: ReadonlyMap<string, NativeChatMessage>
  highlightedMessageId: string | null
  participants: readonly ImReadParticipant[]
  watermarks: Readonly<Record<string, number>>
  onToggleReaction: (targetId: string, emoji: string) => void
  fileContexts: ReturnType<typeof useBotGroupFileContexts>
  roomLinks: BotGroupRoomLinks
  roomRows: BotGroupTranscriptRows
  sessions: ReadonlyMap<string, BotGroupSession>
  roomRuntimeContext: React.ComponentProps<typeof MessageRow>['runtimeContext']
  onStop: (botId?: string) => void
  onReply: (botId: string) => void
  onReplyQuote: (quote: BotGroupMessageReplyTo) => void
  onQuoteClick: (messageId: string) => void
  scrollMessageToTop: (element: HTMLElement) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      {data?.hasEarlier ? (
        <Button variant="ghost" size="sm" onClick={loadEarlier}>
          {t('bots.groups.loadEarlierMessages', 'Load earlier messages')}
        </Button>
      ) : directExternal && data ? (
        <ExternalDirectCreatedDivider member={directExternal} />
      ) : null}
      {!data ? (
        <p className="text-sm text-chat-foreground-faint">
          {directExternal
            ? t('imShell.stage.openingChat', 'Opening chat with {{name}}…', {
                name: directExternal.name
              })
            : t('bots.groups.loadingGroup', 'Loading group…')}
        </p>
      ) : messages.length === 0 ? (
        <div className="py-12 text-center">
          {directExternal ? (
            <ExternalDirectEmptyState member={directExternal} />
          ) : (
            <GroupEmptyState name={groupName} />
          )}
        </div>
      ) : (
        messages.map((message) => (
          <ImGroupMessageEntry
            key={message.id}
            message={message}
            hostId={data.group.hostId}
            tabId={tabId}
            isVisible={isVisible}
            directExternal={Boolean(directExternal)}
            ownerRow={ownerRows.get(message.id)}
            highlighted={highlightedMessageId === message.id}
            participants={participants}
            watermarks={watermarks}
            reactionsByTarget={data.reactions ?? EMPTY_REACTIONS}
            onToggleReaction={onToggleReaction}
            fileContexts={fileContexts}
            roomLinks={roomLinks}
            roomRows={roomRows}
            sessions={sessions}
            roomRuntimeContext={roomRuntimeContext}
            onStop={onStop}
            onReply={onReply}
            onReplyQuote={onReplyQuote}
            onQuoteClick={onQuoteClick}
            scrollMessageToTop={scrollMessageToTop}
          />
        ))
      )}
    </>
  )
}
