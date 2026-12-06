import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Files, House, Loader2, MessagesSquare, Plug, RefreshCw, Users, X } from 'lucide-react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { openBotHome } from '@/lib/bot-catalog'
import { botTarget } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { useAppStore } from '@/store'
import type { Bot } from '../../../shared/bot-types'
import { folderWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import { ImBotSessionsPanel } from './ImBotSessionsPanel'
import { type ImFileDocument, ImFileViewerEditorDialog } from './ImFileViewerEditorDialog'
import { loadBotHomeFileDocument, saveBotHomeFileDocument } from './bot-home-file-preview'
import { type ImLocalBotInspectorTab, useImShellStore } from './store/use-im-shell-store'
import { handleHorizontalTabListKeyDown } from './tablist-keyboard-navigation'

const BotActivityPanel = lazy(() => import('@/components/bots/BotActivityPanel'))
const BotConnectorsPanel = lazy(() => import('@/components/bots/BotConnectorsPanel'))
const FileExplorer = lazy(
  () => import('@/components/right-sidebar/file-explorer/panel/FileExplorer')
)

type TabSpec = {
  id: ImLocalBotInspectorTab
  icon: React.ComponentType<{ className?: string }>
  label: string
}

function InspectorLoadingFallback({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="flex flex-1 items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  )
}

export function ImLocalBotInspector({
  bot,
  reserveWindowControls = false,
  onNewGroupWithLocal,
  onClose
}: {
  bot: Bot
  reserveWindowControls?: boolean
  onNewGroupWithLocal?: (bot: Bot) => void
  onClose?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const mode = useImShellStore((state) => state.mode)
  const botTab = useImShellStore((state) => state.inspectorBotTab)
  const setBotTab = useImShellStore((state) => state.setInspectorBotTab)
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const activeFileId = useAppStore((state) => state.activeFileId)

  const targetWorktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const isSynced = activeWorktreeId === targetWorktreeId
  const [syncError, setSyncError] = useState(false)
  const [syncRetrySeq, setSyncRetrySeq] = useState(0)

  const [fileDialogOpen, setFileDialogOpen] = useState(false)
  const [fileLoading, setFileLoading] = useState(false)
  const [fileDoc, setFileDoc] = useState<ImFileDocument | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const seenFileIdRef = useRef<string | null>(activeFileId)
  const loadSeqRef = useRef(0)

  // Silently align activeWorktreeId to this bot's home workspace without leaving IM mode.
  useEffect(() => {
    if (isSynced) {
      setSyncError(false)
      return
    }
    let cancelled = false
    setSyncError(false)

    const alignWorkspace = async () => {
      if (openBotHome(bot)) {
        return
      }
      try {
        await useAppStore.getState().fetchFolderWorkspaces({
          runtimeEnvironmentId: runtimeTargetEnvironmentId(botTarget(bot))
        })
      } catch {
        if (!cancelled) {
          setSyncError(true)
        }
        return
      }
      if (cancelled) {
        return
      }
      if (!openBotHome(bot)) {
        setSyncError(true)
      }
    }

    void alignWorkspace()
    return () => {
      cancelled = true
    }
  }, [bot, isSynced, syncRetrySeq])

  // Intercept file clicks from native FileExplorer or BotSettingsView in pure IM mode.
  useEffect(() => {
    if (mode !== 'im' || !activeFileId || activeFileId === seenFileIdRef.current) {
      seenFileIdRef.current = activeFileId
      return
    }
    const appState = useAppStore.getState()
    const opened = appState.openFiles.find((file) => file.id === activeFileId)
    if (!opened || opened.worktreeId !== targetWorktreeId) {
      seenFileIdRef.current = activeFileId
      return
    }

    appState.closeFile(opened.id)
    seenFileIdRef.current = useAppStore.getState().activeFileId

    const requestSeq = loadSeqRef.current + 1
    loadSeqRef.current = requestSeq
    setFileDialogOpen(true)
    setFileLoading(true)
    setFileDoc(null)
    setFileError(null)

    const loadFile = async () => {
      try {
        const loaded = await loadBotHomeFileDocument({
          bot,
          filePath: opened.filePath,
          relativePath: opened.relativePath
        })
        if (loadSeqRef.current === requestSeq) {
          setFileDoc(loaded)
        }
      } catch (error) {
        if (loadSeqRef.current === requestSeq) {
          setFileError(error instanceof Error ? error.message : String(error))
        }
      }
      if (loadSeqRef.current === requestSeq) {
        setFileLoading(false)
      }
    }
    void loadFile()
  }, [activeFileId, bot, mode, targetWorktreeId])

  const handleSaveFile = useCallback(
    async (content: string) => {
      if (!fileDoc || (fileDoc.kind !== 'markdown' && fileDoc.kind !== 'text')) {
        return
      }
      const saved = await saveBotHomeFileDocument({ bot, doc: fileDoc, content })
      setFileDoc(saved)
      return saved
    },
    [bot, fileDoc]
  )

  const tabs: readonly TabSpec[] = [
    { id: 'home', icon: House, label: t('bots.items.tab', 'Home') },
    { id: 'connectors', icon: Plug, label: t('bots.connectors.tab', 'Connectors') },
    { id: 'chats', icon: MessagesSquare, label: t('bots.chats.title', 'Chats') },
    { id: 'files', icon: Files, label: t('bots.files.tab', 'Files') }
  ]

  const effectiveTab: ImLocalBotInspectorTab = tabs.some((item) => item.id === botTab)
    ? botTab
    : 'home'

  const loadingLabel = t('imShell.inspector.loadingPanel', 'Loading assistant panel…')

  const tabIds = tabs.map((item) => item.id)

  return (
    <div data-slot="im-local-bot-inspector" className="flex min-h-0 flex-1 flex-col">
      <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center justify-between gap-1 border-b border-(--im-hairline) bg-(--im-inspector-surface) px-2 select-none">
        <div
          role="tablist"
          aria-label={t('imShell.inspector.botTabsAria', 'Assistant inspector sections')}
          className="right-sidebar-header-no-drag scrollbar-none flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon
            const active = effectiveTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                tabIndex={active ? 0 : -1}
                aria-selected={active}
                data-bot-inspector-tab={tab.id}
                data-active={active ? 'true' : undefined}
                onClick={() => setBotTab(tab.id)}
                onKeyDown={(event) =>
                  handleHorizontalTabListKeyDown(event, tabIds, effectiveTab, setBotTab)
                }
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-2xs font-medium transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                  active
                    ? 'bg-background text-foreground shadow-2xs ring-1 ring-border/70'
                    : 'text-muted-foreground hover:bg-muted/45 hover:text-foreground'
                )}
              >
                <Icon className="size-3 shrink-0" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        <div className="right-sidebar-header-no-drag flex shrink-0 items-center gap-0.5">
          {onNewGroupWithLocal ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  aria-label={t(
                    'imShell.external.createGroupWithAssistant',
                    'Start a group with this assistant'
                  )}
                  onClick={() => onNewGroupWithLocal(bot)}
                >
                  <Users className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                {t(
                  'imShell.external.createGroupWithAssistant',
                  'Start a group with this assistant'
                )}
              </TooltipContent>
            </Tooltip>
          ) : null}

          {onClose ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  aria-label={t('imShell.inspector.close', 'Close details')}
                  onClick={onClose}
                >
                  <X className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                {t('imShell.inspector.close', 'Close details')}
              </TooltipContent>
            </Tooltip>
          ) : null}

          {reserveWindowControls ? (
            <div className="window-controls-titlebar-spacer shrink-0" aria-hidden="true" />
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-right-sidebar-panel="">
        {effectiveTab === 'chats' ? (
          <ImBotSessionsPanel key={`${bot.hostId}:${bot.id}`} bot={bot} />
        ) : !isSynced ? (
          syncError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-xs text-muted-foreground">
                {t(
                  'imShell.inspector.workspaceUnavailable',
                  'Could not load this assistant’s workspace right now.'
                )}
              </p>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setSyncRetrySeq((seq) => seq + 1)}
              >
                <RefreshCw className="size-3.5" />
                {t('imShell.inspector.retryWorkspace', 'Retry')}
              </Button>
            </div>
          ) : (
            <InspectorLoadingFallback label={loadingLabel} />
          )
        ) : (
          <Suspense fallback={<InspectorLoadingFallback label={loadingLabel} />}>
            {effectiveTab === 'home' ? (
              <BotActivityPanel />
            ) : effectiveTab === 'connectors' ? (
              <BotConnectorsPanel />
            ) : (
              <FileExplorer />
            )}
          </Suspense>
        )}
      </div>

      <ImFileViewerEditorDialog
        open={fileDialogOpen}
        loading={fileLoading}
        document={fileDoc}
        error={fileError}
        onSave={handleSaveFile}
        onOpenChange={setFileDialogOpen}
      />
    </div>
  )
}
