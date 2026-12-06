import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, KeyRound, RefreshCw, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  EXTERNAL_AGENT_PRESETS,
  type ExternalAgentPresetCategory
} from '../../../../shared/external-agents/external-agent-presets'
import {
  DEFAULT_EXTERNAL_CLI_SANDBOX_MODE,
  EXTERNAL_AGENT_ROLE_MAX_LENGTH,
  EXTERNAL_PLATFORM_SLUG_RE,
  remoteCliSandboxCapability,
  type ExternalAgentRecord,
  type ExternalCliSandboxMode,
  type ExternalGatewayStatus,
  type ExternalPairingCode,
  type ExternalTransportMode
} from '../../../../shared/external-agents/external-agent-types'
import { ExternalAgentAvatar } from './ExternalAgentAvatar'
import { ExternalCliSandboxPicker } from './ExternalCliSandboxPicker'
import { ExternalPairingStatusCard } from './ExternalPairingStatusCard'
import { externalPresetHint, externalTransportLabel } from './external-preset-hints'
import {
  configureExternalEdge,
  createExternalPairingCode,
  ensureExternalRelay
} from './use-external-bots'

type CategoryFilter = 'all' | ExternalAgentPresetCategory

const TRANSPORT_OPTIONS: readonly ExternalTransportMode[] = ['auto', 'webhook', 'polling', 'sse']

export function ExternalBotPairingPanel({
  externalAgents,
  gatewayStatus,
  onRefresh,
  onDone
}: {
  externalAgents: readonly ExternalAgentRecord[]
  gatewayStatus: ExternalGatewayStatus | null
  onRefresh: () => void
  onDone: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [query, setQuery] = useState('')
  const [presetId, setPresetId] = useState<string>(EXTERNAL_AGENT_PRESETS[0]?.id ?? 'claude')
  const [customSlug, setCustomSlug] = useState('')
  const [transportMode, setTransportMode] = useState<ExternalTransportMode>('auto')
  const [sandboxMode, setSandboxMode] = useState<ExternalCliSandboxMode>(
    DEFAULT_EXTERNAL_CLI_SANDBOX_MODE
  )
  const [suggestedName, setSuggestedName] = useState('')
  const [role, setRole] = useState('')
  const [pairing, setPairing] = useState<ExternalPairingCode | null>(null)
  const [baselineAgentIds, setBaselineAgentIds] = useState<readonly string[]>([])
  const [busy, setBusy] = useState(false)
  const [retryingRelay, setRetryingRelay] = useState(false)
  const warmedManagedRef = useRef(false)

  useEffect(() => {
    if (
      warmedManagedRef.current ||
      !gatewayStatus ||
      !gatewayStatus.managedRelayAvailable ||
      gatewayStatus.tunnelState !== 'disabled' ||
      gatewayStatus.tunnelLastError
    ) {
      return
    }
    warmedManagedRef.current = true
    void ensureExternalRelay()
      .then(() => onRefresh())
      .catch(() => undefined)
  }, [gatewayStatus, onRefresh])

  const handleRetryRelay = async () => {
    setRetryingRelay(true)
    try {
      await configureExternalEdge({ relayMode: 'managed' })
      onRefresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setRetryingRelay(false)
  }

  const pairedAgent = useMemo(() => {
    if (!pairing) {
      return null
    }
    const baseline = new Set(baselineAgentIds)
    return externalAgents.find((agent) => !baseline.has(agent.id)) ?? null
  }, [baselineAgentIds, externalAgents, pairing])

  const filteredPresets = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return EXTERNAL_AGENT_PRESETS.filter((preset) => {
      if (category !== 'all' && preset.category !== category) {
        return false
      }
      if (!needle) {
        return true
      }
      return (
        preset.displayName.toLowerCase().includes(needle) ||
        preset.id.toLowerCase().includes(needle) ||
        externalPresetHint(preset.id, t).toLowerCase().includes(needle)
      )
    })
  }, [category, query, t])

  const normalizedCustomSlug = customSlug.trim().toLowerCase()
  const customSlugInvalid =
    presetId === 'custom' &&
    normalizedCustomSlug.length > 0 &&
    !EXTERNAL_PLATFORM_SLUG_RE.test(normalizedCustomSlug)
  const effectivePlatform =
    presetId === 'custom' && normalizedCustomSlug.length > 0 ? normalizedCustomSlug : presetId

  const handleGenerate = async () => {
    if (customSlugInvalid) {
      toast.error(
        t(
          'imShell.external.invalidSlug',
          'Platform slug must use lowercase letters, numbers, hyphens, or underscores.'
        )
      )
      return
    }
    setBusy(true)
    setBaselineAgentIds(externalAgents.map((agent) => agent.id))
    try {
      const created = await createExternalPairingCode({
        platform: effectivePlatform,
        suggestedName: suggestedName.trim() || undefined,
        role: role.trim() || undefined,
        transportMode,
        ...(remoteCliSandboxCapability(effectivePlatform) === 'full' ? { sandboxMode } : {})
      })
      setPairing(created)
      onRefresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setBusy(false)
  }

  return (
    <div className="space-y-3.5">
      {gatewayStatus?.tunnelLastError ? (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-3 py-2 text-2xs text-foreground">
          <div className="flex min-w-0 items-start gap-2">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            <div className="min-w-0 space-y-0.5 leading-relaxed">
              <div className="font-medium">
                {t('imShell.external.relayFailedTitle', 'Remote connection unavailable')}
              </div>
              <div className="break-words text-muted-foreground">
                {gatewayStatus.tunnelLastError}
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="shrink-0"
            disabled={retryingRelay}
            onClick={() => void handleRetryRelay()}
          >
            <RefreshCw
              className={cn('size-3', retryingRelay && 'animate-spin motion-reduce:animate-none')}
            />
            {t('imShell.external.relayRetry', 'Retry')}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex min-w-44 flex-1 items-center">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t(
              'imShell.external.searchPresetPlaceholder',
              'Search Codex, Grok, Muse, Dify, n8n…'
            )}
            aria-label={t('imShell.external.searchPresetAria', 'Search external platforms')}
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
        <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5">
          {(
            [
              ['all', t('imShell.external.catAll', 'All')],
              ['cloud', t('imShell.external.catCloud', 'Cloud')],
              ['self-hosted', t('imShell.external.catSelfHosted', 'Self-hosted')],
              ['workflow', t('imShell.external.catWorkflow', 'Workflow')]
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id)}
              className={cn(
                'rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                category === id
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        data-im-portal="true"
        className="scrollbar-sleek overscroll-contain grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5"
      >
        {filteredPresets.map((preset) => {
          const selected = presetId === preset.id
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setPresetId(preset.id)
                setPairing(null)
              }}
              className={cn(
                'flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-[transform,border-color,background-color] duration-100 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none',
                selected
                  ? 'border-foreground/40 bg-accent/70 shadow-xs'
                  : 'border-border/80 bg-background hover:bg-muted/40'
              )}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <ExternalAgentAvatar
                  platform={preset.id}
                  iconSize={13}
                  className="size-5 rounded-md border-border/60 shadow-none"
                />
                {preset.displayName}
              </span>
              <span className="line-clamp-2 text-2xs leading-snug text-muted-foreground">
                {externalPresetHint(preset.id, t)}
              </span>
            </button>
          )
        })}
      </div>

      {presetId === 'custom' ? (
        <Input
          value={customSlug}
          onChange={(event) => {
            setCustomSlug(event.target.value)
            setPairing(null)
          }}
          placeholder={t(
            'imShell.external.customSlugPlaceholder',
            'Optional custom platform slug (e.g. feishu-bot, langgraph)'
          )}
          density="compact"
          surface="background"
          aria-invalid={customSlugInvalid}
        />
      ) : null}

      <ExternalCliSandboxPicker
        platform={effectivePlatform}
        value={sandboxMode}
        onChange={(next) => {
          setSandboxMode(next)
          setPairing(null)
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-medium text-muted-foreground">
          {t('imShell.external.transportModeLabel', 'Connection protocol')}
        </span>
        <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5">
          {TRANSPORT_OPTIONS.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setTransportMode(mode)
                setPairing(null)
              }}
              className={cn(
                'rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                transportMode === mode
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {externalTransportLabel(mode, t)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              value={suggestedName}
              onChange={(event) => setSuggestedName(event.target.value)}
              placeholder={t(
                'imShell.external.namePlaceholder',
                'Optional assistant display name (e.g. Research Muse)'
              )}
              density="compact"
              surface="background"
            />
          </div>
          <Button
            type="button"
            size="sm"
            disabled={busy || customSlugInvalid}
            onClick={() => void handleGenerate()}
          >
            <KeyRound className="size-3.5" />
            {t('imShell.external.generateCode', 'Generate code')}
          </Button>
        </div>

        <Textarea
          value={role}
          maxLength={EXTERNAL_AGENT_ROLE_MAX_LENGTH}
          rows={2}
          onChange={(event) => setRole(event.target.value)}
          placeholder={t(
            'imShell.external.pairingRolePlaceholder',
            'Identity & responsibilities (optional, e.g. Backend architect for code review)'
          )}
          aria-label={t(
            'imShell.external.pairingRoleLabel',
            'Identity & responsibilities (optional)'
          )}
          className="min-h-14"
        />
      </div>

      {pairing ? (
        <ExternalPairingStatusCard
          pairing={pairing}
          pairedAgent={pairedAgent}
          onRetryRelay={
            gatewayStatus?.managedRelayAvailable ? () => void handleRetryRelay() : undefined
          }
          onDone={onDone}
        />
      ) : null}
    </div>
  )
}
