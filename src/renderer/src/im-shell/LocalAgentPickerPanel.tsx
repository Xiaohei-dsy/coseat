import React, { useMemo, useState } from 'react'
import { ChevronRight, LayoutTemplate, Plus, RefreshCw, Search, X } from 'lucide-react'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { openBotTemplates } from '@/components/bots/templates/bot-templates-open'
import { useNewBotAgentMenu } from '@/components/bots/use-bot-agent-choices'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { getAgentCatalog, type AgentCatalogEntry } from '@/lib/agent-catalog/agent-catalog'
import { useDetectedAgents } from '@/lib/agent-session/launch/inventory/useDetectedAgents'
import { cn } from '@/lib/class-names'
import { BOT_AGENTS, type BotAgent } from '../../../shared/bot-types'
import { BOT_TEMPLATES } from '../../../shared/bots/bot-templates'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { LocalAgentPickerCard } from './LocalAgentPickerCard'

const DISPLAY_ALIAS_BY_AGENT: Partial<Record<BotAgent, string>> = {
  codebuddy: 'Workbuddy',
  'qwen-code': 'qodercn'
}

const PREFERRED_LOCAL_AGENT_ORDER: readonly BotAgent[] = [
  'claude',
  'codex',
  'antigravity',
  'codebuddy',
  'qwen-code',
  'grok'
]

const DEFAULT_LOCAL_AGENT_ORDER: readonly BotAgent[] = [
  ...PREFERRED_LOCAL_AGENT_ORDER,
  ...BOT_AGENTS.filter((agent) => !PREFERRED_LOCAL_AGENT_ORDER.includes(agent))
]

export function LocalAgentPickerPanel({
  open,
  onPickAgent,
  onCreateBlank,
  onOpenTemplates
}: {
  open: boolean
  onPickAgent: (agent: BotAgent) => void
  onCreateBlank: () => void
  onOpenTemplates: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const menu = useNewBotAgentMenu(LOCAL_EXECUTION_HOST_ID, open)
  const localInventory = useDetectedAgents(open ? { kind: 'local' } : undefined, 'all')
  const catalog = getAgentCatalog()

  const catalogById = useMemo(
    () => new Map<string, AgentCatalogEntry>(catalog.map((entry) => [entry.id, entry])),
    [catalog]
  )

  const detectedIds = useMemo<ReadonlySet<string>>(() => {
    if (menu.model.state !== 'settled') {
      return new Set()
    }
    return new Set(menu.model.detection.detectedIds ?? [])
  }, [menu.model])

  const { orderedAgents, readyCount } = useMemo<{
    orderedAgents: readonly BotAgent[]
    readyCount: number
  }>(() => {
    const installed: BotAgent[] = []
    const others: BotAgent[] = []
    for (const agent of DEFAULT_LOCAL_AGENT_ORDER) {
      if (detectedIds.has(agent)) {
        installed.push(agent)
      } else {
        others.push(agent)
      }
    }
    return {
      orderedAgents: [...installed, ...others],
      readyCount: installed.length
    }
  }, [detectedIds])

  const filteredAgents = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) {
      return orderedAgents
    }
    return orderedAgents.filter((agent) => {
      const label = botAgentLabel(agent).toLowerCase()
      const displayAlias = DISPLAY_ALIAS_BY_AGENT[agent]
      const searchAliases = catalogById.get(agent)?.searchAliases ?? []
      return (
        label.includes(needle) ||
        agent.toLowerCase().includes(needle) ||
        (displayAlias ? displayAlias.toLowerCase().includes(needle) : false) ||
        searchAliases.some((alias) => alias.toLowerCase().includes(needle))
      )
    })
  }, [catalogById, orderedAgents, query])

  const isRefreshing =
    localInventory.isRefreshing ||
    (menu.model.state === 'settled' && menu.model.detection.isRefreshing)

  return (
    <div className="space-y-3.5">
      {/* Quick actions: Orca built-in templates & blank bot */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            onOpenTemplates()
            openBotTemplates()
          }}
          className="group flex items-center gap-2.5 rounded-xl border border-border/80 bg-card px-3 py-2.5 text-left transition-[transform,background-color,border-color] duration-100 ease-out hover:border-foreground/25 hover:bg-accent/50 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
            <LayoutTemplate className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-foreground">
              {t('imShell.hub.templatesTitle', 'Bot templates')}
            </span>
            <span className="block truncate text-2xs text-muted-foreground">
              {t('imShell.hub.templatesHint', '{{count}} ready-made workflows', {
                count: BOT_TEMPLATES.length
              })}
            </span>
          </span>
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
        </button>

        <button
          type="button"
          onClick={onCreateBlank}
          className="group flex items-center gap-2.5 rounded-xl border border-border/80 bg-card px-3 py-2.5 text-left transition-[transform,background-color,border-color] duration-100 ease-out hover:border-foreground/25 hover:bg-accent/50 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Plus className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-foreground">
              {t('imShell.hub.blankLocalTitle', 'Blank local bot')}
            </span>
            <span className="block truncate text-2xs text-muted-foreground">
              {t('imShell.hub.blankLocalHint', 'Open local assistant setup dialog')}
            </span>
          </span>
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </div>

      {/* Search bar + count summary */}
      <div className="flex items-center gap-2">
        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(
              'imShell.hub.searchLocalPlaceholder',
              'Search all {{count}} native CLI agents…',
              { count: BOT_AGENTS.length }
            )}
            aria-label={t('imShell.hub.searchLocalAria', 'Search native CLI agents')}
            density="compact"
            surface="background"
            inset="leadingIcon"
            adornment={query ? 'trailing' : 'none'}
          />
          {query ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('imShell.sidebar.clearSearch', 'Clear search')}
              className="absolute right-0.5"
              onClick={() => setQuery('')}
            >
              <X className="size-3" />
            </Button>
          ) : null}
        </div>
        <span className="shrink-0 text-2xs text-muted-foreground">
          {menu.model.state === 'settled'
            ? t('imShell.hub.readySummary', '{{ready}} ready · {{total}} total', {
                ready: readyCount,
                total: BOT_AGENTS.length
              })
            : t('imShell.hub.totalSummary', '{{total}} native agents', {
                total: BOT_AGENTS.length
              })}
        </span>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          onClick={() => void localInventory.refresh()}
          disabled={isRefreshing}
          title={t('imShell.hub.refreshTitle', 'Re-scan locally installed CLI agents')}
          aria-label={t('imShell.hub.refreshTitle', 'Re-scan locally installed CLI agents')}
        >
          <RefreshCw
            className={cn('size-3', isRefreshing && 'animate-spin motion-reduce:animate-none')}
          />
          <span>
            {isRefreshing
              ? t('imShell.hub.refreshing', 'Refreshing…')
              : t('imShell.hub.refresh', 'Refresh')}
          </span>
        </Button>
      </div>

      {/* Native CLI agents grid */}
      {filteredAgents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-muted/30 px-4 py-6 text-center text-xs text-muted-foreground">
          {t('imShell.hub.noMatchingAgents', 'No matching native assistants')}
        </div>
      ) : (
        <div className="relative">
          <div className="scrollbar-sleek overscroll-contain grid max-h-72 grid-cols-2 items-start gap-1.5 overflow-y-auto pr-0.5 pb-4">
            {filteredAgents.map((agent) => (
              <LocalAgentPickerCard
                key={agent}
                agent={agent}
                open={open}
                installed={detectedIds.has(agent)}
                isDefault={menu.defaultAgent === agent}
                label={botAgentLabel(agent)}
                alias={DISPLAY_ALIAS_BY_AGENT[agent]}
                homepageUrl={catalogById.get(agent)?.homepageUrl}
                onPickAgent={onPickAgent}
              />
            ))}
          </div>
          {filteredAgents.length > 6 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-linear-to-t from-background to-transparent"
            />
          ) : null}
        </div>
      )}
    </div>
  )
}
