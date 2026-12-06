import React from 'react'
import { cn } from '@/lib/class-names'
import type { BotGroupReactionSummary } from '../../../../shared/bots/bot-group-transcript'
import { ImReactionChips } from './ImReactionBar'

export type ImMessageQuote = {
  messageId: string
  authorName: string
  excerpt: string
}

const KNOWN_AGENT_LABELS: Readonly<Record<string, string>> = {
  antigravity: 'Antigravity',
  claude: 'Claude',
  codebuddy: 'CodeBuddy',
  codex: 'Codex',
  copilot: 'Copilot',
  cursor: 'Cursor',
  gemini: 'Gemini',
  grok: 'Grok',
  muse: 'Muse',
  openclaw: 'OpenClaw',
  opencode: 'OpenCode',
  'qwen-code': 'Qoder CLI',
  windsurf: 'Windsurf'
}

export function formatAgentPlatformLabel(slug: string): string {
  const key = slug.trim().toLowerCase()
  if (key in KNOWN_AGENT_LABELS) {
    return KNOWN_AGENT_LABELS[key]
  }
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : ''
}

export function formatImMessageTime(
  timestamp: number | null | undefined,
  now: number = Date.now()
): string | null {
  if (!timestamp || !Number.isFinite(timestamp)) {
    return null
  }
  const date = new Date(timestamp)
  const nowDate = new Date(now)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const sameDay =
    date.getFullYear() === nowDate.getFullYear() &&
    date.getMonth() === nowDate.getMonth() &&
    date.getDate() === nowDate.getDate()
  if (sameDay) {
    return `${hours}:${minutes}`
  }
  const month = date.getMonth() + 1
  const day = date.getDate()
  return `${month}/${day} ${hours}:${minutes}`
}

const HOVER_BAR_CLASS =
  'absolute bottom-full right-2 z-10 pb-1.5 transition-opacity duration-150 can-hover:pointer-events-none can-hover:opacity-0 group-hover/im-bubble:pointer-events-auto group-hover/im-bubble:opacity-100 group-focus-within/im-bubble:pointer-events-auto group-focus-within/im-bubble:opacity-100'

const HOVER_BAR_PILL_CLASS =
  'flex items-center gap-0.5 rounded-lg border border-border/80 bg-popover/95 px-1 py-0.5 shadow-sm backdrop-blur-sm'

export function ImMessageBubble({
  tone,
  avatar,
  senderName,
  senderBadge,
  timestamp,
  headerExtra,
  beforeBubble,
  quote,
  onQuoteClick,
  hoverActions,
  reactions,
  onToggleReaction,
  readReceipt,
  highlighted = false,
  className,
  children
}: {
  tone: 'owner' | 'assistant'
  avatar?: React.ReactNode
  senderName?: string
  senderBadge?: string
  timestamp?: number | null
  headerExtra?: React.ReactNode
  /** Unboxed activity/reasoning strip rendered cleanly between the header and the message bubble. */
  beforeBubble?: React.ReactNode
  quote?: ImMessageQuote | null
  onQuoteClick?: (messageId: string) => void
  /** Floating action pill shown at the top corner of the bubble on hover/focus. */
  hoverActions?: React.ReactNode
  reactions?: readonly BotGroupReactionSummary[]
  onToggleReaction?: (emoji: string) => void
  readReceipt?: React.ReactNode
  highlighted?: boolean
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const formattedTime = formatImMessageTime(timestamp)

  if (tone === 'owner') {
    return (
      <div
        className={cn(
          'group/im-bubble flex flex-col items-end gap-1 transition-colors duration-300',
          highlighted && '-m-1.5 rounded-2xl bg-primary/8 p-1.5',
          className
        )}
      >
        <div className="flex max-w-[85%] items-end justify-end gap-2">
          <div className="mb-1 flex shrink-0 flex-col items-end gap-1">
            {formattedTime ? (
              <span className="text-2xs leading-none tabular-nums text-muted-foreground">
                {formattedTime}
              </span>
            ) : null}
            {readReceipt}
          </div>

          <div className="relative min-w-0 rounded-2xl rounded-tr-md border border-border/60 bg-primary/12 px-3.5 py-2.5 text-sm leading-relaxed text-chat-foreground dark:border-border/70 dark:bg-primary/18">
            {hoverActions ? (
              <div data-native-chat-find-skip className={HOVER_BAR_CLASS}>
                <div className={HOVER_BAR_PILL_CLASS}>{hoverActions}</div>
              </div>
            ) : null}

            {quote ? (
              <button
                type="button"
                onClick={() => onQuoteClick?.(quote.messageId)}
                className="mb-2 flex w-full min-w-0 items-center gap-2 rounded-lg bg-muted/45 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/65 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className="w-0.5 shrink-0 self-stretch rounded-full bg-foreground/30"
                />
                <span className="min-w-0 truncate">
                  <span className="font-medium">{quote.authorName}:</span> {quote.excerpt}
                </span>
              </button>
            ) : null}

            <div className="min-w-0 space-y-2">{children}</div>
          </div>
        </div>

        <ImReactionChips reactions={reactions} onToggle={onToggleReaction} align="end" />
      </div>
    )
  }

  const hasHeader = Boolean(avatar || senderName || senderBadge || headerExtra)
  return (
    <div
      className={cn(
        'group/im-bubble flex flex-col gap-1 transition-colors duration-300',
        highlighted && '-m-1.5 rounded-2xl bg-primary/8 p-1.5',
        className
      )}
    >
      {hasHeader ? (
        <div className="flex min-w-0 items-center gap-2">
          {avatar ? <div className="shrink-0">{avatar}</div> : null}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {senderName ? (
              <span className="truncate text-sm font-semibold leading-none text-foreground">
                {senderName}
              </span>
            ) : null}
            {senderBadge ? (
              <span className="shrink-0 rounded-full border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-2xs font-medium leading-none text-primary dark:bg-primary/15">
                {senderBadge}
              </span>
            ) : null}
            {headerExtra ? (
              <div className="ml-auto flex shrink-0 items-center gap-1">{headerExtra}</div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={cn('min-w-0 space-y-1.5', avatar && 'pl-7')}>
        {beforeBubble ? <div className="min-w-0">{beforeBubble}</div> : null}

        {children ? (
          <div className="flex min-w-0 items-end gap-2">
            <div className="relative w-fit min-w-0 max-w-full sm:max-w-[88%] rounded-2xl rounded-tl-md border border-border/75 bg-card/95 px-3.5 py-2.5 text-sm leading-relaxed text-chat-foreground shadow-2xs">
              {hoverActions ? (
                <div data-native-chat-find-skip className={HOVER_BAR_CLASS}>
                  <div className={HOVER_BAR_PILL_CLASS}>{hoverActions}</div>
                </div>
              ) : null}

              {quote ? (
                <button
                  type="button"
                  onClick={() => onQuoteClick?.(quote.messageId)}
                  className="mb-2 flex w-full min-w-0 items-center gap-2 rounded-lg bg-muted/45 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/65 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    aria-hidden="true"
                    className="w-0.5 shrink-0 self-stretch rounded-full bg-foreground/30"
                  />
                  <span className="min-w-0 truncate">
                    <span className="font-medium">{quote.authorName}:</span> {quote.excerpt}
                  </span>
                </button>
              ) : null}

              <div className="min-w-0 space-y-2">{children}</div>
            </div>

            {formattedTime || readReceipt ? (
              <div className="mb-1 flex shrink-0 flex-col items-start gap-1">
                {formattedTime ? (
                  <span className="text-2xs leading-none tabular-nums text-muted-foreground">
                    {formattedTime}
                  </span>
                ) : null}
                {readReceipt}
              </div>
            ) : null}
          </div>
        ) : null}

        <ImReactionChips reactions={reactions} onToggle={onToggleReaction} align="start" />
      </div>
    </div>
  )
}
