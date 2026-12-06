import React, { useState } from 'react'
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  CornerDownRight,
  Loader2,
  ShieldAlert,
  WifiOff,
  XCircle
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  CoseatSocialDelegation,
  CoseatSocialDelegationStatus,
  CoseatSocialMessageDelegationRole
} from '../../../../shared/external-agents/coseat-social-types'

const ACTIVE_STATUSES = new Set<CoseatSocialDelegationStatus>([
  'queued',
  'pending_approval',
  'running',
  'returning'
])

function StatusBadge({ status }: { status: CoseatSocialDelegationStatus }): React.JSX.Element {
  const t = useTranslate()
  switch (status) {
    case 'queued':
    case 'running':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
          <Loader2 className="size-2.5 animate-spin motion-reduce:animate-none" />
          {t('imShell.social.delegationRunning', 'Running')}
        </span>
      )
    case 'returning':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
          <Loader2 className="size-2.5 animate-spin motion-reduce:animate-none" />
          {t('imShell.social.delegationReturning', 'Synthesizing')}
        </span>
      )
    case 'pending_approval':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-status-warning/15 px-2 py-0.5 text-[10px] font-medium text-status-warning">
          <Clock className="size-2.5" />
          {t('imShell.social.delegationPendingApproval', 'Awaiting approval')}
        </span>
      )
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-status-success/15 px-2 py-0.5 text-[10px] font-medium text-status-success">
          <CheckCircle2 className="size-2.5" />
          {t('imShell.social.delegationCompleted', 'Completed')}
        </span>
      )
    case 'offline':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <WifiOff className="size-2.5" />
          {t('imShell.social.delegationOffline', 'Offline')}
        </span>
      )
    case 'blocked':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-status-warning/15 px-2 py-0.5 text-[10px] font-medium text-status-warning">
          <ShieldAlert className="size-2.5" />
          {t('imShell.social.delegationBlocked', 'Blocked')}
        </span>
      )
    case 'rejected':
    case 'expired':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <XCircle className="size-2.5" />
          {status === 'expired'
            ? t('imShell.social.delegationExpired', 'Timed out')
            : t('imShell.social.delegationRejected', 'Declined')}
        </span>
      )
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <Ban className="size-2.5" />
          {t('imShell.social.delegationCancelled', 'Cancelled')}
        </span>
      )
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2 py-0.5 text-[10px] font-medium text-destructive">
          <XCircle className="size-2.5" />
          {t('imShell.social.delegationFailed', 'Failed')}
        </span>
      )
  }
}

export function CloudDelegationCard({
  delegation,
  meId,
  groupOwnerUserId,
  onJumpToMessage,
  onCancelDelegation
}: {
  delegation: CoseatSocialDelegation
  meId: string | null
  groupOwnerUserId: string | null
  onJumpToMessage: (messageId: string) => void
  onCancelDelegation: (conversationId: string, delegationId: string) => Promise<unknown>
}): React.JSX.Element {
  const t = useTranslate()
  const [cancelling, setCancelling] = useState(false)

  const isActive = ACTIVE_STATUSES.has(delegation.status)
  const canCancel = Boolean(
    isActive &&
    meId &&
    (meId === delegation.originUserId ||
      meId === delegation.toAssistantSnapshot.ownerUserId ||
      meId === groupOwnerUserId)
  )
  const jumpTargetId = delegation.returnReplyMessageId ?? delegation.childReplyMessageId

  return (
    <div
      data-slot="cloud-delegation-card"
      data-delegation-id={delegation.id}
      className="mt-2 rounded-xl border border-border/80 bg-muted/35 px-3 py-2 text-xs transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
          <span className="truncate">{delegation.fromAssistantSnapshot.displayName}</span>
          <ArrowRight className="size-3 shrink-0 text-muted-foreground" />
          <span className="truncate">{delegation.toAssistantSnapshot.displayName}</span>
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.25 text-[10px] font-normal text-muted-foreground">
            {delegation.mode === 'consult'
              ? t('imShell.social.delegationModeConsult', 'Consult')
              : t('imShell.social.delegationModeHandoff', 'Handoff')}
          </span>
          <span className="shrink-0 text-[10px] font-normal text-muted-foreground">
            #{delegation.hop}
          </span>
        </div>
        <StatusBadge status={delegation.status} />
      </div>

      <p className="mt-1 line-clamp-2 text-2xs text-muted-foreground">{delegation.taskMd}</p>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground">
        <span className="min-w-0 truncate">
          {delegation.statusDetail ||
            t('imShell.social.delegationOriginLabel', 'Origin: {{user}}', {
              user: delegation.originUserName
            })}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {jumpTargetId ? (
            <Button
              type="button"
              size="xs-compact"
              variant="ghost-muted"
              onClick={() => onJumpToMessage(jumpTargetId)}
            >
              {t('imShell.social.jumpToReply', 'View reply')}
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              type="button"
              size="xs-compact"
              variant="destructive-chip"
              disabled={cancelling}
              onClick={() => {
                setCancelling(true)
                void onCancelDelegation(delegation.conversationId, delegation.id)
                  .then(() =>
                    toast.success(t('imShell.social.delegationCancelledToast', 'Chain cancelled'))
                  )
                  .catch((err: unknown) =>
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : t('imShell.social.cancelDelegationFailed', 'Cancel failed')
                    )
                  )
                  .finally(() => setCancelling(false))
              }}
            >
              <Ban className="size-2.5" />
              {t('imShell.social.cancelDelegation', 'Cancel chain')}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function CloudDelegationAttributionBadge({
  delegation,
  role,
  onJumpToMessage
}: {
  delegation: CoseatSocialDelegation
  role: CoseatSocialMessageDelegationRole | null | undefined
  onJumpToMessage: (messageId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const label =
    role === 'consult_return'
      ? t('imShell.social.delegationReturnBadge', 'Consult summary · from {{assistant}}', {
          assistant: delegation.toAssistantSnapshot.displayName
        })
      : t('imShell.social.delegationChildBadge', 'Delegated by {{assistant}} · Origin {{user}}', {
          assistant: delegation.fromAssistantSnapshot.displayName,
          user: delegation.originUserName
        })

  return (
    <button
      type="button"
      onClick={() => onJumpToMessage(delegation.parentMessageId)}
      className="mb-1 inline-flex max-w-full items-center gap-1 rounded-full border border-border/70 bg-muted/45 px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <CornerDownRight className="size-2.5 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  )
}
