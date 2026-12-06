import React, { useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  Loader2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCcw
} from 'lucide-react'
import { BotChatStatusSlot } from '@/components/bots/BotChatOriginIcon'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { useBotAgentMenu } from '@/components/bots/use-bot-agent-choices'
import { useBotOwnChatTree } from '@/components/bots/use-bot-chat-tree'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import { useImShellStore } from '../store/use-im-shell-store'
import {
  formatBotChatOriginLabel,
  formatBotChatTitle,
  resolveEffectiveBotSessionId,
  useBotSessionActions
} from './bot-session-resolution'

export function ImBotSessionControls({ bot }: { bot: Bot }): React.JSX.Element {
  const t = useTranslate()
  const botKey = botRefKey(bot)
  const selection = useImShellStore((state) => state.activeBotSessionByKey[botKey])
  const setActiveBotSession = useImShellStore((state) => state.setActiveBotSession)
  const tree = useBotOwnChatTree(bot)
  const { creating, createSideChat, resetHomeChat } = useBotSessionActions(bot)
  const [newMenuOpen, setNewMenuOpen] = useState(false)
  const agentMenu = useBotAgentMenu(bot.hostId, newMenuOpen, bot.agent, true)

  const openChats = useMemo(() => tree.chats.filter((chat) => !chat.closed), [tree.chats])
  const resolved = useMemo(
    () => resolveEffectiveBotSessionId(bot, tree.chats, selection, tree.landed),
    [bot, selection, tree.chats, tree.landed]
  )

  const activeLabel = resolved.matchedChat
    ? formatBotChatTitle(resolved.matchedChat, t)
    : resolved.sessionId && resolved.sessionId !== bot.chatSessionId
      ? t('imShell.botSessions.newSideSession', 'Side chat')
      : t('imShell.botSessions.homeChat', 'Home Chat')

  const otherReadyAgents = useMemo(
    () => agentMenu.choices.filter((agent) => agent !== bot.agent),
    [agentMenu.choices, bot.agent]
  )

  return (
    <div className="right-sidebar-header-no-drag flex min-w-0 items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-slot="im-bot-session-switcher"
            aria-label={t('imShell.botSessions.switchSessionAria', 'Switch assistant session')}
            className="inline-flex h-7 max-w-[180px] items-center gap-1.5 rounded-full border border-border/80 bg-card/85 px-2.5 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color,border-color] duration-100 ease-out hover:border-border hover:bg-accent/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none"
          >
            {resolved.matchedChat ? (
              <BotChatStatusSlot chat={resolved.matchedChat} className="size-3 shrink-0" />
            ) : null}
            <span className="truncate">{activeLabel}</span>
            {openChats.length > 1 ? (
              <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                {openChats.length}
              </span>
            ) : null}
            <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={6} className="w-64">
          <DropdownMenuLabel className="flex items-center justify-between">
            <span>{t('imShell.botSessions.sessionsHeading', 'Sessions')}</span>
            <span className="tabular-nums">{openChats.length}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {openChats.length > 0 ? (
            openChats.map((chat) => {
              const targetId = chat.liveSessionId ?? chat.chatId
              const isSelected =
                resolved.sessionId === targetId || resolved.sessionId === chat.chatId
              return (
                <DropdownMenuItem
                  key={chat.chatId}
                  onSelect={() => setActiveBotSession(botKey, targetId)}
                >
                  <BotChatStatusSlot chat={chat} className="size-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-foreground">
                      {formatBotChatTitle(chat, t)}
                    </div>
                    <div className="truncate text-2xs text-muted-foreground">
                      {chat.originLabel ?? formatBotChatOriginLabel(chat.origin, t)}
                    </div>
                  </div>
                  {isSelected ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
                </DropdownMenuItem>
              )
            })
          ) : (
            <DropdownMenuItem onSelect={() => setActiveBotSession(botKey, bot.chatSessionId)}>
              <span className="min-w-0 flex-1 truncate text-xs font-medium">
                {t('imShell.botSessions.homeChat', 'Home Chat')}
              </span>
              <Check className="size-3.5 shrink-0 text-primary" />
            </DropdownMenuItem>
          )}
          {tree.refreshFailed ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => tree.retry()}>
                <RefreshCw className="size-3.5 text-muted-foreground" />
                <span>{t('imShell.botSessions.retryLoad', 'Retry loading sessions')}</span>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu open={newMenuOpen} onOpenChange={setNewMenuOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={creating}
                data-slot="im-bot-new-session"
                aria-label={t('imShell.botSessions.newSession', 'New session')}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-border/80 bg-card/85 px-2 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color,border-color] duration-100 ease-out hover:border-border hover:bg-accent/60 active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none motion-reduce:transform-none"
              >
                {creating ? (
                  <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Plus className="size-3" />
                )}
                <span className="hidden sm:inline">
                  {t('imShell.botSessions.newSessionShort', 'New')}
                </span>
              </button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {t('imShell.botSessions.newSession', 'New session')}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" sideOffset={6} className="w-60">
          <DropdownMenuItem onSelect={() => void createSideChat(bot.agent)}>
            <MessageSquarePlus className="size-3.5 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium">
                {t('imShell.botSessions.newSideChat', 'New side chat')}
              </div>
              <div className="truncate text-2xs text-muted-foreground">
                {botAgentLabel(bot.agent)}
              </div>
            </div>
          </DropdownMenuItem>

          {otherReadyAgents.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>
                {t('imShell.botSessions.otherEngines', 'With another engine')}
              </DropdownMenuLabel>
              {otherReadyAgents.map((agent) => (
                <DropdownMenuItem key={agent} onSelect={() => void createSideChat(agent)}>
                  <Plus className="size-3.5 text-muted-foreground" />
                  <span className="truncate text-xs">
                    {t('imShell.botSessions.newSideWithAgent', 'New {{agent}} side chat', {
                      agent: botAgentLabel(agent)
                    })}
                  </span>
                </DropdownMenuItem>
              ))}
            </>
          ) : null}

          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void resetHomeChat()}>
            <RotateCcw className="size-3.5 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium">
                {t('imShell.botSessions.resetHomeChat', 'New Home Chat')}
              </div>
              <div className="truncate text-2xs text-muted-foreground">
                {t('imShell.botSessions.resetHomeChatHint', 'Keeps memory, starts fresh')}
              </div>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
