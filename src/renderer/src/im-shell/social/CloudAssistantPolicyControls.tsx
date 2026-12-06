import React from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type {
  CoseatSocialAccessPolicy,
  CoseatSocialGroupAssistant
} from '../../../../shared/external-agents/coseat-social-types'

function parseAccessPolicy(value: string): CoseatSocialAccessPolicy {
  if (value === 'confirm_each_ask' || value === 'allow_direct_ask') {
    return value
  }
  return 'owner_only'
}

export function CloudAssistantPolicyControls({
  conversationId,
  assistant,
  isMine,
  localPolicy,
  askSupported,
  canEnableRemoteDirect,
  onUpdateAssistantPolicy
}: {
  conversationId: string
  assistant: CoseatSocialGroupAssistant
  isMine: boolean
  localPolicy: CoseatSocialAccessPolicy
  askSupported: boolean
  canEnableRemoteDirect: boolean
  onUpdateAssistantPolicy: (input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    remoteDirectEnabled?: boolean
  }) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()

  if (!isMine) {
    return (
      <div className="text-2xs text-muted-foreground">
        {t('imShell.social.guardrailLabel', 'Guardrail')}:{' '}
        {assistant.accessLabel === 'owner_only'
          ? t('imShell.social.policyOwnerOnlyShort', 'Owner only')
          : assistant.accessLabel === 'confirm_each_ask'
            ? t('imShell.social.policyConfirmShort', 'Approval')
            : t('imShell.social.policyDirectShort', 'Sandbox')}
      </div>
    )
  }

  const policyHint =
    localPolicy === 'owner_only'
      ? t(
          'imShell.social.policyHintOwnerOnly',
          'Only you and your own assistants can trigger this assistant.'
        )
      : localPolicy === 'confirm_each_ask'
        ? t(
            'imShell.social.policyHintConfirmEach',
            'Friend mentions and cross-owner delegations require your approval in an isolated sandbox.'
          )
        : t(
            'imShell.social.policyHintDirectAsk',
            'Friend mentions and cross-owner delegations run in an empty sandbox with ask tool guard.'
          )

  return (
    <>
      <div className="space-y-1">
        <select
          value={localPolicy}
          aria-label={t('imShell.social.guardrailSelect', 'Friend trigger guardrail')}
          onChange={(e) =>
            void onUpdateAssistantPolicy({
              conversationId,
              assistantId: assistant.id,
              policy: parseAccessPolicy(e.target.value)
            }).then(() =>
              toast.success(t('imShell.social.policyUpdated', 'Security guardrail updated'))
            )
          }
          className="w-full rounded-lg border border-border bg-muted/40 px-2 py-1 text-2xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="owner_only">
            {t('imShell.social.policyOwnerOnly', 'Owner only (default)')}
          </option>
          <option value="confirm_each_ask">
            {t('imShell.social.policyConfirmEach', 'Require my approval')}
          </option>
          <option value="allow_direct_ask" disabled={!askSupported}>
            {askSupported
              ? t('imShell.social.policyDirectAsk', 'Friends can ask directly')
              : t('imShell.social.policyDirectUnsupported', 'Direct ask unavailable (no ask mode)')}
          </option>
        </select>
        <p className="px-0.5 text-2xs leading-snug text-muted-foreground">{policyHint}</p>
      </div>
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
