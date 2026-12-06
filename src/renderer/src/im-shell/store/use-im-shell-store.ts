import { create } from 'zustand'
import {
  dismissDemoInState,
  restoreDemoInState,
  toggleStringEntry
} from '../demo/demo-store-reducers'
import { createImOnboardingStoreSlice } from '../onboarding/im-onboarding-store-slice'
import {
  appendChatGroup,
  appendContactGroup,
  assignAssistantContactGroupInState,
  captureChatGroupSnapshot,
  captureContactGroupSnapshot,
  deleteChatGroupInState,
  deleteContactGroupInState,
  renameChatGroupInState,
  renameContactGroupInState,
  restoreChatGroupInState,
  restoreContactGroupInState,
  setActiveGroupThreadInState,
  toggleConversationInChatGroupState,
  type ImChatGroupDeletionSnapshot,
  type ImContactGroupDeletionSnapshot
} from './im-shell-group-reducers'
import {
  clampInspectorWidth,
  clampSidebarWidth,
  clampSplitRatio,
  loadPersistedImShellState,
  patchUserProfile,
  persistImShellState,
  type ImChatGroup,
  type ImContactGroup,
  type ImShellMode
} from './im-shell-persistence'
import type {
  ImBotSessionSelection,
  ImShellResizeOptions,
  ImShellState
} from './im-shell-store-types'

export * from './im-shell-persistence'
export type {
  ImAssistantHubTabRequest,
  ImBotSessionSelection,
  ImGroupInspectorTab,
  ImLocalBotInspectorTab,
  ImShellResizeOptions,
  ImShellState
} from './im-shell-store-types'
export type {
  ImChatGroupDeletionSnapshot,
  ImContactGroupDeletionSnapshot
} from './im-shell-group-reducers'

const initial = loadPersistedImShellState()

function commitPersisted(next: ImShellState | null, prev: ImShellState): ImShellState {
  if (!next) {
    return prev
  }
  persistImShellState(next)
  return next
}

function commitResizeField<K extends 'inspectorWidth' | 'splitRatio' | 'sidebarWidth'>(
  state: ImShellState,
  key: K,
  value: number,
  options?: ImShellResizeOptions
): ImShellState {
  const next = state[key] === value ? state : { ...state, [key]: value }
  if (options?.persist !== false) {
    persistImShellState(next)
  }
  return next
}

function transitionShellMode(state: ImShellState, mode: ImShellMode): ImShellState {
  return commitPersisted(
    {
      ...state,
      mode,
      hasActivatedDevShell: state.hasActivatedDevShell || mode !== 'im',
      returnModeAfterSettings: null
    },
    state
  )
}

export const useImShellStore = create<ImShellState>((set) => ({
  ...initial,
  hasActivatedDevShell: initial.mode !== 'im',
  returnModeAfterSettings: null,
  inspectorGroupTab: 'overview',
  inspectorBotTab: 'home',
  inspectorFileScope: 'shared',
  activeBotSessionByKey: {},
  activeGroupThreadById: {},
  assistantHubTab: null,
  groupWorkspacesById: {},
  groupWorkspaceRefreshSeq: 0,
  ...createImOnboardingStoreSlice(set, commitPersisted),

  bumpGroupWorkspaceRefresh: () =>
    set((state) => ({ groupWorkspaceRefreshSeq: state.groupWorkspaceRefreshSeq + 1 })),

  setMode: (mode) =>
    set((state) =>
      state.mode === mode &&
      !state.returnModeAfterSettings &&
      (mode === 'im' || state.hasActivatedDevShell)
        ? state
        : transitionShellMode(state, mode)
    ),

  toggleWorkbenchMode: () =>
    set((state) => transitionShellMode(state, state.mode === 'im' ? 'dev' : 'im')),

  markDevBotsAutoCollapsed: () =>
    set((state) =>
      state.hasAutoCollapsedDevBots
        ? state
        : commitPersisted({ ...state, hasAutoCollapsedDevBots: true }, state)
    ),

  setActiveConversation: (activeConversation) =>
    set((state) => commitPersisted({ ...state, activeConversation }, state)),

  setActiveBotSession: (botKey, sessionId, options) =>
    set((state) => {
      if (!sessionId) {
        if (!(botKey in state.activeBotSessionByKey)) {
          return state
        }
        const { [botKey]: _removed, ...rest } = state.activeBotSessionByKey
        return { activeBotSessionByKey: rest }
      }
      const nextSelection: ImBotSessionSelection =
        options?.optimisticMs && options.optimisticMs > 0
          ? { sessionId, optimisticUntil: Date.now() + options.optimisticMs }
          : { sessionId }
      return {
        activeBotSessionByKey: {
          ...state.activeBotSessionByKey,
          [botKey]: nextSelection
        }
      }
    }),

  setActiveGroupThread: (groupId, threadId) =>
    set((state) => {
      const next = setActiveGroupThreadInState(state.activeGroupThreadById, groupId, threadId)
      return next ? { activeGroupThreadById: next } : state
    }),

  openAssistantHub: (assistantHubTab) => set({ assistantHubTab }),
  closeAssistantHub: () => set({ assistantHubTab: null }),

  setNavSection: (navSection) =>
    set((state) =>
      state.navSection === navSection ? state : commitPersisted({ ...state, navSection }, state)
    ),

  setActiveChatFilter: (activeChatFilter) =>
    set((state) =>
      state.activeChatFilter === activeChatFilter
        ? state
        : commitPersisted({ ...state, activeChatFilter }, state)
    ),

  createChatGroup: (rawName) => {
    let created: ImChatGroup | null = null
    set((state) => {
      const result = appendChatGroup(state, rawName)
      if (!result) {
        return state
      }
      created = result.created
      return commitPersisted(result.next, state)
    })
    return created
  },

  renameChatGroup: (groupId, rawName) =>
    set((state) => commitPersisted(renameChatGroupInState(state, groupId, rawName), state)),

  deleteChatGroup: (groupId) => {
    let snapshot: ImChatGroupDeletionSnapshot | null = null
    set((state) => {
      snapshot = captureChatGroupSnapshot(state, groupId)
      return commitPersisted(deleteChatGroupInState(state, groupId), state)
    })
    return snapshot
  },

  restoreChatGroup: (snapshot) =>
    set((state) => commitPersisted(restoreChatGroupInState(state, snapshot), state)),

  toggleConversationInChatGroup: (groupId, conversationKey) =>
    set((state) =>
      commitPersisted(toggleConversationInChatGroupState(state, groupId, conversationKey), state)
    ),

  createContactGroup: (rawName) => {
    let created: ImContactGroup | null = null
    set((state) => {
      const result = appendContactGroup(state, rawName)
      if (!result) {
        return state
      }
      created = result.created
      return commitPersisted(result.next, state)
    })
    return created
  },

  renameContactGroup: (groupId, rawName) =>
    set((state) => commitPersisted(renameContactGroupInState(state, groupId, rawName), state)),

  deleteContactGroup: (groupId) => {
    let snapshot: ImContactGroupDeletionSnapshot | null = null
    set((state) => {
      snapshot = captureContactGroupSnapshot(state, groupId)
      return commitPersisted(deleteContactGroupInState(state, groupId), state)
    })
    return snapshot
  },

  restoreContactGroup: (snapshot) =>
    set((state) => commitPersisted(restoreContactGroupInState(state, snapshot), state)),

  assignAssistantToContactGroup: (assistantKey, groupId) =>
    set((state) =>
      commitPersisted(assignAssistantContactGroupInState(state, assistantKey, groupId), state)
    ),

  toggleContactGroupCollapsed: (groupId) =>
    set((state) =>
      commitPersisted(
        {
          ...state,
          collapsedContactGroupIds: toggleStringEntry(state.collapsedContactGroupIds, groupId)
        },
        state
      )
    ),

  updateUserProfile: (patch) =>
    set((state) =>
      commitPersisted({ ...state, userProfile: patchUserProfile(state.userProfile, patch) }, state)
    ),

  setInspectorOpen: (inspectorOpen) =>
    set((state) =>
      state.inspectorOpen === inspectorOpen
        ? state
        : commitPersisted({ ...state, inspectorOpen }, state)
    ),

  setInspectorWidth: (width, options) =>
    set((state) => commitResizeField(state, 'inspectorWidth', clampInspectorWidth(width), options)),

  setInspectorGroupTab: (inspectorGroupTab) => set({ inspectorGroupTab }),
  setInspectorBotTab: (inspectorBotTab) => set({ inspectorBotTab }),
  setInspectorFileScope: (inspectorFileScope) => set({ inspectorFileScope }),

  openGroupWorkspaceFiles: (scope) =>
    set((state) =>
      commitPersisted(
        {
          ...state,
          inspectorOpen: true,
          inspectorGroupTab: 'files',
          ...(scope ? { inspectorFileScope: scope } : {})
        },
        state
      )
    ),

  setGroupWorkspaceState: (groupId, workspace) =>
    set((state) => ({
      groupWorkspacesById: { ...state.groupWorkspacesById, [groupId]: workspace }
    })),

  toggleInspector: () =>
    set((state) => commitPersisted({ ...state, inspectorOpen: !state.inspectorOpen }, state)),

  setSplitRatio: (ratio, options) =>
    set((state) => commitResizeField(state, 'splitRatio', clampSplitRatio(ratio), options)),

  setSidebarWidth: (width, options) =>
    set((state) => commitResizeField(state, 'sidebarWidth', clampSidebarWidth(width), options)),

  togglePinConversation: (key) =>
    set((state) =>
      key
        ? commitPersisted(
            {
              ...state,
              pinnedConversationKeys: toggleStringEntry(state.pinnedConversationKeys, key, true)
            },
            state
          )
        : state
    ),

  dismissDemoConversation: (demoId) =>
    set((state) => commitPersisted(dismissDemoInState(state, demoId), state)),

  restoreDemoConversation: (demoId) =>
    set((state) => commitPersisted(restoreDemoInState(state, demoId), state)),

  ensureDevShellMounted: () =>
    set((state) => (state.hasActivatedDevShell ? state : { ...state, hasActivatedDevShell: true })),

  beginSettingsOverlay: () =>
    set((state) => ({
      ...state,
      hasActivatedDevShell: true,
      returnModeAfterSettings: state.returnModeAfterSettings ?? state.mode
    })),

  finishSettingsOverlay: () =>
    set((state) => {
      if (!state.returnModeAfterSettings) {
        return state
      }
      return commitPersisted(
        { ...state, mode: state.returnModeAfterSettings, returnModeAfterSettings: null },
        state
      )
    })
}))
