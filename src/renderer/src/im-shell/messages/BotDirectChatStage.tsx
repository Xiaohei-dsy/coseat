import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { useBotOwnChatTree } from '@/components/bots/use-bot-chat-tree'
import NativeChatView from '@/components/native-chat/NativeChatView'
import { NativeChatComposerEditorOwner } from '@/components/native-chat/composer/editor/native-chat-composer-editor-owner'
import {
  readNativeChatDraftCache,
  writeNativeChatDraftCache
} from '@/components/native-chat/drafts/native-chat-draft-views'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { NativeChatHostOutageOwner } from '@/components/native-chat/host-access/native-chat-host-outage-owner'
import { NativeChatPaneLifetime } from '@/components/native-chat/pane/ownership/native-chat-pane-lifetime'
import { useTranslate } from '@/i18n/use-translate'
import { getAgentCatalog } from '@/lib/agent-catalog/agent-catalog'
import { openBotChat } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import { useImShellStore } from '../store/use-im-shell-store'
import { resolveEffectiveBotSessionId } from './bot-session-resolution'
import {
  createDirectAssistantPresentation,
  ImChatPresentationContext
} from './im-chat-presentation-context'
import { formatAgentPlatformLabel } from './ImMessageBubble'

export function BotDirectChatStage({
  bot,
  isVisible
}: {
  bot: Bot
  isVisible: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const botKey = botRefKey(bot)
  const selection = useImShellStore((state) => state.activeBotSessionByKey[botKey])
  const setActiveBotSession = useImShellStore((state) => state.setActiveBotSession)
  const tree = useBotOwnChatTree(bot)
  const [resolvedSessionId, setResolvedSessionId] = useState<string | null>(bot.chatSessionId)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryToken, setRetryToken] = useState(0)

  const resolved = useMemo(
    () => resolveEffectiveBotSessionId(bot, tree.chats, selection, tree.landed),
    [bot, selection, tree.chats, tree.landed]
  )
  const sessionId = resolved.sessionId ?? resolvedSessionId

  useEffect(() => {
    if (resolved.fellBackFromStaleSelection) {
      setActiveBotSession(botKey, resolved.sessionId)
    }
  }, [botKey, resolved.fellBackFromStaleSelection, resolved.sessionId, setActiveBotSession])

  useEffect(() => {
    if (tree.chats.some((chat) => chat.live === 'replying' || Boolean(chat.turnDone))) {
      useImShellStore.getState().markFirstRealMessageSent()
    }
  }, [tree.chats])
  const target = useMemo(() => structuredAgentSessionTargetForHost(bot.hostId), [bot.hostId])
  const handleReplyQuote = useCallback(
    (authorName: string, excerpt: string) => {
      if (!sessionId) {
        return
      }
      const scope = structuredAgentSessionDraftScopeKey(sessionId)
      const current = readNativeChatDraftCache(scope).trimStart()
      const compact = excerpt.replace(/\s+/g, ' ').trim().slice(0, 160)
      const prefix = `> ${authorName}: ${compact}\n\n`
      writeNativeChatDraftCache(scope, current.startsWith(prefix) ? current : `${prefix}${current}`)
      document
        .querySelector<HTMLElement>('[data-slot="im-bot-direct-stage"] [contenteditable="true"]')
        ?.focus()
    },
    [sessionId]
  )
  const directPresentation = useMemo(
    () =>
      createDirectAssistantPresentation(
        sessionId
          ? {
              name: bot.name,
              badge: t('imShell.badge.localAgentType', 'Local · {{type}}', {
                type: formatAgentPlatformLabel(bot.agent)
              }),
              avatar: <BotAvatar bot={bot} className="size-5 shrink-0 rounded-full text-2xs" />,
              sessionId,
              onReplyQuote: handleReplyQuote
            }
          : null
      ),
    [bot, handleReplyQuote, sessionId, t]
  )

  useEffect(() => {
    if (!isVisible || !target) {
      return
    }
    if (sessionId) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    void openBotChat({ id: bot.id, hostId: bot.hostId })
      .then((nextSessionId) => {
        if (!cancelled) {
          setResolvedSessionId(nextSessionId)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [bot.id, bot.hostId, isVisible, retryToken, sessionId, target])

  if (!target) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <AlertCircle className="size-5 text-destructive" />
        <p>{t('imShell.stage.hostUnavailable', 'This assistant host is currently unavailable.')}</p>
      </div>
    )
  }

  if (error) {
    const agentLabel = botAgentLabel(bot.agent)
    const homepageUrl = getAgentCatalog().find((entry) => entry.id === bot.agent)?.homepageUrl
    const handleRetry = (): void => {
      const store = useAppStore.getState()
      store.clearLocalDetectedAgents()
      void store.ensureNativeDetectedAgents().catch(() => {})
      setRetryToken((count) => count + 1)
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <BotAvatar bot={bot} size="large" className="size-16 rounded-2xl text-2xl" />
        <div className="max-w-sm space-y-1.5">
          <p className="text-base font-semibold text-foreground">{bot.name}</p>
          <p className="text-sm font-medium text-foreground">
            {homepageUrl
              ? t('imShell.stage.agentInstallRequiredTitle', '{{agent}} needs to be installed', {
                  agent: agentLabel
                })
              : t('imShell.stage.sessionInitFailed', 'Failed to open assistant chat')}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {homepageUrl
              ? t(
                  'imShell.stage.agentInstallDocsBody',
                  '{{agent}} does not support in-app auto-install yet. Follow the official docs to install it locally, then click Retry.',
                  { agent: agentLabel }
                )
              : error}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {homepageUrl ? (
            <Button variant="default" size="sm" asChild>
              <a
                href={homepageUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={openAppHttpLinkFromAnchor}
              >
                {t('imShell.stage.openInstallDocs', 'Open {{agent}} install docs', {
                  agent: agentLabel
                })}
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={handleRetry}>
            <RefreshCw className="size-3.5" />
            {t('imShell.actions.retry', 'Retry')}
          </Button>
        </div>
      </div>
    )
  }

  if (!sessionId) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2
          className={loading ? 'size-4 animate-spin motion-reduce:animate-none' : 'size-4'}
        />
        <span>
          {t('imShell.stage.openingChat', 'Opening chat with {{name}}…', { name: bot.name })}
        </span>
      </div>
    )
  }

  const tabId = `im-bot:${bot.hostId}:${bot.id}:${sessionId}`
  return (
    <div data-slot="im-bot-direct-stage" className="relative flex min-h-0 min-w-0 flex-1">
      <ImChatPresentationContext.Provider value={directPresentation}>
        <NativeChatPaneLifetime key={`${bot.hostId}:${sessionId}`} isVisible={isVisible}>
          <NativeChatHostOutageOwner target={target}>
            <NativeChatComposerEditorOwner>
              <NativeChatView
                mode="structured"
                tabId={tabId}
                groupId={undefined}
                sessionId={sessionId}
                agent={bot.agent}
                isVisible={isVisible}
                isFocusedGroup={isVisible}
                target={target}
              />
            </NativeChatComposerEditorOwner>
          </NativeChatHostOutageOwner>
        </NativeChatPaneLifetime>
      </ImChatPresentationContext.Provider>
    </div>
  )
}
