import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LazyNewBotDialog } from '@/components/bots/lazy-bot-dialogs'
import { isMac } from '@/app-shell/chrome/app-window-chrome'
import { activateRailDestination } from '@/components/app-rail/app-rail-destinations'
import { useTranslate } from '@/i18n/use-translate'
import { useBotHomeWorkspaces, useBots } from '@/lib/bot-catalog'
import { useBotGroups } from '@/lib/bot-group-list'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import type { BotAgent } from '../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { AssistantHubDialog } from './AssistantHubDialog'
import { ImBotModalMounts } from './ImBotModalMounts'
import { ImNavRail, type ImRailActiveDestination } from './ImNavRail'
import { ImWorkspaceShell } from './ImWorkspaceShell'
import { useExternalBots } from './external-bots/use-external-bots'
import { ImOnboardingTourHost, replayImOnboardingTour } from './onboarding/ImOnboardingTourHost'
import { useSocialRailBadges } from './social/social-rail-badges'
import { closeNativeOverlayPages, useAlignAwayFromBotHome } from './im-host-workspace-alignment'
import {
  DEFAULT_SPLIT_RATIO,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  useImShellStore
} from './store/use-im-shell-store'
import './im-shell-overrides.css'

const LOCAL_ONLY_BOT_HOSTS = [LOCAL_EXECUTION_HOST_ID] as const

export function ImShellHost({ devShell }: { devShell: React.ReactNode }): React.JSX.Element {
  const t = useTranslate()
  const groups = useBotGroups()
  const bots = useBots()
  const {
    agents: externalAgents,
    gatewayStatus,
    loaded: externalLoaded,
    refresh: refreshExternal
  } = useExternalBots()
  const homes = useBotHomeWorkspaces(bots, groups)
  const socialBadges = useSocialRailBadges()

  const mode = useImShellStore((state) => state.mode)
  const navSection = useImShellStore((state) => state.navSection)
  const setNavSection = useImShellStore((state) => state.setNavSection)
  const splitRatio = useImShellStore((state) => state.splitRatio)
  const hasActivatedDevShell = useImShellStore((state) => state.hasActivatedDevShell)
  const returnModeAfterSettings = useImShellStore((state) => state.returnModeAfterSettings)
  const beginSettingsOverlay = useImShellStore((state) => state.beginSettingsOverlay)
  const assistantHubTab = useImShellStore((state) => state.assistantHubTab)
  const openAssistantHub = useImShellStore((state) => state.openAssistantHub)
  const closeAssistantHub = useImShellStore((state) => state.closeAssistantHub)
  const setMode = useImShellStore((state) => state.setMode)
  const setActiveConversation = useImShellStore((state) => state.setActiveConversation)
  const toggleWorkbenchMode = useImShellStore((state) => state.toggleWorkbenchMode)
  const setSplitRatio = useImShellStore((state) => state.setSplitRatio)
  const finishSettingsOverlay = useImShellStore((state) => state.finishSettingsOverlay)

  const activeView = useAppStore((state) => state.activeView)
  const showTasksButton = useAppStore((state) => state.settings?.showTasksButton !== false)
  const showAutomationsButton = useAppStore(
    (state) => state.settings?.showAutomationsButton !== false
  )
  const isSettingsView = activeView === 'settings'
  const isNativeRailPage =
    activeView === 'tasks' ||
    activeView === 'automations' ||
    activeView === 'skills' ||
    activeView === 'artifacts'

  const contentHostRef = useRef<HTMLDivElement | null>(null)
  const devContainerRef = useRef<HTMLDivElement | null>(null)
  const dragPointerIdRef = useRef<number | null>(null)
  const dragGrabOffsetRef = useRef(0)
  const dragHostBoundsRef = useRef<{ left: number; width: number } | null>(null)
  const dragLatestRatioRef = useRef<number | null>(null)
  const [isDraggingSplit, setIsDraggingSplit] = useState(false)
  const [railNewBotOpen, setRailNewBotOpen] = useState(false)
  const [railInitialAgent, setRailInitialAgent] = useState<BotAgent | undefined>(undefined)
  const alignAwayFromBotHome = useAlignAwayFromBotHome(bots, groups)

  const unreadTotal = useMemo(() => {
    const homesById = new Map(homes.map((home) => [home.id, home]))
    let total = 0
    for (const group of groups) {
      const homeUnread = homesById.get(group.folderWorkspaceId)?.isUnread ? 1 : 0
      total += Math.max(group.unreadCount ?? 0, homeUnread)
    }
    for (const bot of bots) {
      if (homesById.get(bot.folderWorkspaceId)?.isUnread) {
        total += 1
      }
    }
    return total
  }, [bots, groups, homes])

  const openLocalBotCreate = useCallback((agent?: BotAgent) => {
    setRailInitialAgent(agent)
    setRailNewBotOpen(true)
  }, [])

  const handleSelectChats = useCallback(() => {
    closeNativeOverlayPages()
    setNavSection('chats')
    if (mode === 'dev') {
      setMode('im')
    } else if (returnModeAfterSettings) {
      setMode(mode)
    }
  }, [mode, returnModeAfterSettings, setMode, setNavSection])

  const handleSelectContacts = useCallback(() => {
    closeNativeOverlayPages()
    setNavSection('contacts')
    if (mode === 'dev') {
      setMode('im')
    } else if (returnModeAfterSettings) {
      setMode(mode)
    }
  }, [mode, returnModeAfterSettings, setMode, setNavSection])

  const handleSelectProjects = useCallback(() => {
    closeNativeOverlayPages()
    alignAwayFromBotHome()
    setMode('dev')
  }, [alignAwayFromBotHome, setMode])

  const handleSelectNativePage = useCallback(
    (destination: 'tasks' | 'automations') => {
      if (useAppStore.getState().activeView !== destination) {
        closeNativeOverlayPages()
      }
      setMode('dev')
      activateRailDestination(destination)
    },
    [setMode]
  )

  const handleOpenSettings = useCallback(() => {
    const appStore = useAppStore.getState()
    if (appStore.activeView !== 'settings') {
      beginSettingsOverlay()
    }
    appStore.openSettingsPage()
  }, [beginSettingsOverlay])

  const handleOpenShortcuts = useCallback(() => {
    const appStore = useAppStore.getState()
    if (appStore.activeView !== 'settings') {
      beginSettingsOverlay()
    }
    appStore.openSettingsTarget({ pane: 'shortcuts', repoId: null })
    appStore.openSettingsPage()
  }, [beginSettingsOverlay])

  // Restore the prior IM, Split, or Projects mode once Settings closes.
  useEffect(() => {
    if (!isSettingsView && returnModeAfterSettings) {
      finishSettingsOverlay()
    }
  }, [finishSettingsOverlay, isSettingsView, returnModeAfterSettings])

  // Global Cmd/Ctrl+Shift+D toggles between IM and Projects (dev) modes.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing || event.altKey) {
        return
      }
      const primary = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      if (!primary || !event.shiftKey || event.code !== 'KeyD') {
        return
      }
      event.preventDefault()
      closeNativeOverlayPages()
      if (useImShellStore.getState().mode === 'im') {
        alignAwayFromBotHome()
      }
      toggleWorkbenchMode()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [alignAwayFromBotHome, toggleWorkbenchMode])

  // Return to Chats if the active native rail page is hidden by settings or removed (e.g. Mobile).
  useEffect(() => {
    const hiddenActiveRailPage =
      activeView === 'mobile' ||
      (activeView === 'tasks' && !showTasksButton) ||
      (activeView === 'automations' && !showAutomationsButton)
    if (!hiddenActiveRailPage) {
      return
    }
    closeNativeOverlayPages()
    setNavSection('chats')
    setMode('im')
  }, [activeView, setMode, setNavSection, showAutomationsButton, showTasksButton])

  const devShellVisible = isSettingsView || isNativeRailPage || mode !== 'im'
  const imShellMounted = !isSettingsView && !isNativeRailPage && mode !== 'dev'
  const imShellVisible = imShellMounted
  const shouldMountDevShell = hasActivatedDevShell || devShellVisible
  const isSplit = !isSettingsView && !isNativeRailPage && mode === 'split'

  const activeDestination: ImRailActiveDestination = isSettingsView
    ? 'settings'
    : activeView === 'tasks'
      ? 'tasks'
      : activeView === 'automations'
        ? 'automations'
        : mode === 'dev'
          ? 'projects'
          : navSection === 'contacts'
            ? 'contacts'
            : 'chats'

  // Apply inert to hidden devShell so keyboard focus never wanders into hidden PTYs/editors.
  useEffect(() => {
    const node = devContainerRef.current
    if (!node) {
      return
    }
    if (devShellVisible) {
      node.removeAttribute('inert')
    } else {
      node.setAttribute('inert', '')
    }
  }, [devShellVisible, shouldMountDevShell])

  // 1:1 pointer-capture split dragging caching host bounds on pointerdown and persisting on release.
  const handleSplitPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const separatorRect = event.currentTarget.getBoundingClientRect()
    const hostRect = contentHostRef.current?.getBoundingClientRect() ?? null
    dragHostBoundsRef.current =
      hostRect && hostRect.width > 0 ? { left: hostRect.left, width: hostRect.width } : null
    dragLatestRatioRef.current = null
    dragGrabOffsetRef.current = event.clientX - separatorRect.left
    dragPointerIdRef.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    setIsDraggingSplit(true)
  }, [])

  const handleSplitPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current !== event.pointerId) {
        return
      }
      const bounds = dragHostBoundsRef.current
      if (!bounds || bounds.width <= 0) {
        return
      }
      const adjustedX = event.clientX - dragGrabOffsetRef.current - bounds.left
      const nextRatio = adjustedX / bounds.width
      dragLatestRatioRef.current = nextRatio
      setSplitRatio(nextRatio, { persist: false })
    },
    [setSplitRatio]
  )

  const handleSplitPointerEnd = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current !== event.pointerId) {
        return
      }
      dragPointerIdRef.current = null
      dragHostBoundsRef.current = null
      const latestRatio = dragLatestRatioRef.current
      dragLatestRatioRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      setIsDraggingSplit(false)
      if (latestRatio !== null) {
        setSplitRatio(latestRatio, { persist: true })
      }
    },
    [setSplitRatio]
  )

  const handleSplitKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setSplitRatio(splitRatio - 0.02)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setSplitRatio(splitRatio + 0.02)
      } else if (event.key === 'Home') {
        event.preventDefault()
        setSplitRatio(MIN_SPLIT_RATIO)
      } else if (event.key === 'End') {
        event.preventDefault()
        setSplitRatio(MAX_SPLIT_RATIO)
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        setSplitRatio(DEFAULT_SPLIT_RATIO)
      }
    },
    [setSplitRatio, splitRatio]
  )

  return (
    <div
      data-slot="im-shell-host"
      data-im-mode={mode}
      className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden"
    >
      <ImNavRail
        unreadTotal={unreadTotal + socialBadges.unreadMessages}
        contactsBadge={socialBadges.pendingFriendRequests}
        activeDestination={activeDestination}
        onSelectChats={handleSelectChats}
        onSelectProjects={handleSelectProjects}
        onSelectTasks={() => handleSelectNativePage('tasks')}
        onSelectAutomations={() => handleSelectNativePage('automations')}
        onSelectContacts={handleSelectContacts}
        onCreateBot={() => openAssistantHub('local')}
        onOpenSettings={handleOpenSettings}
        onOpenShortcuts={handleOpenShortcuts}
        onReplayOnboarding={replayImOnboardingTour}
      />

      <div
        ref={contentHostRef}
        className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden"
      >
        {imShellMounted ? (
          <div
            style={isSplit ? { width: `${Math.round(splitRatio * 100)}%` } : undefined}
            aria-hidden={!imShellVisible}
            className={cn(
              'flex h-full min-h-0 min-w-0',
              isSplit ? 'min-w-[280px] shrink-0' : 'flex-1',
              !imShellVisible && 'hidden'
            )}
          >
            <ImWorkspaceShell
              isVisible={imShellVisible}
              reserveWindowControls={!isSplit}
              groups={groups}
              bots={bots}
              externalAgents={externalAgents}
              gatewayStatus={gatewayStatus}
              homes={homes}
              onRefreshExternal={refreshExternal}
            />
          </div>
        ) : null}

        {isSplit ? (
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label={t('imShell.host.resizeSplit', 'Resize chat and workbench split')}
            aria-valuenow={Math.round(splitRatio * 100)}
            aria-valuemin={Math.round(MIN_SPLIT_RATIO * 100)}
            aria-valuemax={Math.round(MAX_SPLIT_RATIO * 100)}
            onPointerDown={handleSplitPointerDown}
            onPointerMove={handleSplitPointerMove}
            onPointerUp={handleSplitPointerEnd}
            onPointerCancel={handleSplitPointerEnd}
            onLostPointerCapture={handleSplitPointerEnd}
            onKeyDown={handleSplitKeyDown}
            className={cn(
              'w-1 shrink-0 cursor-col-resize touch-none select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isDraggingSplit ? 'bg-ring' : 'bg-border/80 hover:bg-ring'
            )}
          />
        ) : null}

        {shouldMountDevShell ? (
          <div
            ref={devContainerRef}
            data-im-dev-embedded="true"
            aria-hidden={!devShellVisible}
            className={cn(
              'relative flex h-full min-h-0 min-w-0 flex-1',
              !devShellVisible && 'hidden'
            )}
          >
            {devShell}
          </div>
        ) : null}
      </div>

      <AssistantHubDialog
        open={assistantHubTab !== null}
        initialTab={assistantHubTab ?? 'local'}
        externalAgents={externalAgents}
        gatewayStatus={gatewayStatus}
        onOpenChange={(open) => {
          if (!open) {
            closeAssistantHub()
          }
        }}
        onPickLocalAgent={(agent) => openLocalBotCreate(agent)}
        onCreateBlankLocal={() => openLocalBotCreate(undefined)}
        onRefreshExternal={refreshExternal}
      />

      <LazyNewBotDialog
        open={railNewBotOpen}
        hosts={LOCAL_ONLY_BOT_HOSTS}
        initialAgent={railInitialAgent}
        onOpenChange={(open) => {
          setRailNewBotOpen(open)
          if (!open) {
            setRailInitialAgent(undefined)
          }
        }}
        onCreated={(bot) => {
          setNavSection('chats')
          setActiveConversation({ kind: 'bot', botId: bot.id, hostId: bot.hostId })
          if (mode === 'dev') {
            setMode('im')
          }
        }}
      />

      {!shouldMountDevShell ? <ImBotModalMounts /> : null}

      <ImOnboardingTourHost
        hasExistingWorkspaceData={bots.length > 0 || externalAgents.length > 0 || groups.length > 0}
        externalLoaded={externalLoaded}
        showTasksButton={showTasksButton}
        showAutomationsButton={showAutomationsButton}
        isSettingsView={isSettingsView}
        isNativeRailPage={isNativeRailPage}
        railNewBotOpen={railNewBotOpen}
      />
    </div>
  )
}
