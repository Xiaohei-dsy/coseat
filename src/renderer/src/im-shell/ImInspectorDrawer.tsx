import React, { useMemo, useState } from 'react'
import { Folder, MessagesSquare, Pencil, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { BotGroupItemsPanel } from '@/components/bots/BotGroupItemsPanel'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import { botGroupMemberBots } from '../../../shared/bots/bot-sidebar-entries'
import { formatExternalPlatformName } from '../../../shared/external-agents/external-agent-presets'
import {
  externalDirectMember,
  type ExternalAgentRecord
} from '../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from './external-bots/ExternalAgentAvatar'
import { ExternalBotWakeConfig } from './external-bots/ExternalBotWakeConfig'
import {
  externalPresenceDotClass,
  formatExternalCompactStatus,
  resolveExternalPresence
} from './external-bots/external-agent-presence'
import { ExternalAgentProfileEditor } from './external-bots/ExternalAgentProfileEditor'
import { externalStatusLabel } from './external-bots/ExternalDirectChatParts'
import { ImDrawerResizeHandle } from './ImDrawerResizeHandle'
import { ImGroupThreadsPanel } from './ImGroupThreadsPanel'
import { ImLocalBotInspector } from './ImLocalBotInspector'
import {
  ImExternalWorkspacePermissionControl,
  useGroupExternalWorkspacePermissions
} from './group-workspace/ImExternalWorkspacePermissionSelect'
import { ImGroupWorkspacePanel } from './group-workspace/ImGroupWorkspacePanel'
import {
  DEFAULT_INSPECTOR_WIDTH,
  MAX_INSPECTOR_WIDTH,
  MIN_INSPECTOR_WIDTH,
  useImShellStore,
  type ImGroupInspectorTab
} from './store/use-im-shell-store'
import { handleHorizontalTabListKeyDown } from './tablist-keyboard-navigation'

const GROUP_INSPECTOR_TABS = [
  ['overview', Users, 'imShell.inspector.tabMembersItems', 'Members'],
  ['threads', MessagesSquare, 'imShell.inspector.tabThreads', 'Threads'],
  ['files', Folder, 'imShell.inspector.tabFiles', 'Files']
] as const
const GROUP_INSPECTOR_TAB_IDS: readonly ImGroupInspectorTab[] = ['overview', 'threads', 'files']

export function ImInspectorDrawer({
  activeGroup,
  activeBot,
  bots,
  externalAgents,
  gatewayBaseUrl,
  overlay = false,
  maxOverlayWidth,
  reserveWindowControls = false,
  onManageGroup,
  onNewGroupWithExternal,
  onNewGroupWithLocal,
  onRefreshExternal,
  onClose
}: {
  activeGroup: BotGroup | null
  activeBot: Bot | null
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  gatewayBaseUrl: string | null
  overlay?: boolean
  maxOverlayWidth?: number
  reserveWindowControls?: boolean
  onManageGroup: (group: BotGroup) => void
  onNewGroupWithExternal?: (agentId: string) => void
  onNewGroupWithLocal?: (bot: Bot) => void
  onRefreshExternal?: () => void
  onClose: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const inspectorWidth = useImShellStore((state) => state.inspectorWidth)
  const setInspectorWidth = useImShellStore((state) => state.setInspectorWidth)
  const groupTab = useImShellStore((state) => state.inspectorGroupTab)
  const setGroupTab = useImShellStore((state) => state.setInspectorGroupTab)
  const [editingProfile, setEditingProfile] = useState(false)

  const members = useMemo(
    () => (activeGroup ? botGroupMemberBots(activeGroup, bots) : []),
    [activeGroup, bots]
  )

  const externalById = useMemo(
    () => new Map<string, ExternalAgentRecord>(externalAgents.map((agent) => [agent.id, agent])),
    [externalAgents]
  )

  const directExternalMember = externalDirectMember(activeGroup)
  const directExternalLive = directExternalMember
    ? (externalById.get(directExternalMember.externalAgentId) ?? null)
    : null
  const directPlatform = directExternalLive?.platform ?? directExternalMember?.platform ?? ''
  const directPlatformName = directPlatform ? formatExternalPlatformName(directPlatform) : ''
  const directExternalStatus = externalStatusLabel(
    t,
    directExternalLive,
    directExternalMember?.checkinEveryMinutes
  )

  const externalMembers = activeGroup?.externalMembers ?? []
  const totalMembers = members.length + externalMembers.length
  const multiGroupId = activeGroup && !directExternalMember ? activeGroup.id : null
  const {
    permissions: remoteWorkspacePermissions,
    savingAgentId: savingWorkspaceAgentId,
    setPermission: setRemoteWorkspacePermission
  } = useGroupExternalWorkspacePermissions(multiGroupId)

  if (!activeGroup && !activeBot) {
    return null
  }

  const effectiveWidth =
    overlay && maxOverlayWidth ? Math.min(inspectorWidth, maxOverlayWidth) : inspectorWidth

  return (
    <aside
      data-slot="im-inspector-drawer"
      data-overlay={overlay ? 'true' : undefined}
      aria-label={t('imShell.inspector.ariaLabel', 'Conversation details')}
      style={{ width: effectiveWidth }}
      className={cn(
        'flex h-full shrink-0 flex-col border-l border-(--im-hairline) bg-(--im-inspector-surface) select-none animate-in fade-in-0 duration-150 motion-reduce:animate-none',
        overlay ? 'absolute inset-y-0 right-0 z-30 shadow-floating' : 'relative'
      )}
    >
      <ImDrawerResizeHandle
        ariaLabel={t('imShell.inspector.resizeAria', 'Resize details panel')}
        width={effectiveWidth}
        defaultWidth={DEFAULT_INSPECTOR_WIDTH}
        minWidth={MIN_INSPECTOR_WIDTH}
        maxWidth={overlay && maxOverlayWidth ? maxOverlayWidth : MAX_INSPECTOR_WIDTH}
        onResize={setInspectorWidth}
      />
      {activeGroup ? (
        <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-(--im-hairline) px-3">
          <span className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {!directExternalMember
              ? t('imShell.inspector.groupTitle', 'Group details')
              : t('imShell.inspector.botTitle', 'Assistant details')}
          </span>
          <div className="right-sidebar-header-no-drag flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('imShell.inspector.close', 'Close details')}
              onClick={onClose}
            >
              <X aria-hidden="true" className="size-3.5" />
            </Button>
            {reserveWindowControls ? (
              <div className="window-controls-titlebar-spacer shrink-0" aria-hidden="true" />
            ) : null}
          </div>
        </header>
      ) : null}

      {activeGroup && directExternalMember ? (
        <div className="scrollbar-sleek overscroll-contain flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-center gap-3">
            <ExternalAgentAvatar
              platform={directPlatform}
              avatar={directExternalLive?.avatar ?? directExternalMember.avatar}
              iconSize={24}
              className="size-12 rounded-full"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-foreground">
                {directExternalLive?.name ?? directExternalMember.name}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {directPlatformName} · {directExternalStatus}
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border bg-card p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {t('imShell.external.inspectorPlatform', 'Platform')}
              </span>
              <span className="font-medium text-foreground">{directPlatformName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {t('imShell.external.inspectorTransport', 'Connection')}
              </span>
              <span className="font-medium text-foreground">{directExternalStatus}</span>
            </div>
            {directExternalLive?.description ? (
              <div className="space-y-1 border-t border-border/60 pt-2">
                <div className="text-muted-foreground">
                  {t('imShell.external.profileRoleLabel', 'Identity & responsibilities')}
                </div>
                <p className="whitespace-pre-wrap text-foreground select-text">
                  {directExternalLive.description}
                </p>
              </div>
            ) : null}
          </div>

          {directExternalLive ? (
            <ExternalBotWakeConfig
              key={directExternalLive.id}
              agent={directExternalLive}
              gatewayBaseUrl={gatewayBaseUrl}
              onRefresh={() => onRefreshExternal?.()}
            />
          ) : null}

          {directExternalLive ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setEditingProfile(true)}
              >
                <Pencil className="size-3.5" />
                {t('imShell.external.editProfile', 'Edit profile')}
              </Button>
              <ExternalAgentProfileEditor
                agent={directExternalLive}
                open={editingProfile}
                onOpenChange={setEditingProfile}
                onSaved={() => onRefreshExternal?.()}
              />
            </>
          ) : null}

          {onNewGroupWithExternal ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => onNewGroupWithExternal(directExternalMember.externalAgentId)}
            >
              <Users className="size-4" />
              {t('imShell.external.createGroupWithAssistant', 'Start a group with this assistant')}
            </Button>
          ) : null}
        </div>
      ) : activeGroup ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            role="tablist"
            aria-label={t('imShell.inspector.groupTabsAria', 'Group inspector sections')}
            className="grid shrink-0 grid-cols-3 gap-1 border-b border-(--im-hairline) bg-muted/30 p-1.5"
          >
            {GROUP_INSPECTOR_TABS.map(([id, Icon, labelKey, defaultLabel]) => {
              const selected = groupTab === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  aria-selected={selected}
                  data-group-inspector-tab={id}
                  onClick={() => setGroupTab(id)}
                  onKeyDown={(event) =>
                    handleHorizontalTabListKeyDown(
                      event,
                      GROUP_INSPECTOR_TAB_IDS,
                      groupTab,
                      setGroupTab
                    )
                  }
                  className={cn(
                    'flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-2xs font-medium transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                    selected
                      ? 'bg-background text-foreground shadow-2xs ring-1 ring-border/70'
                      : 'text-muted-foreground hover:bg-muted/45 hover:text-foreground'
                  )}
                >
                  <Icon aria-hidden="true" className="size-3 shrink-0" />
                  <span className="truncate">{t(labelKey, defaultLabel)}</span>
                </button>
              )
            })}
          </div>

          {groupTab === 'files' ? (
            <ImGroupWorkspacePanel key={activeGroup.id} group={activeGroup} />
          ) : groupTab === 'threads' ? (
            <ImGroupThreadsPanel key={activeGroup.id} group={activeGroup} />
          ) : (
            <>
              <div className="shrink-0 space-y-2.5 border-b border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('imShell.inspector.membersHeading', 'Members ({{count}})', {
                      count: totalMembers
                    })}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => onManageGroup(activeGroup)}
                  >
                    <Users className="size-3" />
                    {t('imShell.actions.manage', 'Manage')}
                  </Button>
                </div>
                <ul className="scrollbar-sleek overscroll-contain flex max-h-48 flex-col gap-1.5 overflow-y-auto">
                  {members.map((member) => (
                    <li
                      key={`${member.hostId}:${member.id}`}
                      className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs"
                    >
                      <BotAvatar bot={member} className="size-6 shrink-0 rounded-full text-2xs" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-foreground">{member.name}</div>
                        <div className="truncate text-2xs text-muted-foreground">
                          {botAgentLabel(member.agent)}
                        </div>
                      </div>
                    </li>
                  ))}
                  {externalMembers.map((member) => {
                    const live = externalById.get(member.externalAgentId)
                    const presence = resolveExternalPresence(live, member.checkinEveryMinutes)
                    const statusText = formatExternalCompactStatus(
                      t,
                      live,
                      member.checkinEveryMinutes
                    )
                    return (
                      <li
                        key={`ext:${member.externalAgentId}`}
                        className="flex items-start gap-2 rounded-md px-1.5 py-1 text-xs"
                      >
                        <span className="relative mt-0.5 shrink-0">
                          <ExternalAgentAvatar
                            platform={live?.platform ?? member.platform}
                            avatar={live?.avatar ?? member.avatar}
                            iconSize={14}
                            className="size-6 rounded-full"
                          />
                          <span
                            aria-hidden="true"
                            className={cn(
                              'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-1 ring-background',
                              externalPresenceDotClass(presence.tone)
                            )}
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-foreground">
                            {live?.name ?? member.name}
                          </div>
                          <div className="truncate text-2xs text-muted-foreground">
                            {formatExternalPlatformName(live?.platform ?? member.platform)} ·{' '}
                            {statusText}
                          </div>
                        </div>
                        <ImExternalWorkspacePermissionControl
                          agentName={live?.name ?? member.name}
                          value={remoteWorkspacePermissions[member.externalAgentId] ?? 'none'}
                          disabled={savingWorkspaceAgentId === member.externalAgentId}
                          onChange={(nextLevel) =>
                            void setRemoteWorkspacePermission(member.externalAgentId, nextLevel)
                          }
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                <BotGroupItemsPanel group={activeGroup} compactHeader />
              </div>
            </>
          )}
        </div>
      ) : activeBot ? (
        <ImLocalBotInspector
          bot={activeBot}
          reserveWindowControls={reserveWindowControls}
          onNewGroupWithLocal={onNewGroupWithLocal}
          onClose={onClose}
        />
      ) : null}
    </aside>
  )
}
