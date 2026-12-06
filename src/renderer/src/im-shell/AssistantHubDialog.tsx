import React, { useEffect, useState } from 'react'
import { Cloud, Laptop, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { BOT_AGENTS, type BotAgent } from '../../../shared/bot-types'
import type {
  ExternalAgentRecord,
  ExternalGatewayStatus
} from '../../../shared/external-agents/external-agent-types'
import { ExternalAssistantAuthGate } from './external-bots/ExternalAssistantAuthGate'
import { ExternalBotPairingPanel } from './external-bots/ExternalBotPairingPanel'
import { useCloudAccountStatus } from './external-bots/use-cloud-account-status'
import { LocalAgentPickerPanel } from './LocalAgentPickerPanel'
import { handleHorizontalTabListKeyDown } from './tablist-keyboard-navigation'

export type AssistantHubTab = 'local' | 'external'
const ASSISTANT_HUB_TABS: readonly AssistantHubTab[] = ['local', 'external']

export function AssistantHubDialog({
  open,
  initialTab = 'local',
  externalAgents,
  gatewayStatus,
  onOpenChange,
  onPickLocalAgent,
  onCreateBlankLocal,
  onRefreshExternal
}: {
  open: boolean
  initialTab?: AssistantHubTab
  externalAgents: readonly ExternalAgentRecord[]
  gatewayStatus: ExternalGatewayStatus | null
  onOpenChange: (open: boolean) => void
  onPickLocalAgent: (agent: BotAgent) => void
  onCreateBlankLocal: () => void
  onRefreshExternal: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [tab, setTab] = useState<AssistantHubTab>(initialTab)
  const { signedIn, loading: accountLoading } = useCloudAccountStatus()

  useEffect(() => {
    if (open) {
      setTab(initialTab)
    }
  }, [initialTab, open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="list" scrollable showCloseButton data-im-portal="true">
        <DialogHeader>
          <DialogTitle>{t('imShell.hub.title', 'Add an assistant')}</DialogTitle>
          <DialogDescription>
            {t(
              'imShell.hub.description',
              'Create any of the {{count}} native local coding assistants, or connect a cloud, self-hosted, or workflow assistant via gateway.',
              { count: BOT_AGENTS.length }
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Top-level segmented switcher: Local native vs Cloud/External */}
          <div
            role="tablist"
            aria-label={t('imShell.hub.tabsAria', 'Assistant source')}
            className="grid grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1"
          >
            <button
              type="button"
              role="tab"
              tabIndex={tab === 'local' ? 0 : -1}
              aria-selected={tab === 'local'}
              onClick={() => setTab('local')}
              onKeyDown={(event) =>
                handleHorizontalTabListKeyDown(event, ASSISTANT_HUB_TABS, tab, setTab)
              }
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                tab === 'local'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Laptop aria-hidden="true" className="size-3.5" />
              {t('imShell.hub.tabLocal', 'Local assistants ({{count}})', {
                count: BOT_AGENTS.length
              })}
            </button>
            <button
              type="button"
              role="tab"
              tabIndex={tab === 'external' ? 0 : -1}
              aria-selected={tab === 'external'}
              onClick={() => setTab('external')}
              onKeyDown={(event) =>
                handleHorizontalTabListKeyDown(event, ASSISTANT_HUB_TABS, tab, setTab)
              }
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                tab === 'external'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Cloud aria-hidden="true" className="size-3.5" />
              {t('imShell.hub.tabExternal', 'Cloud & external')}
            </button>
          </div>

          {tab === 'local' ? (
            <LocalAgentPickerPanel
              open={open}
              onPickAgent={(agent) => {
                onOpenChange(false)
                onPickLocalAgent(agent)
              }}
              onCreateBlank={() => {
                onOpenChange(false)
                onCreateBlankLocal()
              }}
              onOpenTemplates={() => onOpenChange(false)}
            />
          ) : accountLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              {t('imShell.settings.loading', 'Loading settings…')}
            </div>
          ) : !signedIn ? (
            <ExternalAssistantAuthGate
              variant="hub"
              onSwitchToLocal={() => setTab('local')}
              onSignedIn={onRefreshExternal}
            />
          ) : (
            <ExternalBotPairingPanel
              externalAgents={externalAgents}
              gatewayStatus={gatewayStatus}
              onRefresh={onRefreshExternal}
              onDone={() => onOpenChange(false)}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
