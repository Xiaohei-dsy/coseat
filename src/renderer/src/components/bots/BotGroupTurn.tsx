import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { useTranslate } from '@/i18n/use-translate'
import { memo, useCallback, useMemo, useState } from 'react'
import { createNativeChatMessageListProjection } from '../native-chat/conversation/projection/native-chat-message-list-projection'
import { Reply, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NativeChatWorkingStatus } from '../native-chat/conversation/turns/NativeChatWorkingStatus'
import { NativeChatCopyButton } from '../native-chat/messages/actions/NativeChatCopyButton'
import type { NativeChatTranscriptRowContext } from '../native-chat/messages/rows/NativeChatTranscriptRow'
import { NativeChatTranscriptRowStack } from '../native-chat/viewport/virtualization/NativeChatTranscriptItems'
import { desktopStructuredTranscript } from '../native-chat/conversation/projection/structured-agent-session-message-projection'
import { buildNativeChatTranscriptSlots } from '../native-chat/conversation/slots/native-chat-transcript-slots'
import { useNativeChatSubagentScope } from '../native-chat/subagents/use-native-chat-subagent-scope'
import * as subagentNav from '../native-chat/subagents/native-chat-open-subagent'
import { useBots } from '@/lib/bot-catalog'
import { BotAvatar } from './BotAvatar'
import {
  type BotGroupMessage,
  type BotGroupMessageReplyTo,
  type BotGroupTurn as Turn,
  withBotGroupTurnAnswer
} from '../../../../shared/bots/bot-group'
import {
  formatAgentPlatformLabel,
  ImMessageBubble,
  type ImMessageQuote
} from '@/im-shell/messages/ImMessageBubble'
import { ImReactionPickerButton } from '@/im-shell/messages/ImReactionBar'
import {
  extractTurnCopyAndExcerpt,
  splitGroupTurnSlots
} from '@/im-shell/messages/ImGroupMessageParts'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'
import type { BotGroupSession } from './BotGroupSessionReader'
import type { NativeChatTurnStatus } from '../../../../shared/native-chat/transcript/turns/native-chat-turn-status'

import { BotGroupTranscriptOwner, type useBotGroupFileContexts } from './BotGroupTranscriptOwner'
import {
  useNativeChatExplicitFileOpener,
  useNativeChatFileLinkClick
} from '../native-chat/links/actions/use-native-chat-file-link-click'
import { useRecheckNativeChatFileLinksWhenSettled } from '../native-chat/links/actions/use-native-chat-file-link-existence'
import { NativeChatLinkProviders } from '../native-chat/links/actions/NativeChatLinkProviders'
import { NativeChatBotAnswerContext } from '../native-chat/messages/rows/native-chat-bot-answer-context'
import type { CommentMarkdownLinkClickHandler } from '@/components/comment-markdown/comment-markdown-element-renderers'
import { routeNativeChatHref } from '../../../../shared/native-chat/file-access/native-chat-href-routing'
import type { BotGroupRoomLinks } from './use-bot-group-room-links'
import { type BotGroupTranscriptRows, useBotGroupTranscriptRows } from './bot-group-transcript-rows'
import { botCodedText } from '../../../../shared/bots/bot-failure-copy'
import { isQuietBotGroupWake } from '../../../../shared/bots/bot-group-quiet-wake'
import { BotGroupPeerRequestLine } from './BotGroupPeerRequestLine'
const noItems: never[] = []
export const BotGroupTurn = memo(function BotGroupTurn({
  hostId,
  turn,
  line,
  detached,
  session,
  onStop,
  onReply,
  onReplyQuote,
  parentMessageId,
  quote,
  onQuoteClick,
  readReceipt,
  reactions,
  onToggleReaction,
  scrollMessageToTop,
  files,
  roomLinks,
  roomRows,
  tabId,
  isVisible
}: {
  /** The group's host, which runs its members. */
  hostId: ExecutionHostId
  turn: Turn
  line?: BotGroupMessage
  detached?: true
  files: ReturnType<typeof useBotGroupFileContexts> extends Map<string, infer Context>
    ? Context | null
    : never
  roomLinks: BotGroupRoomLinks
  roomRows: BotGroupTranscriptRows
  tabId: string
  isVisible: boolean
  session?: BotGroupSession
  onStop: (botId: string) => void
  onReply: (botId: string) => void
  onReplyQuote?: (replyTo: BotGroupMessageReplyTo) => void
  parentMessageId?: string
  quote?: ImMessageQuote | null
  onQuoteClick?: (messageId: string) => void
  readReceipt?: React.ReactNode
  reactions?: readonly BotGroupReactionSummary[]
  onToggleReaction?: (emoji: string) => void
  scrollMessageToTop: (element: HTMLElement) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const [expanded, setExpanded] = useState(false)
  const liveBot = useBots().find((entry) => entry.id === turn.botId && entry.hostId === hostId)
  const bot = liveBot ?? {
    hostId,
    id: turn.botId,
    name: turn.botName,
    avatar: turn.avatar,
    avatarColor: turn.avatarColor,
    avatarOutfit: turn.avatarOutfit
  }
  const submissions = session?.submissions ?? noItems
  const readTurn = session?.groupTurnItems
  const items = useMemo(
    () => turn.frozenItems ?? readTurn?.(turn.operationId, turn.workerDispatchIds) ?? noItems,
    [turn.frozenItems, turn.operationId, turn.workerDispatchIds, readTurn]
  )
  const canHide = Boolean(line || detached)
  const quiet = useMemo(
    () => canHide && isQuietBotGroupWake(turn, items, detached),
    [canHide, turn, items, detached]
  )
  const canonical = items.find((item) => item.body.kind === 'turn')
  const lifecycle = canonical?.body.kind === 'turn' ? canonical.body : null
  const submission = submissions.find(
    (item) => item.clientMessageId === turn.operationId || item.queuedMessageId === turn.operationId
  )
  const queued = session?.queuedMessages.holds(turn.operationId)
  const finished = turn.reply != null
  const working = !finished && !turn.revoked && lifecycle?.state === 'running'
  const rejection =
    (turn.error === undefined ? null : botCodedText(turn.error, turn.failure, t)) ??
    (submission?.dispatchState === 'rejected' ? submission.reason : null)
  const status = useMemo<NativeChatTurnStatus>(
    () => ({
      thinking: false,
      startedAt: lifecycle?.startedAt ?? null,
      workedSeconds:
        lifecycle && lifecycle.state !== 'running'
          ? (lifecycle.durationMs ??
              (lifecycle.completedAt !== undefined && lifecycle.startedAt !== undefined
                ? lifecycle.completedAt - lifecycle.startedAt
                : 0)) / 1000
          : null,
      verdict: lifecycle?.outcome
    }),
    [lifecycle]
  )
  const projection = useMemo(() => desktopStructuredTranscript.transcript(items), [items])
  const project = useMemo(() => createNativeChatMessageListProjection(), [])
  const projected = useMemo(
    () => project(projection.messages, { items, submissions }),
    [project, projection.messages, items, submissions]
  )
  const messages = useMemo(
    () =>
      withBotGroupTurnAnswer(
        projected.conversation.filter((message) => message.role !== 'user'),
        { operationId: turn.operationId, answer: turn.answer, reply: turn.reply }
      ),
    [projected.conversation, turn.operationId, turn.answer, turn.reply]
  )
  useBotGroupTranscriptRows(roomRows, turn.operationId, quiet ? noItems : messages)
  // Each room turn opens its subagents in place, as a chat pane does, keyed to this turn.
  const subagentKey = `bot-group-turn:${turn.operationId}`
  const openId = subagentNav.useNativeChatOpenSubagent(subagentKey)?.agentId ?? null
  const subagentView = useMemo<subagentNav.NativeChatSubagentView>(
    () => ({
      agentId: openId,
      open: (agentId) => subagentNav.openNativeChatSubagent(subagentKey, agentId),
      noteParent: (parentId) =>
        openId === null
          ? undefined
          : subagentNav.noteNativeChatSubagentParent(subagentKey, openId, parentId)
    }),
    [openId, subagentKey]
  )
  const scope = useNativeChatSubagentScope({
    view: subagentView,
    conversation: messages,
    subagentRows: projected.subagentRows,
    roster: session?.subagentRoster,
    journalItems: items,
    journalSubmissions: submissions,
    latestTurn: undefined,
    isWorking: working
  })
  const subagentOpen = scope.agentId !== null
  const scopeMessages = scope.messages
  const subagentHeads = scope.heads
  const expandedKeys = useMemo(
    () => (expanded ? new Set([turn.operationId]) : new Set<string>()),
    [expanded, turn.operationId]
  )
  const slots = useMemo(
    () =>
      buildNativeChatTranscriptSlots({
        messages: scopeMessages,
        // A subagent's own rows sit in no turn of the room's.
        turnKeys: scopeMessages.map(() => (subagentOpen ? undefined : turn.operationId)),
        liveTurnKey: working && !subagentOpen ? turn.operationId : undefined,
        receipts: projection.receipts,
        turnStatuses: {
          active: working && !subagentOpen ? status : null,
          completedByTurn: working || subagentOpen ? {} : { [turn.operationId]: status }
        },
        expandedTurnKeys: expandedKeys,
        turnDiffs: new Map(),
        isWorking: scope.working,
        lifecycleWorking: scope.working,
        subagentHeads,
        botAnswers: true
      }),
    [
      scopeMessages,
      subagentOpen,
      turn.operationId,
      working,
      projection.receipts,
      status,
      expandedKeys,
      scope.working,
      subagentHeads
    ]
  )
  // The turn's own header line draws its status; drop non-drawing anchor slots so collapsed turns leave no gap.
  const rows = useMemo(
    () =>
      slots
        .filter((slot) => slot.kind !== 'message' || slot.drawsMessage)
        .map((slot) => (slot.kind === 'message' ? { ...slot, status: undefined } : slot)),
    [slots]
  )
  const { activityRows, answerRows } = useMemo(() => splitGroupTurnSlots(rows), [rows])
  useRecheckNativeChatFileLinksWhenSettled(files?.existence ?? null, working)
  const openFileLink = useNativeChatFileLinkClick(
    files?.fileLinkContext ?? null,
    roomLinks.request,
    roomLinks.rootRef
  )
  const openFile = useNativeChatExplicitFileOpener(files?.fileLinkContext ?? null)
  // A member's file paths resolve in its own folder; web links open from the room's tab.
  const onLinkClick = useCallback<CommentMarkdownLinkClickHandler>(
    (event, href) =>
      (routeNativeChatHref(href).kind === 'file' ? openFileLink : roomLinks.onLinkClick)?.(
        event,
        href
      ),
    [openFileLink, roomLinks.onLinkClick]
  )
  const context: NativeChatTranscriptRowContext = {
    runtimeContext: files?.runtimeContext,
    expandSignal: false,
    revealedDiff: null,
    taskListPredecessors: new Map(),
    expandedTurnIds: expandedKeys,
    onToggleExpandedTurn: () => setExpanded(!expanded),
    onOpenSubagent: scope.open,
    onScrollMessageToTop: scrollMessageToTop,
    readerAtEnd: () => true,
    onRevealDiff: () => {},
    actionablePromptIds: session?.hostWork?.actionablePromptIds
  }
  const waiting = !finished && !lifecycle && !rejection
  const membershipEnded = !finished && turn.revoked && lifecycle?.state !== 'completed'
  const pendingLabel = membershipEnded
    ? t('bots.groups.memberRemoved', 'Member removed')
    : waiting
      ? queued
        ? t('components.native-chat.queuedMessages.queued', 'Queued')
        : submission?.dispatchState === 'unknown'
          ? t('bots.groups.deliveryUnconfirmed', 'Delivery unconfirmed')
          : submission?.handoverRecorded && !submission.handedOverAt
            ? t('components.native-chat.queuedMessages.queued', 'Queued')
            : t('bots.groups.starting', 'Starting…')
      : rejection
        ? t('bots.groups.notStarted', 'Not started')
        : undefined
  const { fullCopyText, replyExcerpt } = useMemo(
    () => extractTurnCopyAndExcerpt(turn.answer, messages),
    [messages, turn.answer]
  )
  const handleReplyClick = useCallback(() => {
    if (onReplyQuote) {
      onReplyQuote({
        messageId: parentMessageId ?? turn.operationId,
        authorName: turn.botName,
        excerpt: replyExcerpt || turn.botName,
        targetKey: turn.botId
      })
      return
    }
    onReply(turn.botId)
  }, [
    onReply,
    onReplyQuote,
    parentMessageId,
    replyExcerpt,
    turn.botId,
    turn.botName,
    turn.operationId
  ])

  if (quiet) {
    return null
  }
  return (
    <BotGroupTranscriptOwner
      context={files}
      sessionId={turn.sessionId}
      tabId={tabId}
      isVisible={isVisible}
    >
      {line ? <BotGroupPeerRequestLine message={line} /> : null}
      {/* File links open on the member's host; room links go to the room. */}
      <NativeChatLinkProviders links={{ onLinkClick, openFile }}>
        <section
          data-group-turn={turn.operationId}
          data-group-bot={turn.botId}
          onKeyDown={(event) => subagentNav.closeNativeChatSubagentOnEscape(event, subagentKey)}
        >
          <ImMessageBubble
            tone="assistant"
            avatar={<BotAvatar bot={bot} className="size-5 shrink-0 rounded-full text-[10px]" />}
            senderName={turn.botName}
            senderBadge={t('imShell.badge.localAgentType', 'Local · {{type}}', {
              type: formatAgentPlatformLabel(turn.agent)
            })}
            timestamp={lifecycle?.completedAt ?? lifecycle?.startedAt ?? null}
            headerExtra={
              !turn.revoked && !rejection && (working || waiting) ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('bots.groups.stopValue', 'Stop {{value0}}', {
                    value0: turn.botName
                  })}
                  onClick={() => onStop(turn.botId)}
                >
                  <Square className="size-3" />
                </Button>
              ) : null
            }
            beforeBubble={
              <div className="space-y-1.5">
                <NativeChatWorkingStatus
                  {...status}
                  pendingLabel={pendingLabel}
                  workedSeconds={membershipEnded || waiting || rejection ? 0 : status.workedSeconds}
                  expanded={expanded}
                  onToggleExpanded={lifecycle ? () => setExpanded(!expanded) : undefined}
                />
                {rejection ? (
                  <p role="alert" className="text-sm text-chat-warning [overflow-wrap:anywhere]">
                    {rejection}
                  </p>
                ) : null}
                {scope.bar}
                {scope.lead}
                {activityRows.length > 0 ? (
                  <div className="flow-root space-y-2 pt-1 pb-2.5">
                    <NativeChatBotAnswerContext value>
                      <NativeChatTranscriptRowStack slots={activityRows} context={context} />
                    </NativeChatBotAnswerContext>
                  </div>
                ) : null}
              </div>
            }
            quote={quote}
            onQuoteClick={onQuoteClick}
            readReceipt={readReceipt}
            reactions={reactions}
            onToggleReaction={onToggleReaction}
            hoverActions={
              answerRows.length > 0 ? (
                <>
                  {onToggleReaction ? <ImReactionPickerButton onSelect={onToggleReaction} /> : null}
                  {!working && fullCopyText.length > 0 ? (
                    <NativeChatCopyButton text={fullCopyText} />
                  ) : null}
                  <button
                    type="button"
                    onClick={handleReplyClick}
                    aria-label={t('bots.groups.replyToValue', 'Reply to {{value0}}', {
                      value0: turn.botName
                    })}
                    title={t('imShell.reply.action', 'Reply')}
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-foreground-faint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Reply className="size-3.5" />
                  </button>
                </>
              ) : null
            }
          >
            {answerRows.length > 0 ? (
              <NativeChatBotAnswerContext value>
                <NativeChatTranscriptRowStack slots={answerRows} context={context} />
              </NativeChatBotAnswerContext>
            ) : null}
          </ImMessageBubble>
        </section>
      </NativeChatLinkProviders>
    </BotGroupTranscriptOwner>
  )
})
