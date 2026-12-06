import * as z from 'zod'

export const ExternalTransportModeSchema = z.enum(['auto', 'webhook', 'polling', 'sse'])
export type ExternalTransportMode = z.infer<typeof ExternalTransportModeSchema>

export type ExternalResolvedTransport = Exclude<ExternalTransportMode, 'auto'>

export const ExternalCliSandboxModeSchema = z.enum([
  'read-only',
  'workspace-write',
  'danger-full-access'
])
export type ExternalCliSandboxMode = z.infer<typeof ExternalCliSandboxModeSchema>

export const DEFAULT_EXTERNAL_CLI_SANDBOX_MODE: ExternalCliSandboxMode = 'read-only'

export type RemoteCliSandboxCapability = 'full' | 'advisory' | 'none'

const FULL_SANDBOX_CLI_PLATFORMS = new Set(['codex', 'claude-code'])
const ADVISORY_SANDBOX_CLI_PLATFORMS = new Set(['opencode', 'antigravity'])

export function remoteCliSandboxCapability(platform: string): RemoteCliSandboxCapability {
  const normalized = platform.trim().toLowerCase()
  if (FULL_SANDBOX_CLI_PLATFORMS.has(normalized)) {
    return 'full'
  }
  if (ADVISORY_SANDBOX_CLI_PLATFORMS.has(normalized)) {
    return 'advisory'
  }
  return 'none'
}

export type ExternalAgentPresetCategory = 'cloud' | 'self-hosted' | 'workflow'

export type ExternalAgentPreset = {
  id: string
  category: ExternalAgentPresetCategory
  displayName: string
  appName: string
  defaultTransport: ExternalResolvedTransport
  supportsRealtime: boolean
  suggestedName: string
  hintKey: string
  hintFallback: string
}

export const EXTERNAL_AGENT_PRESETS: readonly ExternalAgentPreset[] = [
  {
    id: 'claude',
    category: 'cloud',
    displayName: 'Claude Cloud',
    appName: 'Claude',
    defaultTransport: 'polling',
    supportsRealtime: true,
    suggestedName: 'Claude Cloud',
    hintKey: 'imShell.external.platformClaudeHint',
    hintFallback: 'Cloud Claude agent / remote MCP task polling or webhook'
  },
  {
    id: 'claude-code',
    category: 'self-hosted',
    displayName: 'Claude Code (Remote)',
    appName: 'Claude Code',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'Claude Code',
    hintKey: 'imShell.external.platformClaudeCodeHint',
    hintFallback: 'Link pairing for remote Claude Code CLI sessions'
  },
  {
    id: 'codex',
    category: 'self-hosted',
    displayName: 'Codex (Remote)',
    appName: 'Codex',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'Codex',
    hintKey: 'imShell.external.platformCodexHint',
    hintFallback: 'Link pairing for Codex CLI on any machine or VPS'
  },
  {
    id: 'chatgpt',
    category: 'cloud',
    displayName: 'ChatGPT Bot',
    appName: 'ChatGPT',
    defaultTransport: 'webhook',
    supportsRealtime: true,
    suggestedName: 'ChatGPT Bot',
    hintKey: 'imShell.external.platformChatgptHint',
    hintFallback: 'Custom GPT Actions or scheduled cloud task via HTTP'
  },
  {
    id: 'grok',
    category: 'cloud',
    displayName: 'Grok Bot',
    appName: 'Grok',
    defaultTransport: 'webhook',
    supportsRealtime: true,
    suggestedName: 'Grok Bot',
    hintKey: 'imShell.external.platformGrokHint',
    hintFallback: 'Instant webhook wake-up + daily fallback check-in'
  },
  {
    id: 'muse',
    category: 'cloud',
    displayName: 'Meta Muse',
    appName: 'Muse',
    defaultTransport: 'polling',
    supportsRealtime: false,
    suggestedName: 'Muse',
    hintKey: 'imShell.external.platformMuseHint',
    hintFallback: 'Cloud VM scheduled polling check-in'
  },
  {
    id: 'antigravity',
    category: 'self-hosted',
    displayName: 'Antigravity (Remote)',
    appName: 'Antigravity',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'Antigravity',
    hintKey: 'imShell.external.platformAntigravityHint',
    hintFallback: 'Link a remote Antigravity agent via SSE bridge daemon'
  },
  {
    id: 'gemini',
    category: 'cloud',
    displayName: 'Gemini',
    appName: 'Gemini',
    defaultTransport: 'polling',
    supportsRealtime: true,
    suggestedName: 'Gemini',
    hintKey: 'imShell.external.platformGeminiHint',
    hintFallback: 'Cloud Gemini agent or Workspace automation via HTTP'
  },
  {
    id: 'opencode',
    category: 'self-hosted',
    displayName: 'OpenCode (Remote)',
    appName: 'OpenCode',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'OpenCode',
    hintKey: 'imShell.external.platformOpencodeHint',
    hintFallback: 'Link a remote OpenCode CLI agent with real-time SSE events'
  },
  {
    id: 'openclaw',
    category: 'self-hosted',
    displayName: 'OpenClaw',
    appName: 'OpenClaw',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'OpenClaw',
    hintKey: 'imShell.external.platformOpenclawHint',
    hintFallback: 'Real-time SSE event stream or long-polling'
  },
  {
    id: 'hermes',
    category: 'self-hosted',
    displayName: 'Hermes Agent',
    appName: 'Hermes',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'Hermes',
    hintKey: 'imShell.external.platformHermesHint',
    hintFallback: 'Self-hosted Hermes daemon with real-time SSE events'
  },
  {
    id: 'coze',
    category: 'workflow',
    displayName: 'Coze Bot',
    appName: 'Coze',
    defaultTransport: 'webhook',
    supportsRealtime: true,
    suggestedName: 'Coze Bot',
    hintKey: 'imShell.external.platformCozeHint',
    hintFallback: 'Coze workflow webhook trigger + gateway reply API'
  },
  {
    id: 'dify',
    category: 'workflow',
    displayName: 'Dify Workflow',
    appName: 'Dify',
    defaultTransport: 'webhook',
    supportsRealtime: true,
    suggestedName: 'Dify Agent',
    hintKey: 'imShell.external.platformDifyHint',
    hintFallback: 'Dify app or workflow node bridged over webhook + REST'
  },
  {
    id: 'n8n',
    category: 'workflow',
    displayName: 'n8n AI Agent',
    appName: 'n8n',
    defaultTransport: 'webhook',
    supportsRealtime: true,
    suggestedName: 'n8n Agent',
    hintKey: 'imShell.external.platformN8nHint',
    hintFallback: 'n8n Webhook node wake-up with HTTP Request replies'
  },
  {
    id: 'custom',
    category: 'workflow',
    displayName: 'Custom HTTP / SSE',
    appName: 'Custom Agent',
    defaultTransport: 'sse',
    supportsRealtime: true,
    suggestedName: 'Custom Agent',
    hintKey: 'imShell.external.platformCustomHint',
    hintFallback: 'Any agent speaking the /api/v1 gateway protocol'
  }
] as const

export function findExternalAgentPreset(platform: string): ExternalAgentPreset | null {
  const normalized = platform.trim().toLowerCase()
  return EXTERNAL_AGENT_PRESETS.find((preset) => preset.id === normalized) ?? null
}

export function formatExternalPlatformName(platform: string): string {
  const preset = findExternalAgentPreset(platform)
  if (preset) {
    return preset.displayName
  }
  return platform
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}

export function formatExternalPlatformAppName(platform: string): string {
  const preset = findExternalAgentPreset(platform)
  if (preset) {
    return preset.appName
  }
  return formatExternalPlatformName(platform)
}

export function externalPlatformSupportsRealtime(platform: string): boolean {
  return findExternalAgentPreset(platform)?.supportsRealtime ?? true
}

export function effectiveExternalTransport(
  platform: string,
  mode?: ExternalTransportMode
): ExternalResolvedTransport {
  if (mode && mode !== 'auto') {
    return mode
  }
  return findExternalAgentPreset(platform)?.defaultTransport ?? 'polling'
}
