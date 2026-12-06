import React, { useState } from 'react'
import { ExternalLink, FolderOpen, Link2, ShieldCheck, TerminalSquare, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { activateAndRevealFolderWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { useAppStore } from '@/store'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { CoseatCollabLocalProjectLink } from '../../../../shared/external-agents/coseat-social-types'
import { useImShellStore } from '../store/use-im-shell-store'

function normalizePathKey(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

function baseNameOf(rawPath: string): string {
  const parts = rawPath.replace(/\\/g, '/').replace(/\/+$/, '').split('/')
  return parts.at(-1) || rawPath
}

export function CloudGroupLocalProjectCard({
  conversationId,
  localProjectLink,
  onSetLocalProject
}: {
  conversationId: string
  localProjectLink: CoseatCollabLocalProjectLink | null
  onSetLocalProject: (input: {
    conversationId: string
    folderPath: string | null
    allowOwnerAssistants?: boolean
  }) => Promise<CoseatCollabLocalProjectLink | null>
}): React.JSX.Element {
  const t = useTranslate()
  const setMode = useImShellStore((state) => state.setMode)
  const [busyProject, setBusyProject] = useState(false)

  const handlePickLocalProject = async () => {
    const picked = await window.api.shell.pickDirectory({
      defaultPath: localProjectLink?.folderPath ?? undefined
    })
    if (!picked) {
      return
    }
    setBusyProject(true)
    try {
      await onSetLocalProject({
        conversationId,
        folderPath: picked,
        allowOwnerAssistants: localProjectLink?.allowOwnerAssistants ?? true
      })
      toast.success(t('imShell.groupWorkspace.projectLinked', 'Project folder linked'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to link project')
    } finally {
      setBusyProject(false)
    }
  }

  const handleOpenInDev = () => {
    const projectPath = localProjectLink?.folderPath
    if (!projectPath) {
      return
    }
    const normalized = normalizePathKey(projectPath)
    const store = useAppStore.getState()
    const existingFolder = store.folderWorkspaces.find(
      (item) => normalizePathKey(item.folderPath) === normalized
    )
    if (existingFolder) {
      activateAndRevealFolderWorkspace(existingFolder.id, {
        executionHostId: LOCAL_EXECUTION_HOST_ID,
        revealInSidebar: true
      })
      setMode('dev')
      return
    }
    const existingRepo = store.repos.find((repo) => normalizePathKey(repo.path) === normalized)
    if (existingRepo) {
      const repoWorktrees = store.worktreesByRepo[existingRepo.id] ?? []
      const targetWorktree = repoWorktrees.find((wt) => wt.isMainWorktree) ?? repoWorktrees[0]
      if (targetWorktree) {
        store.setActiveWorktree(targetWorktree.id)
      }
      setMode('dev')
      return
    }
    void window.api.shell.openPath(projectPath, LOCAL_EXECUTION_HOST_ID)
  }

  return (
    <div className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('imShell.social.localProjectHeading', 'My Local Linked Project (Private)')}
        </span>
        {localProjectLink ? (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              disabled={busyProject}
              onClick={() => void handlePickLocalProject()}
            >
              {t('imShell.groupWorkspace.changeProject', 'Change')}
            </Button>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={busyProject}
              aria-label={t('imShell.groupWorkspace.unlinkProject', 'Unlink project')}
              onClick={() => void onSetLocalProject({ conversationId, folderPath: null })}
            >
              <Unlink className="size-3" />
            </Button>
          </div>
        ) : null}
      </div>

      {localProjectLink ? (
        <div className="space-y-2.5 rounded-xl border border-border bg-card p-2.5">
          <div className="flex items-start gap-2">
            <FolderOpen className="mt-0.5 size-4 shrink-0 text-foreground" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-foreground">
                {baseNameOf(localProjectLink.folderPath)}
              </div>
              <div
                className="truncate font-mono text-2xs text-muted-foreground select-text"
                title={localProjectLink.folderPath}
              >
                {localProjectLink.folderPath}
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-muted/40 px-2 py-1.5 text-2xs text-foreground">
            <input
              type="checkbox"
              checked={localProjectLink.allowOwnerAssistants}
              disabled={busyProject}
              onChange={(e) =>
                void onSetLocalProject({
                  conversationId,
                  folderPath: localProjectLink.folderPath,
                  allowOwnerAssistants: e.target.checked
                })
              }
              className="mt-0.5 size-3.5 rounded border-input accent-primary"
            />
            <span className="leading-relaxed">
              {t(
                'imShell.social.allowOwnerProjectToggle',
                'Allow my local assistants to access this project when I @ them'
              )}
            </span>
          </label>

          <div className="flex items-start gap-1.5 text-2xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {t(
                'imShell.social.localProjectSafetyNote',
                'Stored only on this device. Your @ replies are visible to the group; friend and cross-owner triggers stay strictly sandboxed.'
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="flex-1"
              onClick={handleOpenInDev}
            >
              <TerminalSquare className="size-3" />
              {t('imShell.groupWorkspace.openInDev', 'Open in Dev')}
            </Button>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('imShell.groupWorkspace.openInSystem', 'Open in system app')}
              onClick={() =>
                void window.api.shell.openPath(localProjectLink.folderPath, LOCAL_EXECUTION_HOST_ID)
              }
            >
              <ExternalLink className="size-3" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busyProject}
          onClick={() => void handlePickLocalProject()}
          className="flex w-full items-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 px-3 py-3 text-left text-2xs text-muted-foreground transition-colors hover:border-border hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Link2 className="size-3.5 shrink-0" />
          <span>
            {t(
              'imShell.social.linkLocalProjectCta',
              'Link a local project folder on this device (private to you)'
            )}
          </span>
        </button>
      )}
    </div>
  )
}
