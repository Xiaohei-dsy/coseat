import React, { useState } from 'react'
import { Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  CoseatSocialAccessPolicy,
  CoseatSocialDelegationPolicy,
  CoseatSocialGroupAssistant
} from '../../../../shared/external-agents/coseat-social-types'

function parseAccessPolicy(value: string): CoseatSocialAccessPolicy {
  if (value === 'confirm_each_ask' || value === 'allow_direct_ask') {
    return value
  }
  return 'owner_only'
}

function parseDelegationPolicy(value: string): CoseatSocialDelegationPolicy {
  if (value === 'off' || value === 'allow_with_guardrail') {
    return value
  }
  return 'same_owner'
}

export function CloudAssistantPolicyControls({
  conversationId,
  assistant,
  isMine,
  localPolicy,
  localDelegationPolicy,
  askSupported,
  canEnableRemoteDirect,
  onUpdateAssistantPolicy
}: {
  conversationId: string
  assistant: CoseatSocialGroupAssistant
  isMine: boolean
  localPolicy: CoseatSocialAccessPolicy
  localDelegationPolicy: CoseatSocialDelegationPolicy
  askSupported: boolean
  canEnableRemoteDirect: boolean
  onUpdateAssistantPolicy: (input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    roleSummary?: string
    remoteDirectEnabled?: boolean
  }) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [editingSummary, setEditingSummary] = useState(false)
  const [summaryDraft, setSummaryDraft] = useState('')
  const [savingSummary, setSavingSummary] = useState(false)
  const currentRoleSummary = (assistant.roleSummary ?? '').trim()

  if (!isMine) {
    return (
      <div className="space-y-1 text-2xs text-muted-foreground">
        {currentRoleSummary ? (
          <p className="line-clamp-2 text-foreground/80">{currentRoleSummary}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>
            {t('imShell.social.guardrailLabel', 'Guardrail')}:{' '}
            {assistant.accessLabel === 'owner_only'
              ? t('imShell.social.policyOwnerOnlyShort', 'Owner only')
              : assistant.accessLabel === 'confirm_each_ask'
                ? t('imShell.social.policyConfirmShort', 'Approval')
                : t('imShell.social.policyDirectShort', 'Sandbox')}
          </span>
          <span>·</span>
          <span>
            {t('imShell.social.delegationLabelShort', 'A2A')}:{' '}
            {localDelegationPolicy === 'off'
              ? t('imShell.social.delegationOffShort', 'Off')
              : localDelegationPolicy === 'allow_with_guardrail'
                ? t('imShell.social.delegationCrossShort', 'Cross-owner')
                : t('imShell.social.delegationSameShort', 'Same-owner')}
          </span>
        </div>
      </div>
    )
  }

  const saveSummary = (nextSummary: string) => {
    setSavingSummary(true)
    void onUpdateAssistantPolicy({
      conversationId,
      assistantId: assistant.id,
      policy: localPolicy,
      delegationPolicy: localDelegationPolicy,
      roleSummary: nextSummary
    })
      .then(() => {
        setEditingSummary(false)
        toast.success(t('imShell.social.roleSummaryUpdated', 'Role summary updated'))
      })
      .finally(() => setSavingSummary(false))
  }

  return (
    <>
      <select
        value={localPolicy}
        aria-label={t('imShell.social.guardrailSelect', 'Friend trigger guardrail')}
        onChange={(e) =>
          void onUpdateAssistantPolicy({
            conversationId,
            assistantId: assistant.id,
            policy: parseAccessPolicy(e.target.value),
            delegationPolicy: localDelegationPolicy
          }).then(() =>
            toast.success(t('imShell.social.policyUpdated', 'Security guardrail updated'))
          )
        }
        className="w-full rounded-lg border border-border bg-muted/40 px-2 py-1 text-2xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="owner_only">
          {t('imShell.social.policyOwnerOnly', 'Owner only (default & safest)')}
        </option>
        <option value="confirm_each_ask">
          {t('imShell.social.policyConfirmEach', 'Require my approval + ask tool guard')}
        </option>
        <option value="allow_direct_ask" disabled={!askSupported}>
          {askSupported
            ? t(
                'imShell.social.policyDirectAsk',
                'Allow direct questions (empty sandbox + ask guard)'
              )
            : t(
                'imShell.social.policyDirectUnsupported',
                'Direct questions unavailable (agent lacks ask permission mode)'
              )}
        </option>
      </select>
      <select
        value={localDelegationPolicy}
        aria-label={t('imShell.social.delegationPolicySelect', 'A2A task delegation policy')}
        onChange={(e) =>
          void onUpdateAssistantPolicy({
            conversationId,
            assistantId: assistant.id,
            policy: localPolicy,
            delegationPolicy: parseDelegationPolicy(e.target.value)
          }).then(() =>
            toast.success(t('imShell.social.delegationPolicyUpdated', 'Delegation policy updated'))
          )
        }
        className="w-full rounded-lg border border-border bg-muted/40 px-2 py-1 text-2xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="off">
          {t('imShell.social.delegationOff', 'A2A Delegation: Off (humans only)')}
        </option>
        <option value="same_owner">
          {t(
            'imShell.social.delegationSameOwner',
            'A2A Delegation: My own assistants only (default)'
          )}
        </option>
        <option value="allow_with_guardrail">
          {t(
            'imShell.social.delegationAllowGuardrail',
            'A2A Delegation: Cross-owner allowed (follows guardrail + sandbox)'
          )}
        </option>
      </select>
      {editingSummary ? (
        <div className="space-y-1.5 pt-0.5">
          <textarea
            value={summaryDraft}
            onChange={(e) => setSummaryDraft(e.target.value.slice(0, 500))}
            maxLength={500}
            rows={3}
            placeholder={t(
              'imShell.social.roleSummaryPlaceholder',
              'Describe what this assistant specializes in (visible to group & peers, max 500 chars)'
            )}
            className="w-full resize-none rounded-lg border border-border bg-background px-2 py-1.5 text-2xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>{summaryDraft.length}/500</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="xs"
                variant="ghost-muted"
                disabled={savingSummary}
                onClick={() => setEditingSummary(false)}
              >
                {t('common.cancel', 'Cancel')}
              </Button>
              {currentRoleSummary ? (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost-muted"
                  disabled={savingSummary}
                  onClick={() => saveSummary('')}
                >
                  {t('common.clear', 'Clear')}
                </Button>
              ) : null}
              <Button
                type="button"
                size="xs"
                disabled={savingSummary}
                onClick={() => saveSummary(summaryDraft.trim())}
              >
                {t('common.save', 'Save')}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-2 pt-0.5 text-2xs text-muted-foreground">
          <span className="line-clamp-2 min-w-0 flex-1">
            {currentRoleSummary || t('imShell.social.roleSummaryEmpty', 'No role summary set')}
          </span>
          <button
            type="button"
            onClick={() => {
              setSummaryDraft(currentRoleSummary)
              setEditingSummary(true)
            }}
            className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[10px] hover:bg-accent hover:text-foreground"
          >
            <Pencil className="size-2.5" />
            {t('common.edit', 'Edit')}
          </button>
        </div>
      )}
      {canEnableRemoteDirect ? (
        <label className="flex cursor-pointer items-center gap-1.5 pt-0.5 text-2xs text-muted-foreground">
          <input
            type="checkbox"
            checked={Boolean(assistant.remoteDirectEnabled)}
            onChange={(e) =>
              void onUpdateAssistantPolicy({
                conversationId,
                assistantId: assistant.id,
                policy: localPolicy,
                delegationPolicy: localDelegationPolicy,
                remoteDirectEnabled: e.target.checked
              }).then(() =>
                toast.success(t('imShell.social.policyUpdated', 'Security guardrail updated'))
              )
            }
            className="size-3 rounded border-input accent-primary"
          />
          <span>
            {t(
              'imShell.social.remoteOfflineWakeToggle',
              'Allow cloud direct reply when I am offline (requires Direct Ask)'
            )}
          </span>
        </label>
      ) : null}
    </>
  )
}
