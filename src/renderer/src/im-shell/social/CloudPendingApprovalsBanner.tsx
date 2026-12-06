import React from 'react'
import { Check, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { CoseatPendingAssistantApproval } from '../../../../shared/external-agents/coseat-social-types'

export function CloudPendingApprovalsBanner({
  approvals,
  onDecideApproval
}: {
  approvals: readonly CoseatPendingAssistantApproval[]
  onDecideApproval: (approvalId: string, decision: 'approve' | 'reject') => Promise<boolean>
}): React.JSX.Element | null {
  const t = useTranslate()
  if (approvals.length === 0) {
    return null
  }
  return (
    <div className="space-y-1.5 border-b border-border/70 bg-annotation-highlight/8 px-4 py-2.5">
      {approvals.map((apr) => {
        const isDelegation = Boolean(apr.delegationId)
        const chainText = isDelegation
          ? [
              apr.originUserName || apr.requesterName,
              ...(apr.delegationChain ?? []).map((n) => n.displayName),
              apr.assistantName
            ].join(' → ')
          : null

        return (
          <div
            key={apr.id}
            className="mx-auto flex max-w-(--chat-content-max-width) flex-wrap items-start justify-between gap-2 rounded-xl border border-annotation-highlight/25 bg-card px-3 py-2 text-xs"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-status-warning" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                  <span>
                    {isDelegation
                      ? t(
                          'imShell.social.pendingDelegationApprovalTitle',
                          'Cross-assistant delegation to {{assistant}}',
                          { assistant: apr.assistantName }
                        )
                      : t(
                          'imShell.social.pendingApprovalTitle',
                          '{{user}} asked your assistant {{assistant}}:',
                          { user: apr.requesterName, assistant: apr.assistantName }
                        )}
                  </span>
                  {isDelegation ? (
                    <span className="rounded-full bg-status-warning/15 px-1.5 py-0.25 text-[10px] font-normal text-status-warning">
                      {t('imShell.social.sandboxIsolatedBadge', 'Isolated Sandbox')}
                    </span>
                  ) : null}
                </div>
                {chainText ? (
                  <div className="break-words text-[11px] font-medium text-muted-foreground">
                    {t('imShell.social.delegationChainLabel', 'Chain: {{chain}}', {
                      chain: chainText
                    })}
                  </div>
                ) : null}
                <div className="scrollbar-sleek max-h-24 overflow-y-auto whitespace-pre-wrap text-2xs text-foreground/85">
                  {apr.promptText}
                </div>
                {isDelegation && apr.originPromptPreview ? (
                  <details className="text-[11px] text-muted-foreground">
                    <summary className="cursor-pointer select-none hover:text-foreground">
                      {t(
                        'imShell.social.viewOriginPromptToggle',
                        'Compare original prompt from {{user}}',
                        { user: apr.originUserName || apr.requesterName }
                      )}
                    </summary>
                    <div className="mt-1 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-2xs whitespace-pre-wrap text-muted-foreground">
                      {apr.originPromptPreview}
                    </div>
                  </details>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => void onDecideApproval(apr.id, 'reject')}
              >
                {t('imShell.social.rejectRun', 'Decline')}
              </Button>
              <Button
                type="button"
                size="xs"
                onClick={() => void onDecideApproval(apr.id, 'approve')}
              >
                <Check className="size-3.5" />
                {t('imShell.social.approveRun', 'Allow Once')}
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
