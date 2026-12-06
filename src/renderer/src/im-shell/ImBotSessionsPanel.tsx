import React, { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  RotateCcw
} from 'lucide-react'
import { toast } from 'sonner'
import { BotChatStatusSlot } from '@/components/bots/BotChatOriginIcon'
import { useBotOwnChatTree } from '@/components/bots/use-bot-chat-tree'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import { formatShortTimeAgo } from '../../../shared/time-format/short-time-ago'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { Bot } from '../../../shared/bot-types'
import type { BotChatTreeChat, BotChatTreeWorker } from '../../../shared/bots/bot-chat-tree'
import {
  collectBotSessionWorkers,
  formatBotChatOriginLabel,
  formatBotChatTitle,
  resolveEffectiveBotSessionId,
  useBotSessionActions
} from './messages/bot-session-resolution'
import { useImShellStore } from './store/use-im-shell-store'

function workerStatusBadge(
  state: BotChatTreeWorker['state'],
  t: ReturnType<typeof useTranslate>
): { label: string; className: string } {
  switch (state) {
    case 'needs-you':
      return {
        label: t('imShell.botSessions.workerNeedsYou', 'Needs you'),
        className: 'bg-agent-question/15 text-agent-question'
      }
    case 'running':
    case 'asking-bot':
      return {
        label: t('imShell.botSessions.workerRunning', 'Running'),
        className: 'bg-primary/15 text-primary'
      }
    case 'failed':
      return {
        label: t('imShell.botSessions.workerFailed', 'Failed'),
        className: 'bg-destructive/15 text-destructive'
      }
    case 'unreachable':
      return {
        label: t('imShell.botSessions.workerOffline', 'Offline'),
        className: 'bg-muted text-muted-foreground'
      }
    case 'done':
      return {
        label: t('imShell.botSessions.workerDone', 'Done'),
        className: 'bg-muted text-muted-foreground'
      }
  }
}

export function ImBotSessionsPanel({ bot }: { bot: Bot }): React.JSX.Element {
  const t = useTranslate()
  const botKey = botRefKey(bot)
  const selection = useImShellStore((state) => state.activeBotSessionByKey[botKey])
  const setActiveBotSession = useImShellStore((state) => state.setActiveBotSession)
  const mode = useImShellStore((state) => state.mode)
  const setMode = useImShellStore((state) => state.setMode)
  const tree = useBotOwnChatTree(bot)
  const { creating, createSideChat, resetHomeChat } = useBotSessionActions(bot)
  const [closedExpanded, setClosedExpanded] = useState(false)

  const openChats = useMemo(() => tree.chats.filter((chat) => !chat.closed), [tree.chats])
  const closedChats = useMemo(() => tree.chats.filter((chat) => chat.closed), [tree.chats])
  const workers = useMemo(() => collectBotSessionWorkers(tree.chats), [tree.chats])
  const resolved = useMemo(
    () => resolveEffectiveBotSessionId(bot, tree.chats, selection, tree.landed),
    [bot, selection, tree.chats, tree.landed]
  )

  const handleOpenWorker = (worker: BotChatTreeWorker) => {
    const worktreeId = worker.worktreeId
    if (!worktreeId) {
      return
    }
    const appStore = useAppStore.getState()
    const exists = Object.values(selectWorktreesByRepo(appStore)).some((list) =>
      list.some((wt) => wt.id === worktreeId)
    )
    if (exists) {
      appStore.setActiveWorktree(worktreeId)
    } else {
      toast.info(
        t('imShell.botSessions.workerUnavailable', 'This worker workspace is no longer active.')
      )
    }
    if (mode === 'im') {
      setMode('split')
    }
  }

  const renderSessionRow = (chat: BotChatTreeChat) => {
    const targetId = chat.liveSessionId ?? chat.chatId
    const isSelected = resolved.sessionId === targetId || resolved.sessionId === chat.chatId
    const timeLabel = chat.lastActiveAt > 0 ? formatShortTimeAgo(chat.lastActiveAt) : ''
    const originText = chat.originLabel ?? formatBotChatOriginLabel(chat.origin, t)

    return (
      <button
        key={chat.chatId}
        type="button"
        data-bot-session-id={chat.chatId}
        data-active={isSelected ? 'true' : undefined}
        onClick={() => setActiveBotSession(botKey, targetId)}
        className={cn(
          'group flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-[transform,background-color,border-color] duration-100 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none',
          isSelected
            ? 'border-primary/45 bg-accent/65 shadow-2xs'
            : 'border-border/70 bg-card/70 hover:border-border hover:bg-accent/35'
        )}
      >
        <span className="mt-0.5 shrink-0">
          <BotChatStatusSlot chat={chat} className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-foreground">
              {formatBotChatTitle(chat, t)}
            </span>
            {timeLabel ? (
              <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                {timeLabel}
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
            <span className="shrink-0">{originText}</span>
            {chat.live === 'replying' ? (
              <span className="truncate text-primary">
                · {t('imShell.botSessions.stateReplying', 'Replying')}
              </span>
            ) : chat.live === 'needs-you' ? (
              <span className="truncate text-agent-question">
                · {t('imShell.botSessions.workerNeedsYou', 'Needs you')}
              </span>
            ) : null}
          </div>
          {chat.preview ? (
            <p className="mt-1 line-clamp-1 text-2xs text-muted-foreground/85">{chat.preview}</p>
          ) : null}
        </div>
      </button>
    )
  }

  return (
    <div className="scrollbar-sleek overscroll-contain flex flex-1 flex-col gap-3.5 overflow-y-auto p-3">
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={creating}
          onClick={() => void createSideChat(bot.agent)}
          className="h-8 justify-center"
        >
          {creating ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <MessageSquarePlus className="size-3.5" />
          )}
          <span className="truncate">{t('imShell.botSessions.newSideChat', 'New side chat')}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={creating}
          onClick={() => void resetHomeChat()}
          className="h-8 justify-center"
        >
          <RotateCcw className="size-3.5" />
          <span className="truncate">
            {t('imShell.botSessions.resetHomeChat', 'New Home Chat')}
          </span>
        </Button>
      </div>

      {tree.refreshFailed ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/40 px-2.5 py-2 text-2xs text-muted-foreground">
          <span className="truncate">
            {t('imShell.botSessions.loadFailedHint', 'Could not refresh sessions')}
          </span>
          <Button type="button" variant="ghost" size="xs" onClick={() => tree.retry()}>
            <RefreshCw className="size-3" />
            {t('imShell.actions.retry', 'Retry')}
          </Button>
        </div>
      ) : null}

      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.botSessions.activeSessionsHeading', 'Active sessions ({{count}})', {
              count: Math.max(openChats.length, 1)
            })}
          </span>
        </div>
        <div className="space-y-1.5">
          {openChats.length > 0 ? (
            openChats.map(renderSessionRow)
          ) : (
            <button
              type="button"
              onClick={() => setActiveBotSession(botKey, bot.chatSessionId)}
              className="flex w-full items-center justify-between rounded-xl border border-primary/45 bg-accent/65 px-2.5 py-2 text-left text-xs font-medium text-foreground"
            >
              <span>{t('imShell.botSessions.homeChat', 'Home Chat')}</span>
              <span className="text-2xs text-muted-foreground">
                {t('imShell.botSessions.originHome', 'Home')}
              </span>
            </button>
          )}
        </div>
      </section>

      {workers.length > 0 ? (
        <section className="space-y-1.5 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('imShell.botSessions.workersHeading', 'Spawned tasks ({{count}})', {
                count: workers.length
              })}
            </span>
          </div>
          <div className="space-y-1.5">
            {workers.map((worker) => {
              const badge = workerStatusBadge(worker.state, t)
              return (
                <button
                  key={worker.key}
                  type="button"
                  data-bot-worker-id={worker.worktreeId}
                  onClick={() => handleOpenWorker(worker)}
                  className="group flex w-full flex-col gap-1 rounded-xl border border-border/75 bg-card/80 px-2.5 py-2 text-left transition-[transform,background-color,border-color] duration-100 ease-out hover:border-border hover:bg-accent/45 active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
                      <GitBranch className="size-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{worker.branch || worker.title}</span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 text-2xs font-medium',
                        badge.className
                      )}
                    >
                      {badge.label}
                    </span>
                  </div>
                  {worker.title && worker.branch && worker.title !== worker.branch ? (
                    <p className="truncate text-2xs text-muted-foreground">{worker.title}</p>
                  ) : null}
                  <div className="flex items-center justify-between text-2xs text-muted-foreground">
                    <span>
                      {t('imShell.botSessions.openWorkerInSplit', 'Inspect in split workbench')}
                    </span>
                    <ArrowUpRight className="size-3 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" />
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      {closedChats.length > 0 ? (
        <section className="space-y-1.5 border-t border-border/60 pt-2.5">
          <button
            type="button"
            onClick={() => setClosedExpanded((open) => !open)}
            className="flex w-full items-center gap-1 px-0.5 py-0.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
          >
            {closedExpanded ? (
              <ChevronDown className="size-3" />
            ) : (
              <ChevronRight className="size-3" />
            )}
            <span>
              {t('imShell.botSessions.closedSessionsHeading', 'Closed sessions ({{count}})', {
                count: closedChats.length
              })}
            </span>
          </button>
          {closedExpanded ? (
            <div className="space-y-1.5 opacity-80">{closedChats.map(renderSessionRow)}</div>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
