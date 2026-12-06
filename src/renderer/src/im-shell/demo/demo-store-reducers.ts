import type { PersistedImShellState } from '../store/im-shell-persistence'
import type { DemoConversationId } from './demo-conversations-types'

export function toggleStringEntry(list: readonly string[], key: string, prepend = false): string[] {
  if (list.includes(key)) {
    return list.filter((entry) => entry !== key)
  }
  return prepend ? [key, ...list] : [...list, key]
}

export function dismissDemoInState<T extends PersistedImShellState>(
  state: T,
  demoId: DemoConversationId
): T | null {
  const alreadyDismissed = state.dismissedDemoIds.includes(demoId)
  const activeMatches =
    state.activeConversation?.kind === 'demo' && state.activeConversation.demoId === demoId
  if (alreadyDismissed && !activeMatches) {
    return null
  }
  const dismissedDemoIds = alreadyDismissed
    ? state.dismissedDemoIds
    : [...state.dismissedDemoIds, demoId]
  const activeConversation = activeMatches ? null : state.activeConversation
  return { ...state, dismissedDemoIds, activeConversation }
}

export function restoreDemoInState<T extends PersistedImShellState>(
  state: T,
  demoId: DemoConversationId
): T | null {
  if (!state.dismissedDemoIds.includes(demoId)) {
    return null
  }
  const dismissedDemoIds = state.dismissedDemoIds.filter((id) => id !== demoId)
  return { ...state, dismissedDemoIds, activeConversation: { kind: 'demo', demoId } }
}
