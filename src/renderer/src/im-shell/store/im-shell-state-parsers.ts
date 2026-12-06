import { parseExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { isDemoConversationId } from '../demo/demo-conversations-types'
import {
  isBuiltinContactGroupId,
  type ImChatFilter,
  type ImChatGroup,
  type ImContactGroup,
  type ImConversationRef,
  type ImNavSection,
  type ImShellMode,
  type ImUserProfile
} from './im-shell-persistence'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isImShellMode(value: unknown): value is ImShellMode {
  return value === 'im' || value === 'split' || value === 'dev'
}

export function createDefaultUserProfile(): ImUserProfile {
  return {
    id: `u_${createBrowserUuid().replace(/-/g, '').slice(0, 12)}`,
    name: '',
    avatarDataUrl: null,
    statusText: ''
  }
}

export function parseConversation(value: unknown): ImConversationRef | null {
  if (!isRecord(value)) {
    return null
  }
  if (value.kind === 'group' && typeof value.roomId === 'string' && value.roomId) {
    return { kind: 'group', roomId: value.roomId }
  }
  if (value.kind === 'bot' && typeof value.botId === 'string' && value.botId) {
    const parsedHost = typeof value.hostId === 'string' ? parseExecutionHostId(value.hostId) : null
    if (parsedHost) {
      return { kind: 'bot', botId: value.botId, hostId: parsedHost.id }
    }
  }
  if (value.kind === 'demo' && isDemoConversationId(value.demoId)) {
    return { kind: 'demo', demoId: value.demoId }
  }
  if (value.kind === 'cloud' && typeof value.conversationId === 'string' && value.conversationId) {
    return { kind: 'cloud', conversationId: value.conversationId }
  }
  return null
}

export function parseUniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seen = new Set<string>()
  const result: string[] = []
  for (const entry of value) {
    if (typeof entry === 'string' && entry.length > 0 && !seen.has(entry)) {
      seen.add(entry)
      result.push(entry)
    }
  }
  return result
}

export function parseChatGroups(value: unknown): ImChatGroup[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seenIds = new Set<string>()
  const result: ImChatGroup[] = []
  for (const entry of value) {
    if (!isRecord(entry)) {
      continue
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : ''
    const name = typeof entry.name === 'string' ? entry.name.trim() : ''
    if (!id || !name || id === 'all' || id === 'groups' || id === 'direct' || seenIds.has(id)) {
      continue
    }
    seenIds.add(id)
    result.push({ id, name, conversationKeys: parseUniqueStrings(entry.conversationKeys) })
  }
  return result
}

export function parseContactGroups(value: unknown): ImContactGroup[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seenIds = new Set<string>()
  const result: ImContactGroup[] = []
  for (const entry of value) {
    if (!isRecord(entry)) {
      continue
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : ''
    const name = typeof entry.name === 'string' ? entry.name.trim() : ''
    if (!id || !name || isBuiltinContactGroupId(id) || seenIds.has(id)) {
      continue
    }
    seenIds.add(id)
    result.push({ id, name })
  }
  return result
}

export function parseAssistantContactGroupMap(
  value: unknown,
  validGroupIds: ReadonlySet<string>
): Record<string, string> {
  if (!isRecord(value)) {
    return {}
  }
  const result: Record<string, string> = {}
  for (const [assistantKey, groupId] of Object.entries(value)) {
    if (assistantKey && typeof groupId === 'string' && validGroupIds.has(groupId)) {
      result[assistantKey] = groupId
    }
  }
  return result
}

export function parseActiveChatFilter(
  value: unknown,
  validChatGroupIds: ReadonlySet<string>
): ImChatFilter {
  if (value === 'all' || value === 'groups' || value === 'direct') {
    return value
  }
  return typeof value === 'string' && validChatGroupIds.has(value) ? value : 'all'
}

export function parseUserProfile(value: unknown): ImUserProfile {
  const fallback = createDefaultUserProfile()
  if (!isRecord(value)) {
    return fallback
  }
  const id =
    typeof value.id === 'string' && value.id.trim().length > 0 ? value.id.trim() : fallback.id
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 32) : ''
  const avatarDataUrl =
    typeof value.avatarDataUrl === 'string' && value.avatarDataUrl.startsWith('data:image/')
      ? value.avatarDataUrl
      : null
  const statusText =
    typeof value.statusText === 'string' ? value.statusText.trim().slice(0, 40) : ''
  return { id, name, avatarDataUrl, statusText }
}

export function parseNavSection(parsed: Record<string, unknown>): ImNavSection {
  if (parsed.navSection === 'chats' || parsed.navSection === 'contacts') {
    return parsed.navSection
  }
  // Migrate legacy sidebarTab ('assistants' -> 'contacts').
  return parsed.sidebarTab === 'assistants' ? 'contacts' : 'chats'
}
