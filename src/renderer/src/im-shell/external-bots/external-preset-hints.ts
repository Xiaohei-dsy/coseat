import type { Translate } from '@/i18n/use-translate'
import type { ExternalTransportMode } from '../../../../shared/external-agents/external-agent-types'

export function externalPresetHint(id: string, t: Translate): string {
  switch (id) {
    case 'grok':
      return t(
        'imShell.external.platformGrokHint',
        'Instant webhook wake-up + daily fallback check-in'
      )
    case 'muse':
      return t('imShell.external.platformMuseHint', 'Cloud VM scheduled polling check-in')
    case 'chatgpt':
      return t('imShell.external.platformChatgptHint', 'Custom GPT Actions or scheduled cloud task')
    case 'claude':
      return t('imShell.external.platformClaudeHint', 'Cloud Claude agent via polling or webhook')
    case 'gemini':
      return t('imShell.external.platformGeminiHint', 'Cloud Gemini agent or Workspace automation')
    case 'codex':
      return t(
        'imShell.external.platformCodexHint',
        'Link pairing for Codex CLI on any machine or VPS'
      )
    case 'claude-code':
      return t(
        'imShell.external.platformClaudeCodeHint',
        'Link pairing for remote Claude Code CLI sessions'
      )
    case 'antigravity':
      return t(
        'imShell.external.platformAntigravityHint',
        'Link a remote Antigravity agent via SSE bridge daemon'
      )
    case 'opencode':
      return t(
        'imShell.external.platformOpencodeHint',
        'Link a remote OpenCode CLI agent with real-time SSE events'
      )
    case 'openclaw':
      return t(
        'imShell.external.platformOpenclawHint',
        'Real-time SSE event stream or long-polling'
      )
    case 'hermes':
      return t('imShell.external.platformHermesHint', 'Self-hosted Hermes daemon with SSE events')
    case 'coze':
      return t('imShell.external.platformCozeHint', 'Coze workflow webhook trigger + REST reply')
    case 'dify':
      return t('imShell.external.platformDifyHint', 'Dify app or workflow node via webhook + REST')
    case 'n8n':
      return t('imShell.external.platformN8nHint', 'n8n Webhook trigger with HTTP Request replies')
    default:
      return t(
        'imShell.external.platformCustomHint',
        'Any agent speaking the /api/v1 gateway protocol'
      )
  }
}

export function externalTransportLabel(mode: ExternalTransportMode, t: Translate): string {
  if (mode === 'webhook') {
    return t('imShell.external.modeWebhook', 'Webhook')
  }
  if (mode === 'polling') {
    return t('imShell.external.modePolling', 'Polling')
  }
  if (mode === 'sse') {
    return t('imShell.external.modeSse', 'SSE')
  }
  return t('imShell.external.modeAuto', 'Auto')
}
