import type { GroupWorkspaceState } from '../../../../shared/external-agents/group-workspace-types'
import type { DemoConversationId } from '../demo/demo-conversations-types'
import type {
  ImChatGroupDeletionSnapshot,
  ImContactGroupDeletionSnapshot
} from './im-shell-group-reducers'
import type {
  ImChatFilter,
  ImChatGroup,
  ImContactGroup,
  ImConversationRef,
  ImNavSection,
  ImShellMode,
  ImUserProfile,
  PersistedImShellState
} from './im-shell-persistence'

export type ImShellResizeOptions = {
  persist?: boolean
}

export type ImBotSessionSelection = {
  sessionId: string
  /** Protects newly created sessions from falling back during brief chatTree polling lag. */
  optimisticUntil?: number
}

export type ImAssistantHubTabRequest = 'local' | 'external'

export type ImGroupInspectorTab = 'overview' | 'threads' | 'files'

export type ImLocalBotInspectorTab = 'home' | 'connectors' | 'chats' | 'files'

export type ImShellState = PersistedImShellState & {
  hasActivatedDevShell: boolean
  returnModeAfterSettings: ImShellMode | null
  inspectorGroupTab: ImGroupInspectorTab
  inspectorBotTab: ImLocalBotInspectorTab
  inspectorFileScope: 'shared' | 'project'
  activeBotSessionByKey: Readonly<Record<string, ImBotSessionSelection>>
  activeGroupThreadById: Readonly<Record<string, string | null>>
  assistantHubTab: ImAssistantHubTabRequest | null
  groupWorkspacesById: Readonly<Record<string, GroupWorkspaceState>>
  groupWorkspaceRefreshSeq: number
  onboardingTourOpen: boolean
  onboardingTourStepIndex: number
  onboardingTourReplayMode: boolean
  setMode: (mode: ImShellMode) => void
  toggleWorkbenchMode: () => void
  markDevBotsAutoCollapsed: () => void
  setActiveConversation: (conversation: ImConversationRef | null) => void
  setActiveBotSession: (
    botKey: string,
    sessionId: string | null,
    options?: { optimisticMs?: number }
  ) => void
  setActiveGroupThread: (groupId: string, threadId: string | null) => void
  openAssistantHub: (tab: ImAssistantHubTabRequest) => void
  closeAssistantHub: () => void
  setNavSection: (section: ImNavSection) => void
  setActiveChatFilter: (filter: ImChatFilter) => void
  createChatGroup: (name: string) => ImChatGroup | null
  renameChatGroup: (groupId: string, name: string) => void
  deleteChatGroup: (groupId: string) => ImChatGroupDeletionSnapshot | null
  restoreChatGroup: (snapshot: ImChatGroupDeletionSnapshot) => void
  toggleConversationInChatGroup: (groupId: string, conversationKey: string) => void
  createContactGroup: (name: string) => ImContactGroup | null
  renameContactGroup: (groupId: string, name: string) => void
  deleteContactGroup: (groupId: string) => ImContactGroupDeletionSnapshot | null
  restoreContactGroup: (snapshot: ImContactGroupDeletionSnapshot) => void
  assignAssistantToContactGroup: (assistantKey: string, groupId: string | null) => void
  toggleContactGroupCollapsed: (groupId: string) => void
  updateUserProfile: (patch: Partial<Omit<ImUserProfile, 'id'>>) => void
  setInspectorOpen: (open: boolean) => void
  setInspectorWidth: (width: number, options?: ImShellResizeOptions) => void
  setInspectorGroupTab: (tab: ImGroupInspectorTab) => void
  setInspectorBotTab: (tab: ImLocalBotInspectorTab) => void
  setInspectorFileScope: (scope: 'shared' | 'project') => void
  openGroupWorkspaceFiles: (scope?: 'shared' | 'project') => void
  setGroupWorkspaceState: (groupId: string, workspace: GroupWorkspaceState) => void
  bumpGroupWorkspaceRefresh: () => void
  toggleInspector: () => void
  setSplitRatio: (ratio: number, options?: ImShellResizeOptions) => void
  setSidebarWidth: (width: number, options?: ImShellResizeOptions) => void
  togglePinConversation: (key: string) => void
  dismissDemoConversation: (demoId: DemoConversationId) => void
  restoreDemoConversation: (demoId: DemoConversationId) => void
  ensureDevShellMounted: () => void
  beginSettingsOverlay: () => void
  finishSettingsOverlay: () => void
  startOnboardingTour: (options?: { replay?: boolean }) => void
  setOnboardingTourStep: (index: number) => void
  finishOnboardingTour: (status: 'completed' | 'skipped') => void
  suppressOnboardingForExistingUser: () => void
  setOnboardingChecklistCollapsed: (collapsed: boolean) => void
  dismissOnboardingChecklist: () => void
  markFirstRealMessageSent: () => void
  markOnboardingChecklistCompletedSeen: () => void
}
