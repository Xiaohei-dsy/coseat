import { describe, expect, it } from 'vitest'
import { createDefaultOnboardingState } from '../onboarding/im-onboarding-state'
import {
  BUILTIN_LOCAL_CONTACT_GROUP_ID,
  DEFAULT_INSPECTOR_WIDTH,
  DEFAULT_SIDEBAR_WIDTH,
  DEFAULT_SPLIT_RATIO,
  type PersistedImShellState
} from './im-shell-persistence'
import {
  assignAssistantContactGroupInState,
  captureChatGroupSnapshot,
  captureContactGroupSnapshot,
  deleteChatGroupInState,
  deleteContactGroupInState,
  restoreChatGroupInState,
  restoreContactGroupInState
} from './im-shell-group-reducers'

function makeState(overrides: Partial<PersistedImShellState> = {}): PersistedImShellState {
  return {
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
    userProfile: { id: 'u1', name: 'Me', avatarDataUrl: null, statusText: '' },
    hasAutoCollapsedDevBots: false,
    onboarding: createDefaultOnboardingState(),
    ...overrides
  }
}

describe('im-shell custom group undo restore reducers', () => {
  it('restores a deleted custom chat group at its original index with memberships and active filter', () => {
    const initial = makeState({
      activeChatFilter: 'chat:work',
      chatGroups: [
        { id: 'chat:a', name: 'A', conversationKeys: ['group:1'] },
        { id: 'chat:work', name: 'Work', conversationKeys: ['group:2', 'bot:local:b1'] },
        { id: 'chat:b', name: 'B', conversationKeys: [] }
      ]
    })

    const snapshot = captureChatGroupSnapshot(initial, 'chat:work')
    expect(snapshot).not.toBeNull()

    const afterDelete = deleteChatGroupInState(initial, 'chat:work')!
    expect(afterDelete.chatGroups.map((g) => g.id)).toEqual(['chat:a', 'chat:b'])
    expect(afterDelete.activeChatFilter).toBe('all')

    const restored = restoreChatGroupInState(afterDelete, snapshot!)!
    expect(restored.chatGroups).toEqual(initial.chatGroups)
    expect(restored.activeChatFilter).toBe('chat:work')

    // Idempotent: re-applying the same undo snapshot is a no-op.
    expect(restoreChatGroupInState(restored, snapshot!)).toBeNull()
  })

  it('does not hijack activeChatFilter if the user switched filters before clicking Undo', () => {
    const initial = makeState({
      activeChatFilter: 'chat:work',
      chatGroups: [{ id: 'chat:work', name: 'Work', conversationKeys: ['group:2'] }]
    })
    const snapshot = captureChatGroupSnapshot(initial, 'chat:work')!
    const afterDelete = {
      ...deleteChatGroupInState(initial, 'chat:work')!,
      activeChatFilter: 'groups' as const
    }

    const restored = restoreChatGroupInState(afterDelete, snapshot)!
    expect(restored.chatGroups).toEqual(initial.chatGroups)
    expect(restored.activeChatFilter).toBe('groups')
  })

  it('restores a deleted custom contact group with assignments and collapsed state without overwriting newer assignments', () => {
    const initial = makeState({
      contactGroups: [
        { id: 'contact:ops', name: 'Ops' },
        { id: 'contact:research', name: 'Research' }
      ],
      assistantContactGroupByKey: {
        'bot:local:a': 'contact:ops',
        'external:ext1': 'contact:ops',
        'bot:local:b': 'contact:research'
      },
      collapsedContactGroupIds: [BUILTIN_LOCAL_CONTACT_GROUP_ID, 'contact:ops']
    })

    const snapshot = captureContactGroupSnapshot(initial, 'contact:ops')!
    const afterDelete = deleteContactGroupInState(initial, 'contact:ops')!
    expect(afterDelete.contactGroups.map((g) => g.id)).toEqual(['contact:research'])
    expect(afterDelete.assistantContactGroupByKey).toEqual({ 'bot:local:b': 'contact:research' })
    expect(afterDelete.collapsedContactGroupIds).toEqual([BUILTIN_LOCAL_CONTACT_GROUP_ID])

    // User moves one previously-deleted member into another custom group before hitting Undo.
    const afterReassign = assignAssistantContactGroupInState(
      afterDelete,
      'external:ext1',
      'contact:research'
    )!

    const restored = restoreContactGroupInState(afterReassign, snapshot)!
    expect(restored.contactGroups.map((g) => g.id)).toEqual(['contact:ops', 'contact:research'])
    expect(restored.assistantContactGroupByKey).toEqual({
      'bot:local:a': 'contact:ops',
      'external:ext1': 'contact:research',
      'bot:local:b': 'contact:research'
    })
    expect(restored.collapsedContactGroupIds).toEqual([
      BUILTIN_LOCAL_CONTACT_GROUP_ID,
      'contact:ops'
    ])
    expect(restoreContactGroupInState(restored, snapshot)).toBeNull()
  })
})
