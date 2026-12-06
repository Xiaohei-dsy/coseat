import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  BUILTIN_LOCAL_CONTACT_GROUP_ID,
  BUILTIN_REMOTE_CONTACT_GROUP_ID,
  IM_SHELL_STORAGE_KEY,
  loadPersistedImShellState,
  persistImShellState
} from './im-shell-persistence'
import { useImShellStore } from './use-im-shell-store'

function installMemoryLocalStorage(): Storage {
  const map = new Map<string, string>()
  const storage = {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key)
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value))
    }
  }
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    configurable: true,
    writable: true
  })
  return storage
}

describe('im-shell-persistence', () => {
  let storage: Storage

  beforeEach(() => {
    storage = installMemoryLocalStorage()
    useImShellStore.setState({
      ...loadPersistedImShellState(),
      hasActivatedDevShell: false,
      returnModeAfterSettings: null
    })
  })

  afterEach(() => {
    storage.clear()
  })

  it('migrates legacy sidebarTab=assistants and prunes invalid group references', () => {
    storage.setItem(
      IM_SHELL_STORAGE_KEY,
      JSON.stringify({
        mode: 'im',
        sidebarTab: 'assistants',
        activeChatFilter: 'chat:missing',
        chatGroups: [
          { id: 'chat:work', name: '工作群', conversationKeys: ['group:1', 'group:1', ''] },
          { id: 'all', name: 'reserved', conversationKeys: [] }
        ],
        contactGroups: [
          { id: 'contact:core', name: '主力助手' },
          { id: BUILTIN_LOCAL_CONTACT_GROUP_ID, name: 'builtin' }
        ],
        assistantContactGroupByKey: {
          'bot:local:b1': 'contact:core',
          'external:e1': 'contact:deleted'
        },
        collapsedContactGroupIds: [
          BUILTIN_REMOTE_CONTACT_GROUP_ID,
          'contact:core',
          'contact:deleted'
        ]
      })
    )

    const loaded = loadPersistedImShellState()
    expect(loaded.navSection).toBe('contacts')
    expect(loaded.hasAutoCollapsedDevBots).toBe(false)
    expect(loaded.activeChatFilter).toBe('all')
    expect(loaded.chatGroups).toEqual([
      { id: 'chat:work', name: '工作群', conversationKeys: ['group:1'] }
    ])
    expect(loaded.contactGroups).toEqual([{ id: 'contact:core', name: '主力助手' }])
    expect(loaded.assistantContactGroupByKey).toEqual({ 'bot:local:b1': 'contact:core' })
    expect(loaded.collapsedContactGroupIds).toEqual([
      BUILTIN_REMOTE_CONTACT_GROUP_ID,
      'contact:core'
    ])
  })

  it('round-trips custom groups and cleans up exclusive assignments on deletion', () => {
    const store = useImShellStore.getState()
    const chatGroup = store.createChatGroup('项目群')
    expect(chatGroup).not.toBeNull()
    store.toggleConversationInChatGroup(chatGroup!.id, 'group:alpha')
    expect(useImShellStore.getState().activeChatFilter).toBe(chatGroup!.id)

    const contactGroup = store.createContactGroup('研发助手')
    expect(contactGroup).not.toBeNull()
    store.assignAssistantToContactGroup('external:muse', contactGroup!.id)
    store.toggleContactGroupCollapsed(contactGroup!.id)

    const persisted = loadPersistedImShellState()
    expect(persisted.chatGroups).toEqual([
      { id: chatGroup!.id, name: '项目群', conversationKeys: ['group:alpha'] }
    ])
    expect(persisted.assistantContactGroupByKey).toEqual({
      'external:muse': contactGroup!.id
    })
    expect(persisted.collapsedContactGroupIds).toContain(contactGroup!.id)

    // Deleting custom contact group returns members to default groups and clears collapsed id.
    useImShellStore.getState().deleteContactGroup(contactGroup!.id)
    useImShellStore.getState().deleteChatGroup(chatGroup!.id)

    const afterDelete = loadPersistedImShellState()
    expect(afterDelete.contactGroups).toEqual([])
    expect(afterDelete.assistantContactGroupByKey).toEqual({})
    expect(afterDelete.collapsedContactGroupIds).toEqual([])
    expect(afterDelete.chatGroups).toEqual([])
    expect(afterDelete.activeChatFilter).toBe('all')
  })

  it('clears exclusive contact assignment when moved back to a builtin group', () => {
    const store = useImShellStore.getState()
    const contactGroup = store.createContactGroup('测试分组')!
    store.assignAssistantToContactGroup('bot:local:a', contactGroup.id)
    expect(useImShellStore.getState().assistantContactGroupByKey['bot:local:a']).toBe(
      contactGroup.id
    )

    store.assignAssistantToContactGroup('bot:local:a', BUILTIN_LOCAL_CONTACT_GROUP_ID)
    expect(useImShellStore.getState().assistantContactGroupByKey).toEqual({})

    persistImShellState(useImShellStore.getState())
    expect(loadPersistedImShellState().assistantContactGroupByKey).toEqual({})
  })

  it('persists userProfile updates across reloads', () => {
    const initialId = useImShellStore.getState().userProfile.id
    useImShellStore.getState().updateUserProfile({
      name: '小黑',
      avatarDataUrl: 'data:image/jpeg;base64,abc',
      statusText: '专注开发中'
    })

    const reloaded = loadPersistedImShellState().userProfile
    expect(reloaded).toEqual({
      id: initialId,
      name: '小黑',
      avatarDataUrl: 'data:image/jpeg;base64,abc',
      statusText: '专注开发中'
    })
  })

  it('persists hasAutoCollapsedDevBots once marked and defaults legacy payloads to false', () => {
    expect(loadPersistedImShellState().hasAutoCollapsedDevBots).toBe(false)
    useImShellStore.getState().markDevBotsAutoCollapsed()
    expect(useImShellStore.getState().hasAutoCollapsedDevBots).toBe(true)
    expect(loadPersistedImShellState().hasAutoCollapsedDevBots).toBe(true)
  })

  it('persists dismissedDemoIds, filters unknown demo ids, and supports restore', () => {
    storage.setItem(
      IM_SHELL_STORAGE_KEY,
      JSON.stringify({
        activeConversation: { kind: 'demo', demoId: 'unknown-demo' },
        dismissedDemoIds: ['ecommerce-team', 'unknown-demo', 'ecommerce-team']
      })
    )
    const parsed = loadPersistedImShellState()
    expect(parsed.activeConversation).toBeNull()
    expect(parsed.dismissedDemoIds).toEqual(['ecommerce-team'])

    useImShellStore.getState().setActiveConversation({ kind: 'demo', demoId: 'stock-research' })
    expect(loadPersistedImShellState().activeConversation).toEqual({
      kind: 'demo',
      demoId: 'stock-research'
    })

    useImShellStore.getState().dismissDemoConversation('stock-research')
    expect(useImShellStore.getState().activeConversation).toBeNull()
    expect(loadPersistedImShellState().dismissedDemoIds).toEqual(['stock-research'])

    useImShellStore.getState().restoreDemoConversation('stock-research')
    expect(loadPersistedImShellState().dismissedDemoIds).toEqual([])
    expect(loadPersistedImShellState().activeConversation).toEqual({
      kind: 'demo',
      demoId: 'stock-research'
    })
  })

  it('round-trips onboarding state, suppresses existing users, and auto-dismisses after reload once completed', () => {
    const initial = loadPersistedImShellState()
    expect(initial.onboarding).toEqual({
      tourStatus: 'unseen',
      checklistCollapsed: false,
      checklistDismissed: false,
      firstRealMessageSent: false,
      checklistCompletedSeen: false
    })

    useImShellStore.getState().finishOnboardingTour('skipped')
    useImShellStore.getState().setOnboardingChecklistCollapsed(true)
    useImShellStore.getState().markFirstRealMessageSent()
    expect(loadPersistedImShellState().onboarding).toEqual({
      tourStatus: 'skipped',
      checklistCollapsed: true,
      checklistDismissed: false,
      firstRealMessageSent: true,
      checklistCompletedSeen: false
    })

    // Marking checklist completed seen keeps it visible in current session, but hides on reload.
    useImShellStore.getState().markOnboardingChecklistCompletedSeen()
    expect(useImShellStore.getState().onboarding.checklistDismissed).toBe(false)
    expect(loadPersistedImShellState().onboarding.checklistDismissed).toBe(true)

    // Replay re-opens checklist and resets collapsed state.
    useImShellStore.getState().startOnboardingTour({ replay: true })
    expect(useImShellStore.getState().onboardingTourOpen).toBe(true)
    expect(useImShellStore.getState().onboarding.checklistDismissed).toBe(false)
    expect(useImShellStore.getState().onboarding.checklistCollapsed).toBe(false)
  })
})
