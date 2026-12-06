import React, { useCallback, useEffect, useMemo } from 'react'
import { PanelRight, Trash2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { BotGroupChat } from '@/components/bots/BotGroupChat'
import { useTranslate } from '@/i18n/use-translate'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { botGroupMemberBots } from '../../../shared/bots/bot-sidebar-entries'
import {
  externalDirectMember,
  type ExternalAgentRecord
} from '../../../shared/external-agents/external-agent-types'
import type { GroupWorkspaceState } from '../../../shared/external-agents/group-workspace-types'
import type { AssistantHubTab } from './AssistantHubDialog'
import { ImEmptyWorkspaceState } from './ImEmptyWorkspaceState'
import { ImDemoConversationStage } from './demo/ImDemoConversationStage'
import {
  demoMembersToGroupExternalMembers,
  type DemoConversationId,
  type DemoConversationSpec
} from './demo/demo-conversations-types'
import { ExternalDirectStageHeader } from './external-bots/ExternalDirectChatParts'
import { BotDirectChatStage } from './messages/BotDirectChatStage'
import { ImBotSessionControls } from './messages/ImBotSessionControls'
import { ImGroupAvatar } from './messages/ImGroupAvatar'
import { ImGroupThreadControls, ImGroupTopicStrip } from './messages/ImGroupThreadControls'
import { resolveEffectiveGroupThreadId } from './messages/group-thread-resolution'
import {
  IM_GROUP_PRESENTATION,
  ImChatPresentationContext
} from './messages/im-chat-presentation-context'
import { useImShellStore } from './store/use-im-shell-store'

const EMPTY_BOTS: readonly Bot[] = []

export function ImConversationStage({
  activeGroup,
  activeBot,
  activeDemo = null,
  primaryRealGroup = null,
  hasRealAssistants = false,
  bots,
  externalAgents,
  isVisible,
  reserveWindowControls,
  onOpenAssistantHub,
  onNewGroup,
  onOpenRealGroup,
  onDismissDemo,
  onUpgradeLocalGroup
}: {
  activeGroup: BotGroup | null
  activeBot: Bot | null
  activeDemo?: DemoConversationSpec | null
  primaryRealGroup?: BotGroup | null
  hasRealAssistants?: boolean
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  isVisible: boolean
  reserveWindowControls: boolean
  onOpenAssistantHub: (tab: AssistantHubTab) => void
  onNewGroup: () => void
  onOpenRealGroup?: (roomId: string) => void
  onDismissDemo?: (demoId: DemoConversationId) => void
  onUpgradeLocalGroup?: (group: BotGroup) => void
}): React.JSX.Element {
  const t = useTranslate()
  const mode = useImShellStore((state) => state.mode)
  const inspectorOpen = useImShellStore((state) => state.inspectorOpen)
  const setInspectorOpen = useImShellStore((state) => state.setInspectorOpen)
  const toggleInspector = useImShellStore((state) => state.toggleInspector)
  const openGroupWorkspaceFiles = useImShellStore((state) => state.openGroupWorkspaceFiles)
  const setGroupWorkspaceState = useImShellStore((state) => state.setGroupWorkspaceState)
  const setMode = useImShellStore((state) => state.setMode)

  const groupMembers = useMemo(
    () => (activeGroup ? botGroupMemberBots(activeGroup, bots) : []),
    [activeGroup, bots]
  )
  const directExternalMember = externalDirectMember(activeGroup)
  const multiGroupId = activeGroup && !directExternalMember ? activeGroup.id : null
  const activeWs = useImShellStore((state) =>
    multiGroupId ? (state.groupWorkspacesById[multiGroupId] ?? null) : null
  )
  const selectedGroupThreadId = useImShellStore((state) =>
    multiGroupId ? (state.activeGroupThreadById[multiGroupId] ?? null) : null
  )
  const effectiveGroupThreadId = multiGroupId
    ? resolveEffectiveGroupThreadId(activeGroup, selectedGroupThreadId)
    : null
  const effectiveGroupRoomId = activeGroup ? (effectiveGroupThreadId ?? activeGroup.id) : null

  useEffect(() => {
    if (!multiGroupId) {
      return
    }
    let cancelled = false
    void callRuntimeRpc<{ workspace: GroupWorkspaceState }>(
      ownBotHost().target,
      'bots.groups.workspace.get',
      { groupId: multiGroupId }
    )
      .then(({ workspace }) => {
        if (!cancelled) {
          setGroupWorkspaceState(multiGroupId, workspace)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [multiGroupId, setGroupWorkspaceState])

  const groupPresentation = useMemo(() => {
    if (!multiGroupId) {
      return {
        ...IM_GROUP_PRESENTATION,
        hideWorkspaceFooter: true
      }
    }
    const linked = activeWs?.linkedProjectPath ?? null
    const linkedName = linked
      ? linked.replace(/\\/g, '/').replace(/\/+$/, '').split('/').at(-1) || linked
      : null
    const targetScope: 'shared' | 'project' =
      linked && activeWs?.linkedProjectExists ? 'project' : 'shared'
    return {
      ...IM_GROUP_PRESENTATION,
      groupWorkspace: {
        label: linkedName ?? t('imShell.groupWorkspace.sharedFolderHeading', 'Shared files'),
        tooltip:
          linked ??
          activeWs?.sharedDir ??
          t('imShell.groupWorkspace.sharedFolderHeading', 'Shared files'),
        onClick: () => openGroupWorkspaceFiles(targetScope)
      }
    }
  }, [activeWs, multiGroupId, openGroupWorkspaceFiles, t])

  const handleOpenDev = useCallback(() => {
    setMode('dev')
  }, [setMode])

  const isSplit = mode === 'split'

  const handleToggleInspector = useCallback(() => {
    if (isSplit) {
      setMode('im')
      setInspectorOpen(true)
      return
    }
    toggleInspector()
  }, [isSplit, setInspectorOpen, setMode, toggleInspector])

  const hasSelection = activeGroup !== null || activeBot !== null || activeDemo !== null
  const inspectorToggleLabel =
    inspectorOpen && !isSplit
      ? t('imShell.stage.hideInspector', 'Hide details')
      : t('imShell.stage.showInspector', 'Show details')

  return (
    <main
      data-slot="im-conversation-stage"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-(--im-stage-surface)"
    >
      {/* Unified 52px macOS toolbar aligned horizontally with sidebar and inspector headers */}
      <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-(--im-hairline) bg-(--im-stage-surface) px-5 select-none">
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
          {activeDemo ? (
            <>
              <ImGroupAvatar
                groupId={`demo:${activeDemo.id}`}
                localMembers={EMPTY_BOTS}
                externalMembers={demoMembersToGroupExternalMembers(activeDemo.members)}
                className="size-8 shrink-0"
                slot={32}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm font-semibold leading-tight tracking-[-0.015em] text-foreground">
                    {activeDemo.title}
                  </h1>
                  <span className="shrink-0 rounded-md border border-status-warning-border bg-status-warning-background px-1.5 py-0.5 text-2xs font-medium leading-none text-status-warning-text">
                    {t('imShell.demo.badge', 'Example')}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
                  {activeDemo.subtitle}
                </p>
              </div>
            </>
          ) : activeGroup && directExternalMember ? (
            <ExternalDirectStageHeader
              member={directExternalMember}
              externalAgents={externalAgents}
            />
          ) : activeGroup ? (
            <>
              <ImGroupAvatar
                groupId={activeGroup.id}
                localMembers={groupMembers}
                externalMembers={activeGroup.externalMembers}
                className="size-8 shrink-0"
                slot={32}
              />
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold leading-tight tracking-[-0.015em] text-foreground">
                  {activeGroup.name}
                </h1>
                <p className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
                  {t('imShell.stage.groupRosterLine', '{{count}} assistants · 1 person', {
                    count: groupMembers.length + (activeGroup.externalMembers?.length ?? 0)
                  })}
                </p>
              </div>
              <ImGroupThreadControls group={activeGroup} />
            </>
          ) : activeBot ? (
            <>
              <BotAvatar
                bot={activeBot}
                className="size-8 shrink-0 rounded-full border border-border/80 bg-background text-xs shadow-xs"
              />
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold leading-tight tracking-[-0.015em] text-foreground">
                  {activeBot.name}
                </h1>
                <p className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
                  {botAgentLabel(activeBot.agent)} ·{' '}
                  {activeBot.paused
                    ? t('imShell.status.paused', 'Paused')
                    : t('imShell.status.ready', 'Ready')}
                </p>
              </div>
              <ImBotSessionControls bot={activeBot} />
            </>
          ) : (
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold leading-tight tracking-[-0.015em] text-foreground">
                {t('imShell.stage.defaultTitle', 'Multi-Assistant Workspace')}
              </h1>
              <p className="mt-0.5 truncate text-xs leading-tight text-muted-foreground">
                {t('imShell.stage.defaultSubtitle', 'Chat with assistants · code on demand')}
              </p>
            </div>
          )}
        </div>

        <div className="right-sidebar-header-no-drag flex shrink-0 items-center gap-1.5">
          {activeGroup && !directExternalMember && onUpgradeLocalGroup ? (
            <Button
              type="button"
              variant="outline"
              size="pill"
              data-slot="im-local-group-invite-friends"
              onClick={() => onUpgradeLocalGroup(activeGroup)}
            >
              <UserPlus aria-hidden="true" className="size-3.5" />
              {t('imShell.social.inviteFriends', 'Invite friends')}
            </Button>
          ) : null}

          {activeDemo && onDismissDemo ? (
            <Button
              type="button"
              variant="outline"
              size="pill"
              data-slot="im-demo-dismiss-button"
              onClick={() => onDismissDemo(activeDemo.id)}
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {t('imShell.demo.dismiss', 'Remove example')}
            </Button>
          ) : null}

          {hasSelection ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant={inspectorOpen && !isSplit ? 'secondary' : 'ghost-muted'}
                  size="icon-round"
                  aria-label={inspectorToggleLabel}
                  aria-pressed={inspectorOpen && !isSplit}
                  data-active={inspectorOpen && !isSplit ? 'true' : undefined}
                  onClick={handleToggleInspector}
                >
                  <PanelRight aria-hidden="true" className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                {inspectorToggleLabel}
              </TooltipContent>
            </Tooltip>
          ) : null}

          {reserveWindowControls ? (
            <div className="window-controls-titlebar-spacer shrink-0" aria-hidden="true" />
          ) : null}
        </div>
      </header>

      {activeGroup && !directExternalMember ? <ImGroupTopicStrip group={activeGroup} /> : null}

      {activeDemo ? (
        <ImDemoConversationStage
          key={activeDemo.id}
          demo={activeDemo}
          primaryRealGroup={primaryRealGroup}
          hasRealAssistants={hasRealAssistants}
          onOpenRealGroup={(roomId) => onOpenRealGroup?.(roomId)}
          onNewGroup={onNewGroup}
          onOpenAssistantHub={onOpenAssistantHub}
          onInspectFiles={() => {
            if (isSplit) {
              setMode('im')
            }
            setInspectorOpen(true)
          }}
        />
      ) : activeGroup && effectiveGroupRoomId ? (
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <ImChatPresentationContext.Provider value={groupPresentation}>
            <BotGroupChat
              key={effectiveGroupRoomId}
              roomId={effectiveGroupRoomId}
              tabId={`im-group:${effectiveGroupRoomId}`}
              isVisible={isVisible}
              isFocusedGroup={isVisible}
            />
          </ImChatPresentationContext.Provider>
        </div>
      ) : activeBot ? (
        <BotDirectChatStage
          key={`${activeBot.hostId}:${activeBot.id}`}
          bot={activeBot}
          isVisible={isVisible}
        />
      ) : (
        <ImEmptyWorkspaceState
          onNewGroup={onNewGroup}
          onOpenAssistantHub={onOpenAssistantHub}
          onOpenDev={handleOpenDev}
        />
      )}
    </main>
  )
}
