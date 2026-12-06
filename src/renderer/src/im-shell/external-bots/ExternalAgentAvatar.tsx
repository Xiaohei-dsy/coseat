import React from 'react'
import { Cloud } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { AGENT_FAVICON_ASSETS } from '@/components/agent/icons/agent-favicon-assets'
import { cn } from '@/lib/class-names'
import type { TerminalAgent } from '../../../../shared/agent-status/identity/terminal-agent'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'

const NATIVE_AGENT_ICON_MAP: Record<string, TerminalAgent> = {
  codex: 'codex',
  chatgpt: 'codex',
  claude: 'claude',
  'claude-code': 'claude',
  grok: 'grok',
  antigravity: 'antigravity',
  opencode: 'opencode',
  hermes: 'hermes',
  cursor: 'cursor',
  kimi: 'kimi',
  'qwen-code': 'qwen-code',
  cline: 'cline',
  devin: 'devin',
  goose: 'goose',
  copilot: 'copilot',
  kiro: 'kiro',
  pi: 'pi',
  omp: 'omp'
}

const FAVICON_LOOKUP = new Map<string, string>(
  Object.entries(AGENT_FAVICON_ASSETS).flatMap(([key, value]) =>
    typeof value === 'string' ? [[key, value]] : []
  )
)

function GeminiSparkIcon({ size }: { size: number }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z" />
    </svg>
  )
}

function WorkflowNodesIcon({ size }: { size: number }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="5" cy="12" r="2.5" />
      <circle cx="19" cy="6" r="2.5" />
      <circle cx="19" cy="18" r="2.5" />
      <path d="M7.5 12h4.2c1.2 0 1.8-.6 2.3-1.8l.8-1.9c.4-1 1-1.6 1.8-1.8" />
      <path d="M7.5 12h4.2c1.2 0 1.8.6 2.3 1.8l.8 1.9c.4 1 1 1.6 1.8 1.8" />
    </svg>
  )
}

function isSafeAvatarUrl(url: string | null | undefined): url is string {
  if (!url) {
    return false
  }
  const trimmed = url.trim()
  return trimmed.startsWith('https://') || trimmed.startsWith('data:image/')
}

function renderPlatformGlyph(platform: string, iconSize: number): React.JSX.Element {
  const normalized = platform.trim().toLowerCase()
  const mappedAgent = NATIVE_AGENT_ICON_MAP[normalized]
  if (mappedAgent) {
    return <AgentIcon agent={mappedAgent} size={iconSize} />
  }
  const bundledFavicon =
    FAVICON_LOOKUP.get(normalized) ??
    (normalized === 'muse' ? AGENT_FAVICON_ASSETS['muse' satisfies TuiAgent] : undefined) ??
    (normalized === 'openclaw' ? AGENT_FAVICON_ASSETS['openclaw' satisfies TuiAgent] : undefined)
  if (bundledFavicon) {
    return (
      <img
        src={bundledFavicon}
        alt=""
        width={iconSize}
        height={iconSize}
        className="shrink-0 rounded-sm object-contain"
        draggable={false}
      />
    )
  }
  if (normalized === 'gemini') {
    return <GeminiSparkIcon size={iconSize} />
  }
  if (normalized === 'n8n' || normalized === 'dify' || normalized === 'coze') {
    return <WorkflowNodesIcon size={iconSize} />
  }
  return <Cloud style={{ width: iconSize, height: iconSize }} className="shrink-0" />
}

export function ExternalAgentAvatar({
  platform,
  avatar,
  iconSize = 18,
  className
}: {
  platform: string
  avatar?: string | null
  iconSize?: number
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/80 bg-background text-foreground shadow-xs',
        className
      )}
    >
      {isSafeAvatarUrl(avatar) ? (
        <img src={avatar} alt="" className="size-full object-cover" draggable={false} />
      ) : (
        renderPlatformGlyph(platform, iconSize)
      )}
    </span>
  )
}
