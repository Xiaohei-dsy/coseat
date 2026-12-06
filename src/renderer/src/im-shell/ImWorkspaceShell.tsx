import React, { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { isOrcaWindowForegroundFocused } from '@/attention/orca-window-foreground-focus'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import { useAppStore } from '@/store'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import {
  externalDirectMember,
  type ExternalAgentRecord,
  type ExternalGatewayStatus
} from '../../../shared/external-agents/external-agent-types'
import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import type { ImContactAssistant } from './ImContactsDirectory'
import { ImConversationSidebar } from './ImConversationSidebar'
import { ImConversationStage } from './ImConversationStage'
import { ImGroupModalsHost } from './ImGroupModalsHost'
import { ImInspectorDrawer } from './ImInspectorDrawer'
import { ImDemoInspectorDrawer } from './demo/ImDemoInspectorDrawer'
import { getVisibleDemoConversations } from './demo/demo-conversations-data'
import type { DemoConversationId } from './demo/demo-conversations-types'
import { openOrCreateExternalDirectChat } from './external-bots/use-external-bots'
import { ImOnboardingSidebarChecklist } from './onboarding/ImOnboardingSidebarChecklist'
import { ImCloudInspectorPanel, ImCloudStagePanel } from './social/ImCloudPanels'
import { ImSocialModalsHost } from './social/ImSocialModalsHost'
import {
  resolveWorkspaceConversation,
  useImWorkspaceSocialBridge
} from './social/use-im-workspace-social-bridge'
import { useImShellStore } from './store/use-im-shell-store'
import { useImGroupEditorGate } from './use-im-group-editor-gate'

// Shell width (excluding 84px rail): <1036px corresponds to <1120px window; <676px to <760px window.
const OVERLAY_INSPECTOR_SHELL_BREAKPOINT = 1036
const COMPACT_SIDEBAR_SHELL_BREAKPOINT = 676

export function ImWorkspaceShell({
  isVisible,
  reserveWindowControls,
  groups,
  bots,
  externalAgents,
  gatewayStatus,
  homes,
  onRefreshExternal
}: {
  isVisible: boolean
  reserveWindowControls: boolean
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  gatewayStatus: ExternalGatewayStatus | null
  homes: readonly FolderWorkspace[]
  onRefreshExternal: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const activeConversation = useImShellStore((state) => state.activeConversation)
  const setActiveConversation = useImShellStore((state) => state.setActiveConversation)
  const dismissedDemoIds = useImShellStore((state) => state.dismissedDemoIds)
  const dismissDemoConversation = useImShellStore((state) => state.dismissDemoConversation)
  const restoreDemoConversation = useImShellStore((state) => state.restoreDemoConversation)
  const navSection = useImShellStore((state) => state.navSection)
  const setNavSection = useImShellStore((state) => state.setNavSection)
  const inspectorOpen = useImShellStore((state) => state.inspectorOpen)
  const setInspectorOpen = useImShellStore((state) => state.setInspectorOpen)
  const sidebarWidth = useImShellStore((state) => state.sidebarWidth)
  const setSidebarWidth = useImShellStore((state) => state.setSidebarWidth)
  const mode = useImShellStore((state) => state.mode)
  const openAssistantHub = useImShellStore((state) => state.openAssistantHub)

  const shellRef = useRef<HTMLDivElement | null>(null)
  const [shellWidth, setShellWidth] = useState(0)
  const {
    social,
    addFriendModal,
    setAddFriendModal,
    cloudGroupModal,
    setCloudGroupModal,
    reportTarget,
    setReportTarget,
    sidebarSocialProps,
    handleSignInCloud,
    handleOpenFriendDm,
    openCloudGroupOrSignIn,
    selectConversationWithTopicRouting
  } = useImWorkspaceSocialBridge(groups.length, setActiveConversation)
  const {
    groupEditor,
    setGroupEditor,
    guestGroupGateOpen,
    eligibleLocalGroupCount,
    requestCreateGroup,
    closeGuestGroupGate,
    handleGuestGateSignedIn
  } = useImGroupEditorGate({
    groups,
    upgradedLocalGroupIds: sidebarSocialProps.upgradedLocalGroupIds,
    socialSignedIn: social.snapshot.signedIn,
    onSyncSocialAfterSignIn: social.syncAll
  })

  const gatewayBaseUrl = gatewayStatus?.effectivePublicBaseUrl ?? null

  useEffect(() => {
    const node = shellRef.current
    if (!node) {
      return
    }
    const updateWidth = () => {
      const next = Math.round(node.getBoundingClientRect().width)
      setShellWidth((prev) => (prev === next ? prev : next))
    }
    updateWidth()
    if (typeof ResizeObserver !== 'function') {
      window.addEventListener('resize', updateWidth)
      return () => window.removeEventListener('resize', updateWidth)
    }
    const observer = new ResizeObserver(updateWidth)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const isOverlayInspector = shellWidth > 0 && shellWidth < OVERLAY_INSPECTOR_SHELL_BREAKPOINT
  const effectiveSidebarWidth = useMemo(() => {
    if (mode === 'split') {
      return Math.min(sidebarWidth, 232)
    }
    if (shellWidth > 0 && shellWidth < COMPACT_SIDEBAR_SHELL_BREAKPOINT) {
      return Math.min(sidebarWidth, Math.max(188, Math.floor(shellWidth * 0.42)))
    }
    return sidebarWidth
  }, [mode, shellWidth, sidebarWidth])

  useEffect(() => {
    if (!inspectorOpen || !isOverlayInspector || mode !== 'im') {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setInspectorOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inspectorOpen, isOverlayInspector, mode, setInspectorOpen])

  const visibleDemos = useMemo(
    () => getVisibleDemoConversations(intlLocale, dismissedDemoIds),
    [dismissedDemoIds, intlLocale]
  )

  const primaryRealGroup = useMemo(
    () => groups.find((group) => !externalDirectMember(group)) ?? groups[0] ?? null,
    [groups]
  )
  const hasRealAssistants = bots.length > 0 || externalAgents.length > 0

  const resolved = useMemo(
    () =>
      resolveWorkspaceConversation({
        activeConversation,
        groups,
        bots,
        visibleDemos,
        cloudConversations: social.snapshot.conversations,
        upgradeLinks: social.snapshot.upgradeLinks
      }),
    [
      activeConversation,
      bots,
      groups,
      social.snapshot.conversations,
      social.snapshot.upgradeLinks,
      visibleDemos
    ]
  )

  const activeFolderWorkspaceId =
    resolved.group?.folderWorkspaceId ?? resolved.bot?.folderWorkspaceId
  const activeHostId = resolved.group?.hostId ?? resolved.bot?.hostId
  const activeIsUnread = Boolean(
    activeFolderWorkspaceId && homes.some((h) => h.id === activeFolderWorkspaceId && h.isUnread)
  )
  useEffect(() => {
    if (!isVisible || !activeIsUnread || !activeFolderWorkspaceId || !activeHostId) {
      return
    }
    const clearUnread = () => {
      if (isOrcaWindowForegroundFocused()) {
        useAppStore
          .getState()
          .setWorkspaceUnreadByUser(
            folderWorkspaceKey(activeFolderWorkspaceId),
            false,
            activeHostId
          )
      }
    }
    clearUnread()
    window.addEventListener('focus', clearUnread)
    document.addEventListener('visibilitychange', clearUnread)
    return () => {
      window.removeEventListener('focus', clearUnread)
      document.removeEventListener('visibilitychange', clearUnread)
    }
  }, [activeFolderWorkspaceId, activeHostId, activeIsUnread, isVisible])

  const effectiveConversation = resolved.cloud
    ? ({ kind: 'cloud', conversationId: resolved.cloud.id } as const)
    : resolved.group
      ? ({ kind: 'group', roomId: resolved.group.id } as const)
      : resolved.bot
        ? ({ kind: 'bot', botId: resolved.bot.id, hostId: resolved.bot.hostId } as const)
        : resolved.demo
          ? ({ kind: 'demo', demoId: resolved.demo.id } as const)
          : null

  const handleDismissDemo = (demoId: DemoConversationId): void => {
    const target = visibleDemos.find((demo) => demo.id === demoId)
    dismissDemoConversation(demoId)
    if (target) {
      toast(
        t('imShell.demo.dismissedToast', 'Removed example "{{title}}"', { title: target.title }),
        {
          action: {
            label: t('imShell.demo.undo', 'Undo'),
            onClick: () => restoreDemoConversation(demoId)
          }
        }
      )
    }
  }

  const handleSelectContactAssistant = (assistant: ImContactAssistant): void => {
    if (assistant.kind === 'bot') {
      setActiveConversation({ kind: 'bot', botId: assistant.bot.id, hostId: assistant.bot.hostId })
      return
    }
    void openOrCreateExternalDirectChat(assistant.agent, groups)
      .then((room) => setActiveConversation({ kind: 'group', roomId: room.id }))
      .catch((error) => toast.error(error instanceof Error ? error.message : String(error)))
  }

  const showInspector = inspectorOpen && mode === 'im'
  const inspectorDocked = showInspector && !isOverlayInspector
  const maxOverlayInspectorWidth = shellWidth > 0 ? Math.max(260, shellWidth - 48) : undefined

  return (
    <div
      ref={shellRef}
      data-slot="im-workspace-shell"
      className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden bg-background text-foreground"
    >
      <ImConversationSidebar
        groups={groups}
        bots={bots}
        externalAgents={externalAgents}
        homes={homes}
        demoConversations={visibleDemos}
        social={sidebarSocialProps}
        navSection={navSection}
        activeConversation={effectiveConversation}
        width={effectiveSidebarWidth}
        onResizeWidth={mode === 'im' ? setSidebarWidth : undefined}
        onSelectConversation={(next) =>
          selectConversationWithTopicRouting(next, groups, effectiveConversation)
        }
        onOpenAssistantProfile={handleSelectContactAssistant}
        onNewGroup={requestCreateGroup}
        onOpenAddAssistant={() => openAssistantHub('local')}
        onDismissDemo={handleDismissDemo}
        footerSlot={
          <ImOnboardingSidebarChecklist
            groups={groups}
            bots={bots}
            externalAgents={externalAgents}
            cloudConversations={social.snapshot.conversations}
            primaryRealGroup={primaryRealGroup}
            signedIn={social.snapshot.signedIn}
            onCreateGroup={() => requestCreateGroup()}
            onSignIn={handleSignInCloud}
          />
        }
      />

      {resolved.cloud ? (
        <ImCloudStagePanel
          conversation={resolved.cloud}
          social={social}
          bots={bots}
          inspectorOpen={inspectorOpen}
          reserveWindowControls={reserveWindowControls && !inspectorDocked}
          onToggleInspector={() => setInspectorOpen(!inspectorOpen)}
          onReportTarget={setReportTarget}
        />
      ) : (
        <ImConversationStage
          activeGroup={resolved.group}
          activeBot={resolved.bot}
          activeDemo={resolved.demo}
          primaryRealGroup={primaryRealGroup}
          hasRealAssistants={hasRealAssistants}
          bots={bots}
          externalAgents={externalAgents}
          isVisible={isVisible}
          reserveWindowControls={reserveWindowControls && !inspectorDocked}
          onOpenAssistantHub={(tab) => openAssistantHub(tab)}
          onNewGroup={() => requestCreateGroup()}
          onOpenRealGroup={(roomId) => setActiveConversation({ kind: 'group', roomId })}
          onDismissDemo={handleDismissDemo}
          onUpgradeLocalGroup={(localGroup) => openCloudGroupOrSignIn(localGroup)}
        />
      )}

      {showInspector && isOverlayInspector ? (
        <div
          aria-hidden="true"
          onClick={() => setInspectorOpen(false)}
          className="absolute inset-0 z-20 bg-background/40"
        />
      ) : null}

      {showInspector ? (
        resolved.cloud ? (
          <ImCloudInspectorPanel
            conversation={resolved.cloud}
            social={social}
            bots={bots}
            externalAgents={externalAgents}
            overlay={isOverlayInspector}
            maxOverlayWidth={maxOverlayInspectorWidth}
            onClose={() => setInspectorOpen(false)}
            onCreateGroupWithFriend={(friendId) =>
              setCloudGroupModal({ open: true, upgradeFrom: null, initialFriendIds: [friendId] })
            }
            onReportTarget={setReportTarget}
          />
        ) : resolved.demo ? (
          <ImDemoInspectorDrawer
            demo={resolved.demo}
            overlay={isOverlayInspector}
            maxOverlayWidth={maxOverlayInspectorWidth}
            reserveWindowControls={reserveWindowControls}
            onDismissDemo={handleDismissDemo}
            onClose={() => setInspectorOpen(false)}
          />
        ) : (
          <ImInspectorDrawer
            activeGroup={resolved.group}
            activeBot={resolved.bot}
            bots={bots}
            externalAgents={externalAgents}
            gatewayBaseUrl={gatewayBaseUrl}
            overlay={isOverlayInspector}
            maxOverlayWidth={maxOverlayInspectorWidth}
            reserveWindowControls={reserveWindowControls}
            onManageGroup={(group) => setGroupEditor({ mode: 'edit', group })}
            onNewGroupWithExternal={(agentId) => requestCreateGroup({ externalIds: [agentId] })}
            onNewGroupWithLocal={(bot) =>
              requestCreateGroup(
                bot.hostId === LOCAL_EXECUTION_HOST_ID
                  ? { localBotIds: [bot.id] }
                  : { remoteBotKeys: [botRefKey(bot)] }
              )
            }
            onRefreshExternal={onRefreshExternal}
            onClose={() => setInspectorOpen(false)}
          />
        )
      ) : null}

      <ImGroupModalsHost
        groupEditor={groupEditor}
        guestGroupGateOpen={guestGroupGateOpen}
        eligibleLocalGroupCount={eligibleLocalGroupCount}
        bots={bots}
        externalAgents={externalAgents}
        friends={social.snapshot.friends}
        onCloseGroupEditor={() => setGroupEditor(null)}
        onSavedGroup={(savedGroup) => {
          setNavSection('chats')
          setActiveConversation({ kind: 'group', roomId: savedGroup.id })
        }}
        onCreateCloudGroup={social.snapshot.signedIn ? social.createGroup : undefined}
        onCloudGroupCreated={(conv) => {
          setNavSection('chats')
          setActiveConversation({ kind: 'cloud', conversationId: conv.id })
        }}
        onOpenAssistantHub={(tab) => {
          setGroupEditor(null)
          openAssistantHub(tab)
        }}
        onCloseGuestGroupGate={closeGuestGroupGate}
        onGuestGateSignedIn={handleGuestGateSignedIn}
      />
      <ImSocialModalsHost
        social={social}
        bots={bots}
        externalAgents={externalAgents}
        addFriendModal={addFriendModal}
        cloudGroupModal={cloudGroupModal}
        reportTarget={reportTarget}
        onCloseAddFriend={() => setAddFriendModal((prev) => ({ ...prev, open: false }))}
        onCloseCloudGroup={() => setCloudGroupModal((prev) => ({ ...prev, open: false }))}
        onCloseReport={() => setReportTarget(null)}
        onSignInCloud={handleSignInCloud}
        onOpenFriendDm={handleOpenFriendDm}
        onCloudGroupCreated={(conv) => {
          setNavSection('chats')
          setActiveConversation({ kind: 'cloud', conversationId: conv.id })
        }}
      />
    </div>
  )
}
