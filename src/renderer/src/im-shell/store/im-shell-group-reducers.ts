import {
  createCustomGroupId,
  isBuiltinContactGroupId,
  type ImChatGroup,
  type ImContactGroup,
  type PersistedImShellState
} from './im-shell-persistence'

export function appendChatGroup<T extends PersistedImShellState>(
  state: T,
  rawName: string
): { next: T; created: ImChatGroup } | null {
  const name = rawName.trim()
  if (!name) {
    return null
  }
  const created: ImChatGroup = {
    id: createCustomGroupId('chat'),
    name,
    conversationKeys: []
  }
  return {
    created,
    next: {
      ...state,
      chatGroups: [...state.chatGroups, created],
      activeChatFilter: created.id
    }
  }
}

export function renameChatGroupInState<T extends PersistedImShellState>(
  state: T,
  groupId: string,
  rawName: string
): T | null {
  const name = rawName.trim()
  if (!name || !state.chatGroups.some((group) => group.id === groupId)) {
    return null
  }
  return {
    ...state,
    chatGroups: state.chatGroups.map((group) => (group.id === groupId ? { ...group, name } : group))
  }
}

export type ImChatGroupDeletionSnapshot = {
  group: ImChatGroup
  index: number
  wasActiveFilter: boolean
}

export type ImContactGroupDeletionSnapshot = {
  group: ImContactGroup
  index: number
  assignedAssistantKeys: string[]
  wasCollapsed: boolean
}

export function captureChatGroupSnapshot<T extends PersistedImShellState>(
  state: T,
  groupId: string
): ImChatGroupDeletionSnapshot | null {
  const index = state.chatGroups.findIndex((group) => group.id === groupId)
  if (index === -1) {
    return null
  }
  const group = state.chatGroups[index]
  return {
    group: { ...group, conversationKeys: [...group.conversationKeys] },
    index,
    wasActiveFilter: state.activeChatFilter === groupId
  }
}

export function restoreChatGroupInState<T extends PersistedImShellState>(
  state: T,
  snapshot: ImChatGroupDeletionSnapshot
): T | null {
  if (state.chatGroups.some((group) => group.id === snapshot.group.id)) {
    return null
  }
  const insertAt = Math.max(0, Math.min(snapshot.index, state.chatGroups.length))
  const chatGroups = [...state.chatGroups]
  chatGroups.splice(insertAt, 0, {
    ...snapshot.group,
    conversationKeys: [...snapshot.group.conversationKeys]
  })
  return {
    ...state,
    chatGroups,
    activeChatFilter:
      snapshot.wasActiveFilter && state.activeChatFilter === 'all'
        ? snapshot.group.id
        : state.activeChatFilter
  }
}

export function deleteChatGroupInState<T extends PersistedImShellState>(
  state: T,
  groupId: string
): T | null {
  const chatGroups = state.chatGroups.filter((group) => group.id !== groupId)
  if (chatGroups.length === state.chatGroups.length) {
    return null
  }
  return {
    ...state,
    chatGroups,
    activeChatFilter: state.activeChatFilter === groupId ? 'all' : state.activeChatFilter
  }
}

export function toggleConversationInChatGroupState<T extends PersistedImShellState>(
  state: T,
  groupId: string,
  conversationKey: string
): T | null {
  if (!conversationKey) {
    return null
  }
  const target = state.chatGroups.find((group) => group.id === groupId)
  if (!target) {
    return null
  }
  const hasKey = target.conversationKeys.includes(conversationKey)
  const nextKeys = hasKey
    ? target.conversationKeys.filter((entry) => entry !== conversationKey)
    : [...target.conversationKeys, conversationKey]
  return {
    ...state,
    chatGroups: state.chatGroups.map((group) =>
      group.id === groupId ? { ...group, conversationKeys: nextKeys } : group
    )
  }
}

export function appendContactGroup<T extends PersistedImShellState>(
  state: T,
  rawName: string
): { next: T; created: ImContactGroup } | null {
  const name = rawName.trim()
  if (!name) {
    return null
  }
  const created: ImContactGroup = {
    id: createCustomGroupId('contact'),
    name
  }
  return {
    created,
    next: {
      ...state,
      contactGroups: [...state.contactGroups, created]
    }
  }
}

export function renameContactGroupInState<T extends PersistedImShellState>(
  state: T,
  groupId: string,
  rawName: string
): T | null {
  const name = rawName.trim()
  if (
    !name ||
    isBuiltinContactGroupId(groupId) ||
    !state.contactGroups.some((group) => group.id === groupId)
  ) {
    return null
  }
  return {
    ...state,
    contactGroups: state.contactGroups.map((group) =>
      group.id === groupId ? { ...group, name } : group
    )
  }
}

export function captureContactGroupSnapshot<T extends PersistedImShellState>(
  state: T,
  groupId: string
): ImContactGroupDeletionSnapshot | null {
  if (isBuiltinContactGroupId(groupId)) {
    return null
  }
  const index = state.contactGroups.findIndex((group) => group.id === groupId)
  if (index === -1) {
    return null
  }
  const assignedAssistantKeys = Object.entries(state.assistantContactGroupByKey)
    .filter(([, assignedId]) => assignedId === groupId)
    .map(([key]) => key)
  return {
    group: { ...state.contactGroups[index] },
    index,
    assignedAssistantKeys,
    wasCollapsed: state.collapsedContactGroupIds.includes(groupId)
  }
}

export function restoreContactGroupInState<T extends PersistedImShellState>(
  state: T,
  snapshot: ImContactGroupDeletionSnapshot
): T | null {
  if (
    isBuiltinContactGroupId(snapshot.group.id) ||
    state.contactGroups.some((group) => group.id === snapshot.group.id)
  ) {
    return null
  }
  const insertAt = Math.max(0, Math.min(snapshot.index, state.contactGroups.length))
  const contactGroups = [...state.contactGroups]
  contactGroups.splice(insertAt, 0, { ...snapshot.group })
  const assistantContactGroupByKey = { ...state.assistantContactGroupByKey }
  for (const key of snapshot.assignedAssistantKeys) {
    if (!(key in assistantContactGroupByKey)) {
      assistantContactGroupByKey[key] = snapshot.group.id
    }
  }
  const collapsedContactGroupIds =
    snapshot.wasCollapsed && !state.collapsedContactGroupIds.includes(snapshot.group.id)
      ? [...state.collapsedContactGroupIds, snapshot.group.id]
      : state.collapsedContactGroupIds
  return {
    ...state,
    contactGroups,
    assistantContactGroupByKey,
    collapsedContactGroupIds
  }
}

export function deleteContactGroupInState<T extends PersistedImShellState>(
  state: T,
  groupId: string
): T | null {
  if (isBuiltinContactGroupId(groupId)) {
    return null
  }
  const contactGroups = state.contactGroups.filter((group) => group.id !== groupId)
  if (contactGroups.length === state.contactGroups.length) {
    return null
  }
  const assistantContactGroupByKey: Record<string, string> = {}
  for (const [key, assignedId] of Object.entries(state.assistantContactGroupByKey)) {
    if (assignedId !== groupId) {
      assistantContactGroupByKey[key] = assignedId
    }
  }
  return {
    ...state,
    contactGroups,
    assistantContactGroupByKey,
    collapsedContactGroupIds: state.collapsedContactGroupIds.filter((id) => id !== groupId)
  }
}

export function assignAssistantContactGroupInState<T extends PersistedImShellState>(
  state: T,
  assistantKey: string,
  groupId: string | null
): T | null {
  if (!assistantKey) {
    return null
  }
  const clearAssignment = !groupId || isBuiltinContactGroupId(groupId)
  if (clearAssignment) {
    if (!(assistantKey in state.assistantContactGroupByKey)) {
      return null
    }
    const assistantContactGroupByKey = { ...state.assistantContactGroupByKey }
    delete assistantContactGroupByKey[assistantKey]
    return { ...state, assistantContactGroupByKey }
  }
  if (!state.contactGroups.some((group) => group.id === groupId)) {
    return null
  }
  if (state.assistantContactGroupByKey[assistantKey] === groupId) {
    return null
  }
  return {
    ...state,
    assistantContactGroupByKey: {
      ...state.assistantContactGroupByKey,
      [assistantKey]: groupId
    }
  }
}

export function setActiveGroupThreadInState(
  current: Readonly<Record<string, string | null>>,
  groupId: string,
  threadId: string | null
): Readonly<Record<string, string | null>> | null {
  if (!threadId) {
    if (!(groupId in current)) {
      return null
    }
    const { [groupId]: _removed, ...rest } = current
    return rest
  }
  if (current[groupId] === threadId) {
    return null
  }
  return { ...current, [groupId]: threadId }
}
