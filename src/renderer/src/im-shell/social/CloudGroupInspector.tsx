import React, { useState } from 'react'
import { Folder, MessagesSquare, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import type {
  CoseatCollabAssistantPolicyRecord,
  CoseatCollabLocalProjectLink,
  CoseatSocialAccessPolicy,
  CoseatSocialConversation,
  CoseatSocialDelegationPolicy,
  CoseatSocialGroupFile,
  CoseatSocialPeer,
  CoseatSocialTopic
} from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { ImDrawerResizeHandle } from '../ImDrawerResizeHandle'
import {
  DEFAULT_INSPECTOR_WIDTH,
  MAX_INSPECTOR_WIDTH,
  MIN_INSPECTOR_WIDTH,
  useImShellStore
} from '../store/use-im-shell-store'
import { handleHorizontalTabListKeyDown } from '../tablist-keyboard-navigation'
import { CloudDmInspectorBody } from './CloudDmInspectorBody'
import { CloudGroupFilesPanel } from './CloudGroupFilesPanel'
import { CloudGroupMembersTab } from './CloudGroupMembersTab'
import { CloudGroupTopicsPanel } from './CloudGroupTopicsPanel'
import type { ReportAbuseTarget } from './ReportAbuseDialog'

type CloudInspectorTab = 'members' | 'topics' | 'files'

const CLOUD_INSPECTOR_TABS = [
  ['members', Users, 'imShell.inspector.tabMembersItems', 'Members'],
  ['topics', MessagesSquare, 'imShell.inspector.tabThreads', 'Threads'],
  ['files', Folder, 'imShell.inspector.tabFiles', 'Files']
] as const
const CLOUD_INSPECTOR_TAB_IDS: readonly CloudInspectorTab[] = ['members', 'topics', 'files']

export function CloudGroupInspector({
  conversation,
  meId,
  revision,
  friends,
  bots,
  externalAgents,
  assistantPolicies,
  activeTopicId,
  localProjectLink,
  overlay = false,
  maxOverlayWidth,
  onClose,
  onSelectTopic,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic,
  onListFiles,
  onUploadFile,
  onDeleteFile,
  onGetAttachment,
  onSetLocalProject,
  onRenameGroup,
  onInviteMembers,
  onRemoveMember,
  onDisbandGroup,
  onAddAssistant,
  onUpdateAssistantPolicy,
  onRemoveAssistant,
  onRemoveFriend,
  onBlockUser,
  onCreateGroupWithFriend,
  onReportTarget
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  revision: number
  friends: readonly CoseatSocialPeer[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  assistantPolicies: readonly CoseatCollabAssistantPolicyRecord[]
  activeTopicId: string | null
  localProjectLink: CoseatCollabLocalProjectLink | null
  overlay?: boolean
  maxOverlayWidth?: number
  onClose: () => void
  onSelectTopic: (topicId: string | null) => void
  onCreateTopic: (conversationId: string, title: string) => Promise<CoseatSocialTopic>
  onRenameTopic: (
    conversationId: string,
    topicId: string,
    title: string
  ) => Promise<CoseatSocialTopic>
  onDeleteTopic: (conversationId: string, topicId: string) => Promise<boolean>
  onListFiles: (conversationId: string) => Promise<CoseatSocialGroupFile[]>
  onUploadFile: (input: {
    conversationId: string
    fileName: string
    mimeType: string
    base64Data: string
  }) => Promise<CoseatSocialGroupFile>
  onDeleteFile: (conversationId: string, attachmentId: string) => Promise<boolean>
  onGetAttachment: (attachmentId: string) => Promise<{ dataUrl: string; mimeType: string }>
  onSetLocalProject: (input: {
    conversationId: string
    folderPath: string | null
    allowOwnerAssistants?: boolean
  }) => Promise<CoseatCollabLocalProjectLink | null>
  onRenameGroup: (conversationId: string, name: string) => Promise<unknown>
  onInviteMembers: (conversationId: string, memberUserIds: string[]) => Promise<unknown>
  onRemoveMember: (conversationId: string, userId: string) => Promise<void>
  onDisbandGroup: (conversationId: string) => Promise<void>
  onAddAssistant: (
    conversationId: string,
    assistant: {
      sourceKind: 'local' | 'external'
      localSourceId: string
      displayName: string
      avatarUrl?: string | null
      agentType?: string
      policy?: CoseatSocialAccessPolicy
    }
  ) => Promise<void>
  onUpdateAssistantPolicy: (input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    roleSummary?: string
    remoteDirectEnabled?: boolean
  }) => Promise<void>
  onRemoveAssistant: (conversationId: string, assistantId: string) => Promise<void>
  onRemoveFriend: (userId: string) => Promise<void>
  onBlockUser: (userId: string) => Promise<void>
  onCreateGroupWithFriend: (friendUserId: string) => void
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const t = useTranslate()
  const inspectorWidth = useImShellStore((state) => state.inspectorWidth)
  const setInspectorWidth = useImShellStore((state) => state.setInspectorWidth)
  const [activeTab, setActiveTab] = useState<CloudInspectorTab>('members')

  const effectiveWidth =
    overlay && maxOverlayWidth ? Math.min(inspectorWidth, maxOverlayWidth) : inspectorWidth

  return (
    <aside
      data-slot="cloud-inspector-drawer"
      style={{ width: effectiveWidth }}
      className={cn(
        'flex h-full shrink-0 flex-col border-l border-(--im-hairline) bg-(--im-inspector-surface) select-none',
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

      <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-(--im-hairline) px-3">
        <span className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {conversation.kind === 'dm'
            ? t('imShell.social.dmDetails', 'Friend Details')
            : t('imShell.inspector.groupTitle', 'Group details')}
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
        </div>
      </header>

      {conversation.kind === 'dm' && conversation.peer ? (
        <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto p-4 text-xs">
          <CloudDmInspectorBody
            conversationId={conversation.id}
            peer={conversation.peer}
            onCreateGroupWithFriend={onCreateGroupWithFriend}
            onRemoveFriend={onRemoveFriend}
            onBlockUser={onBlockUser}
            onReportTarget={onReportTarget}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            role="tablist"
            aria-label={t('imShell.inspector.groupTabsAria', 'Group inspector sections')}
            className="grid shrink-0 grid-cols-3 gap-1 border-b border-(--im-hairline) bg-muted/30 p-1.5"
          >
            {CLOUD_INSPECTOR_TABS.map(([id, Icon, labelKey, defaultLabel]) => {
              const selected = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  aria-selected={selected}
                  data-cloud-inspector-tab={id}
                  onClick={() => setActiveTab(id)}
                  onKeyDown={(event) =>
                    handleHorizontalTabListKeyDown(
                      event,
                      CLOUD_INSPECTOR_TAB_IDS,
                      activeTab,
                      setActiveTab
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

          {activeTab === 'topics' ? (
            <CloudGroupTopicsPanel
              conversation={conversation}
              meId={meId}
              activeTopicId={activeTopicId}
              onSelectTopic={onSelectTopic}
              onCreateTopic={onCreateTopic}
              onRenameTopic={onRenameTopic}
              onDeleteTopic={onDeleteTopic}
            />
          ) : activeTab === 'files' ? (
            <CloudGroupFilesPanel
              conversation={conversation}
              meId={meId}
              revision={revision}
              localProjectLink={localProjectLink}
              onListFiles={onListFiles}
              onUploadFile={onUploadFile}
              onDeleteFile={onDeleteFile}
              onGetAttachment={onGetAttachment}
              onSetLocalProject={onSetLocalProject}
            />
          ) : (
            <CloudGroupMembersTab
              conversation={conversation}
              meId={meId}
              friends={friends}
              bots={bots}
              externalAgents={externalAgents}
              assistantPolicies={assistantPolicies}
              onRenameGroup={onRenameGroup}
              onInviteMembers={onInviteMembers}
              onRemoveMember={onRemoveMember}
              onDisbandGroup={onDisbandGroup}
              onAddAssistant={onAddAssistant}
              onUpdateAssistantPolicy={onUpdateAssistantPolicy}
              onRemoveAssistant={onRemoveAssistant}
              onReportTarget={onReportTarget}
            />
          )}
        </div>
      )}
    </aside>
  )
}
