import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { isDemoConversationId, type DemoConversationId } from '../demo/demo-conversations-types'
import {
  createDefaultOnboardingState,
  parseOnboardingState,
  type ImOnboardingPersistedState
} from '../onboarding/im-onboarding-state'
import {
  createDefaultUserProfile,
  isImShellMode,
  isRecord,
  parseActiveChatFilter,
  parseAssistantContactGroupMap,
  parseChatGroups,
  parseContactGroups,
  parseConversation,
  parseNavSection,
  parseUniqueStrings,
  parseUserProfile
} from './im-shell-state-parsers'

export type ImShellMode = 'im' | 'split' | 'dev'
export type ImNavSection = 'chats' | 'contacts'
export type ImChatFilter = 'all' | 'groups' | 'direct' | (string & {})

export const BUILTIN_LOCAL_CONTACT_GROUP_ID = 'builtin:local'
export const BUILTIN_REMOTE_CONTACT_GROUP_ID = 'builtin:remote'

export type ImChatGroup = {
  id: string
  name: string
  conversationKeys: string[]
}

export type ImContactGroup = {
  id: string
  name: string
}

export type ImUserProfile = {
  id: string
  name: string
  avatarDataUrl: string | null
  statusText: string
}

export type ImConversationRef =
  | { kind: 'group'; roomId: string }
  | { kind: 'bot'; botId: string; hostId: ExecutionHostId }
  | { kind: 'demo'; demoId: DemoConversationId }
  | { kind: 'cloud'; conversationId: string }

export type PersistedImShellState = {
  mode: ImShellMode
  activeConversation: ImConversationRef | null
  navSection: ImNavSection
  activeChatFilter: ImChatFilter
  inspectorOpen: boolean
  inspectorWidth: number
  splitRatio: number
  sidebarWidth: number
  pinnedConversationKeys: string[]
  dismissedDemoIds: DemoConversationId[]
  chatGroups: ImChatGroup[]
  contactGroups: ImContactGroup[]
  assistantContactGroupByKey: Record<string, string>
  collapsedContactGroupIds: string[]
  userProfile: ImUserProfile
  hasAutoCollapsedDevBots: boolean
  onboarding: ImOnboardingPersistedState
}

export const IM_SHELL_STORAGE_KEY = 'orca.imShell.v1'
export const MIN_SPLIT_RATIO = 0.28
export const MAX_SPLIT_RATIO = 0.65
export const DEFAULT_SPLIT_RATIO = 0.44
export const MIN_SIDEBAR_WIDTH = 236
export const MAX_SIDEBAR_WIDTH = 380
export const DEFAULT_SIDEBAR_WIDTH = 276
export const MIN_INSPECTOR_WIDTH = 240
export const MAX_INSPECTOR_WIDTH = 560
export const DEFAULT_INSPECTOR_WIDTH = 328

const DEFAULT_PERSISTED: PersistedImShellState = {
  mode: 'im',
  activeConversation: null,
  navSection: 'chats',
  activeChatFilter: 'all',
  inspectorOpen: false,
  inspectorWidth: DEFAULT_INSPECTOR_WIDTH,
  splitRatio: DEFAULT_SPLIT_RATIO,
  sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
  pinnedConversationKeys: [],
  dismissedDemoIds: [],
  chatGroups: [],
  contactGroups: [],
  assistantContactGroupByKey: {},
  collapsedContactGroupIds: [],
  userProfile: createDefaultUserProfile(),
  hasAutoCollapsedDevBots: false,
  onboarding: createDefaultOnboardingState()
}

export function createCustomGroupId(prefix: 'chat' | 'contact'): string {
  return `${prefix}:${createBrowserUuid()}`
}

export function patchUserProfile(
  current: ImUserProfile,
  patch: Partial<Omit<ImUserProfile, 'id'>>
): ImUserProfile {
  return {
    ...current,
    ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 32) } : {}),
    ...(patch.avatarDataUrl !== undefined ? { avatarDataUrl: patch.avatarDataUrl } : {}),
    ...(patch.statusText !== undefined ? { statusText: patch.statusText.trim().slice(0, 40) } : {})
  }
}

export function isBuiltinContactGroupId(groupId: string): boolean {
  return groupId === BUILTIN_LOCAL_CONTACT_GROUP_ID || groupId === BUILTIN_REMOTE_CONTACT_GROUP_ID
}

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) {
    return DEFAULT_SPLIT_RATIO
  }
  return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio))
}

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return DEFAULT_SIDEBAR_WIDTH
  }
  return Math.round(Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, width)))
}

export function clampInspectorWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return DEFAULT_INSPECTOR_WIDTH
  }
  return Math.round(Math.min(MAX_INSPECTOR_WIDTH, Math.max(MIN_INSPECTOR_WIDTH, width)))
}

export function loadPersistedImShellState(): PersistedImShellState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_PERSISTED
    }
    const raw = window.localStorage.getItem(IM_SHELL_STORAGE_KEY)
    if (!raw) {
      return DEFAULT_PERSISTED
    }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) {
      return DEFAULT_PERSISTED
    }
    const chatGroups = parseChatGroups(parsed.chatGroups)
    const validChatGroupIds = new Set(chatGroups.map((group) => group.id))
    const contactGroups = parseContactGroups(parsed.contactGroups)
    const validContactGroupIds = new Set(contactGroups.map((group) => group.id))
    const validCollapsibleIds = new Set<string>([
      BUILTIN_LOCAL_CONTACT_GROUP_ID,
      BUILTIN_REMOTE_CONTACT_GROUP_ID,
      ...validContactGroupIds
    ])

    return {
      mode:
        isImShellMode(parsed.mode) && parsed.mode !== 'split'
          ? parsed.mode
          : DEFAULT_PERSISTED.mode,
      activeConversation: parseConversation(parsed.activeConversation),
      navSection: parseNavSection(parsed),
      activeChatFilter: parseActiveChatFilter(parsed.activeChatFilter, validChatGroupIds),
      inspectorOpen:
        typeof parsed.inspectorOpen === 'boolean'
          ? parsed.inspectorOpen
          : DEFAULT_PERSISTED.inspectorOpen,
      inspectorWidth:
        typeof parsed.inspectorWidth === 'number'
          ? clampInspectorWidth(parsed.inspectorWidth)
          : DEFAULT_PERSISTED.inspectorWidth,
      splitRatio:
        typeof parsed.splitRatio === 'number'
          ? clampSplitRatio(parsed.splitRatio)
          : DEFAULT_PERSISTED.splitRatio,
      sidebarWidth:
        typeof parsed.sidebarWidth === 'number'
          ? clampSidebarWidth(parsed.sidebarWidth)
          : DEFAULT_PERSISTED.sidebarWidth,
      pinnedConversationKeys: parseUniqueStrings(parsed.pinnedConversationKeys),
      dismissedDemoIds: parseUniqueStrings(parsed.dismissedDemoIds).filter(isDemoConversationId),
      chatGroups,
      contactGroups,
      assistantContactGroupByKey: parseAssistantContactGroupMap(
        parsed.assistantContactGroupByKey,
        validContactGroupIds
      ),
      collapsedContactGroupIds: parseUniqueStrings(parsed.collapsedContactGroupIds).filter((id) =>
        validCollapsibleIds.has(id)
      ),
      userProfile: parseUserProfile(parsed.userProfile),
      hasAutoCollapsedDevBots:
        typeof parsed.hasAutoCollapsedDevBots === 'boolean'
          ? parsed.hasAutoCollapsedDevBots
          : DEFAULT_PERSISTED.hasAutoCollapsedDevBots,
      onboarding: parseOnboardingState(parsed.onboarding)
    }
  } catch {
    return DEFAULT_PERSISTED
  }
}

export function persistImShellState(state: PersistedImShellState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return
    }
    window.localStorage.setItem(
      IM_SHELL_STORAGE_KEY,
      JSON.stringify({
        mode: state.mode,
        activeConversation: state.activeConversation,
        navSection: state.navSection,
        activeChatFilter: state.activeChatFilter,
        inspectorOpen: state.inspectorOpen,
        inspectorWidth: state.inspectorWidth,
        splitRatio: state.splitRatio,
        sidebarWidth: state.sidebarWidth,
        pinnedConversationKeys: state.pinnedConversationKeys,
        dismissedDemoIds: state.dismissedDemoIds,
        chatGroups: state.chatGroups,
        contactGroups: state.contactGroups,
        assistantContactGroupByKey: state.assistantContactGroupByKey,
        collapsedContactGroupIds: state.collapsedContactGroupIds,
        userProfile: state.userProfile,
        hasAutoCollapsedDevBots: state.hasAutoCollapsedDevBots,
        onboarding: state.onboarding
      })
    )
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}
