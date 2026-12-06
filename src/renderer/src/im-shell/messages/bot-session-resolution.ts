import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useConfirmNewHomeChat } from '@/components/bots/bot-home-chat-confirm'
import { botErrorText } from '@/components/bots/bot-presentation'
import type { Translate } from '@/i18n/use-translate'
import { newBotHomeChat, startBotSession } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot, BotAgent } from '../../../../shared/bot-types'
import type {
  BotChatOrigin,
  BotChatTreeChat,
  BotChatTreeWorker
} from '../../../../shared/bots/bot-chat-tree'
import { useImShellStore, type ImBotSessionSelection } from '../store/use-im-shell-store'

const OPTIMISTIC_SESSION_WINDOW_MS = 12_000

export function resolveEffectiveBotSessionId(
  bot: Bot,
  chats: readonly BotChatTreeChat[],
  selection: ImBotSessionSelection | undefined,
  treeLanded: boolean
): {
  sessionId: string | null
  matchedChat: BotChatTreeChat | null
  fellBackFromStaleSelection: boolean
} {
  const homeChat = chats.find((chat) => chat.origin === 'home' && !chat.closed) ?? null
  // bot.chatSessionId is authoritative after bots.chat.reset; only apply liveSessionId when it matches.
  const homeSessionId =
    bot.chatSessionId && homeChat && homeChat.chatId === bot.chatSessionId
      ? (homeChat.liveSessionId ?? bot.chatSessionId)
      : (bot.chatSessionId ?? homeChat?.liveSessionId ?? homeChat?.chatId ?? null)

  if (!selection) {
    return {
      sessionId: homeSessionId,
      matchedChat: homeChat,
      fellBackFromStaleSelection: false
    }
  }

  const matched =
    chats.find(
      (chat) =>
        !chat.closed &&
        (chat.chatId === selection.sessionId || chat.liveSessionId === selection.sessionId)
    ) ?? null

  if (matched) {
    return {
      sessionId: matched.liveSessionId ?? matched.chatId,
      matchedChat: matched,
      fellBackFromStaleSelection: false
    }
  }

  if (selection.sessionId === bot.chatSessionId) {
    return {
      sessionId: selection.sessionId,
      matchedChat: homeChat,
      fellBackFromStaleSelection: false
    }
  }

  const isOptimistic =
    typeof selection.optimisticUntil === 'number' && Date.now() < selection.optimisticUntil
  if (!treeLanded || isOptimistic) {
    return {
      sessionId: selection.sessionId,
      matchedChat: null,
      fellBackFromStaleSelection: false
    }
  }

  return {
    sessionId: homeSessionId,
    matchedChat: homeChat,
    fellBackFromStaleSelection: true
  }
}

export function formatBotChatOriginLabel(origin: BotChatOrigin, t: Translate): string {
  switch (origin) {
    case 'home':
      return t('imShell.botSessions.originHome', 'Home')
    case 'side':
      return t('imShell.botSessions.originSide', 'Side')
    case 'slack':
      return t('imShell.botSessions.originSlack', 'Slack')
    case 'linear':
      return t('imShell.botSessions.originLinear', 'Linear')
    case 'github':
      return t('imShell.botSessions.originGithub', 'GitHub')
    case 'automation':
      return t('imShell.botSessions.originAutomation', 'Automation')
  }
}

export function formatBotChatTitle(chat: BotChatTreeChat, t: Translate): string {
  if (chat.origin === 'home') {
    return t('imShell.botSessions.homeChat', 'Home Chat')
  }
  const trimmed = chat.title.trim()
  if (trimmed.length > 0) {
    return trimmed
  }
  if (chat.originLabel?.trim()) {
    return chat.originLabel.trim()
  }
  return formatBotChatOriginLabel(chat.origin, t)
}

export function collectBotSessionWorkers(
  chats: readonly BotChatTreeChat[],
  maxCount = 12
): BotChatTreeWorker[] {
  const running: BotChatTreeWorker[] = []
  const finished: BotChatTreeWorker[] = []
  const seen = new Set<string>()

  for (const chat of chats) {
    for (const worker of chat.running) {
      if (!worker.worktreeId || seen.has(worker.key)) {
        continue
      }
      seen.add(worker.key)
      running.push(worker)
    }
  }

  for (const chat of chats) {
    for (const worker of chat.finished) {
      if (!worker.worktreeId || seen.has(worker.key)) {
        continue
      }
      seen.add(worker.key)
      finished.push(worker)
    }
  }

  running.sort(
    (a, b) =>
      Number(b.state === 'needs-you') - Number(a.state === 'needs-you') || b.startedAt - a.startedAt
  )
  finished.sort((a, b) => (b.settledAt ?? b.startedAt) - (a.settledAt ?? a.startedAt))

  return [...running, ...finished].slice(0, maxCount)
}

export function useBotSessionActions(bot: Bot): {
  creating: boolean
  createSideChat: (agent?: BotAgent) => Promise<void>
  resetHomeChat: () => Promise<void>
} {
  const confirmNewHomeChat = useConfirmNewHomeChat()
  const setActiveBotSession = useImShellStore((state) => state.setActiveBotSession)
  const [creating, setCreating] = useState(false)
  const botKey = botRefKey(bot)

  const createSideChat = useCallback(
    async (agent?: BotAgent) => {
      if (creating) {
        return
      }
      setCreating(true)
      try {
        const sessionId = await startBotSession(bot, { agent: agent ?? bot.agent })
        setActiveBotSession(botKey, sessionId, { optimisticMs: OPTIMISTIC_SESSION_WINDOW_MS })
      } catch (error) {
        toast.error(botErrorText(error))
      }
      setCreating(false)
    },
    [bot, botKey, creating, setActiveBotSession]
  )

  const resetHomeChat = useCallback(async () => {
    if (creating) {
      return
    }
    const confirmed = await confirmNewHomeChat(bot)
    if (!confirmed) {
      return
    }
    setCreating(true)
    try {
      const sessionId = await newBotHomeChat(bot)
      setActiveBotSession(botKey, sessionId, { optimisticMs: OPTIMISTIC_SESSION_WINDOW_MS })
    } catch (error) {
      toast.error(botErrorText(error))
    }
    setCreating(false)
  }, [bot, botKey, confirmNewHomeChat, creating, setActiveBotSession])

  return { creating, createSideChat, resetHomeChat }
}
