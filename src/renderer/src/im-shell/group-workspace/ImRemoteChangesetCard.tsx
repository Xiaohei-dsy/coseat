import React, { useCallback, useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileDiff,
  LoaderCircle,
  RotateCcw,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { botErrorText } from '@/components/bots/bot-presentation'
import { useTranslate } from '@/i18n/use-translate'
import { ownBotHost } from '@/lib/bot-hosts'
import { cn } from '@/lib/class-names'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  RemoteWorkspaceChangesetDetail,
  RemoteWorkspaceChangesetStatus,
  RemoteWorkspaceChangesetSummary
} from '../../../../shared/external-agents/remote-workspace-types'
import { useImShellStore } from '../store/use-im-shell-store'

function statusBadgeStyle(status: RemoteWorkspaceChangesetStatus): string {
  switch (status) {
    case 'pending':
      return 'bg-chat-warning/15 text-chat-warning'
    case 'applied':
      return 'bg-status-success/15 text-status-success'
    case 'reverted':
      return 'bg-muted text-muted-foreground'
    case 'rejected':
      return 'bg-muted text-muted-foreground'
    case 'failed':
      return 'bg-destructive/15 text-destructive'
  }
}

function statusLabel(
  t: ReturnType<typeof useTranslate>,
  status: RemoteWorkspaceChangesetStatus
): string {
  switch (status) {
    case 'pending':
      return t('imShell.remoteWorkspace.statusPending', 'Pending review')
    case 'applied':
      return t('imShell.remoteWorkspace.statusApplied', 'Applied')
    case 'reverted':
      return t('imShell.remoteWorkspace.statusReverted', 'Reverted')
    case 'rejected':
      return t('imShell.remoteWorkspace.statusRejected', 'Rejected')
    case 'failed':
      return t('imShell.remoteWorkspace.statusFailed', 'Failed')
  }
}

function fileKindLabel(kind: 'create' | 'modify' | 'delete'): string {
  if (kind === 'create') {
    return 'A'
  }
  if (kind === 'delete') {
    return 'D'
  }
  return 'M'
}

function DiffLinesView({ diff }: { diff: string }): React.JSX.Element {
  const lines = diff.split('\n')
  return (
    <pre className="scrollbar-sleek overscroll-contain max-h-56 overflow-auto rounded-md bg-background/75 p-2 font-mono text-2xs leading-relaxed">
      {lines.map((line, index) => {
        const cls =
          line.startsWith('+') && !line.startsWith('+++')
            ? 'text-status-success'
            : line.startsWith('-') && !line.startsWith('---')
              ? 'text-destructive'
              : line.startsWith('@@')
                ? 'text-muted-foreground'
                : 'text-foreground/85'
        return (
          <div key={index} className={cn('whitespace-pre', cls)}>
            {line || ' '}
          </div>
        )
      })}
    </pre>
  )
}

export function ImRemoteChangesetCard({
  changeset,
  onUpdated
}: {
  changeset: RemoteWorkspaceChangesetSummary
  onUpdated?: (updated: RemoteWorkspaceChangesetDetail) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState<RemoteWorkspaceChangesetDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [busyAction, setBusyAction] = useState<'apply' | 'reject' | 'revert' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const totalAdded = changeset.files.reduce((sum, f) => sum + f.addedLines, 0)
  const totalRemoved = changeset.files.reduce((sum, f) => sum + f.removedLines, 0)

  const loadDetail = useCallback(async () => {
    if (detail) {
      return
    }
    setLoadingDetail(true)
    try {
      const res = await callRuntimeRpc<{ changeset: RemoteWorkspaceChangesetDetail }>(
        ownBotHost().target,
        'bots.external.workspace.getChangeset',
        { changesetId: changeset.id }
      )
      setDetail(res.changeset)
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setLoadingDetail(false)
    }
  }, [changeset.id, detail])

  const handleToggleExpand = () => {
    const next = !expanded
    setExpanded(next)
    if (next && !detail) {
      void loadDetail()
    }
  }

  const runAction = async (kind: 'apply' | 'reject' | 'revert') => {
    setBusyAction(kind)
    setActionError(null)
    const method =
      kind === 'apply'
        ? 'bots.external.workspace.applyChangeset'
        : kind === 'reject'
          ? 'bots.external.workspace.rejectChangeset'
          : 'bots.external.workspace.revertChangeset'
    try {
      const res = await callRuntimeRpc<{ changeset: RemoteWorkspaceChangesetDetail }>(
        ownBotHost().target,
        method,
        { changesetId: changeset.id }
      )
      setDetail(res.changeset)
      onUpdated?.(res.changeset)
      if (kind === 'apply' || kind === 'revert') {
        useImShellStore.getState().bumpGroupWorkspaceRefresh()
      }
      toast.success(
        kind === 'apply'
          ? t('imShell.remoteWorkspace.appliedToast', 'Changes applied to workspace')
          : kind === 'reject'
            ? t('imShell.remoteWorkspace.rejectedToast', 'Proposal rejected')
            : t('imShell.remoteWorkspace.revertedToast', 'Changes reverted')
      )
    } catch (error) {
      const msg = botErrorText(error)
      setActionError(msg)
      toast.error(msg)
    } finally {
      setBusyAction(null)
    }
  }

  const current = detail ?? changeset

  return (
    <div data-remote-changeset={current.id} className="rounded-xl bg-muted/40 p-2.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={handleToggleExpand}
          className="flex min-w-0 flex-1 items-start gap-1.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {expanded ? (
            <ChevronDown className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          )}
          <FileDiff className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium text-foreground">{current.summary}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
              <span>
                {t('imShell.remoteWorkspace.fileCount', '{{count}} files', {
                  count: current.fileCount,
                  defaultValue_one: '{{count}} file'
                })}
              </span>
              <span className="font-mono text-status-success">+{totalAdded}</span>
              <span className="font-mono text-destructive">-{totalRemoved}</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-2xs font-medium text-foreground/80">
                {current.scope === 'project'
                  ? t('imShell.remoteWorkspace.targetProject', 'Target: Linked project')
                  : t('imShell.remoteWorkspace.targetShared', 'Target: Shared folder')}
              </span>
            </div>
          </div>
        </button>

        <span
          className={cn(
            'shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium',
            statusBadgeStyle(current.status)
          )}
        >
          {statusLabel(t, current.status)}
        </span>
      </div>

      {actionError ? (
        <p className="mt-2 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-2xs text-destructive">
          {actionError}
        </p>
      ) : null}

      {expanded ? (
        <div className="mt-2 space-y-2 border-t border-border/60 pt-2">
          {loadingDetail ? (
            <div className="flex items-center gap-1.5 py-2 text-2xs text-muted-foreground">
              <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" />
              {t('common.loading', 'Loading…')}
            </div>
          ) : detail ? (
            detail.operations.map((op) => (
              <div key={op.path} className="space-y-1">
                <div className="flex items-center justify-between gap-2 font-mono text-2xs">
                  <span className="flex min-w-0 items-center gap-1.5 truncate text-foreground">
                    <span className="rounded bg-muted px-1 text-2xs font-semibold">
                      {fileKindLabel(op.kind)}
                    </span>
                    <span className="truncate">{op.path}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    +{op.addedLines} / -{op.removedLines}
                  </span>
                </div>
                <DiffLinesView diff={op.diff} />
              </div>
            ))
          ) : null}
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-end gap-1.5">
        {current.status === 'pending' ? (
          <>
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              disabled={busyAction !== null}
              onClick={() => void runAction('reject')}
            >
              <X className="size-3" />
              {t('imShell.remoteWorkspace.reject', 'Reject')}
            </Button>
            <Button
              type="button"
              variant="default"
              size="xs"
              disabled={busyAction !== null}
              onClick={() => void runAction('apply')}
            >
              {busyAction === 'apply' ? (
                <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" />
              ) : (
                <Check className="size-3" />
              )}
              {t('imShell.remoteWorkspace.applyAll', 'Apply all')}
            </Button>
          </>
        ) : current.status === 'applied' && current.hasSnapshot ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={busyAction !== null}
            onClick={() => void runAction('revert')}
          >
            {busyAction === 'revert' ? (
              <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" />
            ) : (
              <RotateCcw className="size-3" />
            )}
            {t('imShell.remoteWorkspace.undo', 'Undo changes')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function ImRemoteChangesetList({
  groupId,
  requestId,
  refreshKey,
  onChangesetMutated
}: {
  groupId: string
  requestId?: string
  refreshKey?: number | string
  onChangesetMutated?: () => void
}): React.JSX.Element | null {
  const [items, setItems] = useState<RemoteWorkspaceChangesetSummary[]>([])

  const load = useCallback(async () => {
    try {
      const res = await callRuntimeRpc<{ changesets: RemoteWorkspaceChangesetSummary[] }>(
        ownBotHost().target,
        'bots.external.workspace.listChangesets',
        { groupId, ...(requestId ? { requestId } : { limit: 10 }) }
      )
      setItems(res.changesets ?? [])
    } catch {
      // Ignore transient RPC errors when workspace panel is idle
    }
  }, [groupId, requestId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  if (items.length === 0) {
    return null
  }

  return (
    <div className="mt-2.5 space-y-2 border-t border-border/55 pt-2.5">
      {items.map((item) => (
        <ImRemoteChangesetCard
          key={item.id}
          changeset={item}
          onUpdated={(updated) => {
            setItems((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)))
            onChangesetMutated?.()
          }}
        />
      ))}
    </div>
  )
}
