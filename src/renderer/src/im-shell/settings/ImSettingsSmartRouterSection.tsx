import React, { useCallback, useEffect, useState } from 'react'
import { Check, Loader2, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import {
  DEFAULT_SMART_ROUTER_MAX_RESPONDERS,
  type SmartRouterConfigView
} from '../../../../shared/external-agents/smart-router-types'
import { getSmartRouterConfig, saveSmartRouterConfig } from '../external-bots/use-external-bots'
import { ImCoseatAccountCard } from '../ImCoseatAccountCard'
import { ImSettingsCard, ImSettingsRow } from './ImSettingsCard'

export function ImSettingsSmartRouterSection(): React.JSX.Element {
  const t = useTranslate()
  const [config, setConfig] = useState<SmartRouterConfigView | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [maxRespondersDraft, setMaxRespondersDraft] = useState(
    String(DEFAULT_SMART_ROUTER_MAX_RESPONDERS)
  )

  const applyView = useCallback((view: SmartRouterConfigView) => {
    setConfig(view)
    setMaxRespondersDraft(String(view.maxResponders))
  }, [])

  const reloadConfig = useCallback(async () => {
    try {
      const view = await getSmartRouterConfig()
      applyView(view)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setLoading(false)
  }, [applyView])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const view = await getSmartRouterConfig()
        if (!cancelled) {
          applyView(view)
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : String(error))
        }
      }
      if (!cancelled) {
        setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [applyView])

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = maxRespondersDraft.trim()
    const parsedMax = trimmed.length > 0 ? Number(trimmed) : Number.NaN
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 10) {
      toast.error(
        t(
          'imShell.settings.smartRouterInvalidMaxResponders',
          'Max responders must be an integer between 1 and 10'
        )
      )
      return
    }

    setSaving(true)
    try {
      const next = await saveSmartRouterConfig({ maxResponders: parsedMax })
      applyView(next)
      toast.success(t('imShell.settings.smartRouterSaved', 'Smart routing settings saved'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSaving(false)
  }

  const handleResetDefault = () => {
    setMaxRespondersDraft(String(DEFAULT_SMART_ROUTER_MAX_RESPONDERS))
  }

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        <span>{t('imShell.settings.loading', 'Loading settings…')}</span>
      </div>
    )
  }

  return (
    <form onSubmit={(event) => void handleSave(event)} className="space-y-5">
      <ImCoseatAccountCard variant="card" onAccountChanged={() => void reloadConfig()} />

      <ImSettingsCard
        title={t('imShell.settings.smartRouterPolicyTitle', 'Routing Policy')}
        description={t(
          'imShell.settings.smartRouterPolicyDesc',
          'Control how many assistants built-in Smart Routing can wake for a single group message.'
        )}
        headerAction={
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={saving || maxRespondersDraft === String(DEFAULT_SMART_ROUTER_MAX_RESPONDERS)}
            onClick={handleResetDefault}
          >
            <RotateCcw className="size-3.5" />
            {t('imShell.settings.smartRouterResetDefaults', 'Reset default')}
          </Button>
        }
      >
        <ImSettingsRow
          label={t('imShell.settings.smartRouterMaxRespondersLabel', 'Max responders')}
          description={t(
            'imShell.settings.smartRouterMaxRespondersDesc',
            'Choose an integer from 1 to 10 (default 3). Applies immediately to built-in Smart Routing.'
          )}
          control={
            <Input
              id="im-smart-router-max"
              aria-label={t('imShell.settings.smartRouterMaxRespondersLabel', 'Max responders')}
              variant="code"
              type="number"
              step="1"
              min="1"
              max="10"
              className="w-24 text-right"
              value={maxRespondersDraft}
              onChange={(event) => setMaxRespondersDraft(event.target.value)}
            />
          }
        />
        {config && !config.configured ? (
          <div className="px-4 py-2.5 text-2xs leading-relaxed text-muted-foreground">
            {t(
              'imShell.settings.smartRouterSignInRequiredHint',
              'Built-in Smart Routing is available to signed-in Coseat accounts. Sign in above to enable it.'
            )}
          </div>
        ) : null}
      </ImSettingsCard>

      <div className="flex items-center justify-end gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <Check className="size-3.5" />
          )}
          {t('imShell.settings.smartRouterSaveButton', 'Save smart routing settings')}
        </Button>
      </div>
    </form>
  )
}
