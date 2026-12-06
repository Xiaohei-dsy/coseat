import React from 'react'
import {
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  Link2,
  TerminalSquare,
  Unlink
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { GroupWorkspaceState } from '../../../../shared/external-agents/group-workspace-types'

function baseNameOf(rawPath: string): string {
  const parts = rawPath.replace(/\\/g, '/').replace(/\/+$/, '').split('/')
  return parts.at(-1) || rawPath
}

export function ImGroupLinkedProjectCard({
  workspace,
  busy,
  onLink,
  onUnlink,
  onOpenInDev
}: {
  workspace: GroupWorkspaceState | null
  busy: boolean
  onLink: () => void
  onUnlink: () => void
  onOpenInDev: () => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <div className="shrink-0 space-y-2 border-b border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('imShell.groupWorkspace.linkedProjectHeading', 'Linked project')}
        </span>
        {workspace?.linkedProjectPath ? (
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost-muted" size="xs" disabled={busy} onClick={onLink}>
              {t('imShell.groupWorkspace.changeProject', 'Change')}
            </Button>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={busy}
              aria-label={t('imShell.groupWorkspace.unlinkProject', 'Unlink project')}
              onClick={onUnlink}
            >
              <Unlink className="size-3" />
            </Button>
          </div>
        ) : null}
      </div>

      {workspace?.linkedProjectPath ? (
        <div className="space-y-2 rounded-xl border border-border/80 bg-card p-2.5">
          <div className="flex items-start gap-2">
            {workspace.linkedProjectExists ? (
              <FolderOpen className="mt-0.5 size-4 shrink-0 text-foreground" />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-foreground">
                {baseNameOf(workspace.linkedProjectPath)}
              </div>
              <div
                className="truncate font-mono text-2xs text-muted-foreground select-text"
                title={workspace.linkedProjectPath}
              >
                {workspace.linkedProjectPath}
              </div>
              {!workspace.linkedProjectExists ? (
                <div className="mt-1 text-2xs text-destructive">
                  {t(
                    'imShell.groupWorkspace.projectMissing',
                    'Directory not found on disk. Choose a new path or unlink.'
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="flex-1"
              disabled={!workspace.linkedProjectExists}
              onClick={onOpenInDev}
            >
              <TerminalSquare className="size-3" />
              {t('imShell.groupWorkspace.openInDev', 'Open in Dev')}
            </Button>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={!workspace.linkedProjectExists}
              aria-label={t('imShell.groupWorkspace.openInSystem', 'Open in system app')}
              onClick={() =>
                void window.api.shell.openPath(
                  workspace.linkedProjectPath!,
                  LOCAL_EXECUTION_HOST_ID
                )
              }
            >
              <ExternalLink className="size-3" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={onLink}
          className="flex w-full items-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 px-3 py-2.5 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40 active:scale-[0.99] motion-reduce:transform-none"
        >
          <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-foreground">
              {t('imShell.groupWorkspace.linkProjectAction', 'Link a local project folder')}
            </span>
            <span className="block text-2xs text-muted-foreground">
              {t(
                'imShell.groupWorkspace.linkProjectHint',
                'Let local assistants inspect the same codebase'
              )}
            </span>
          </span>
        </button>
      )}
    </div>
  )
}
