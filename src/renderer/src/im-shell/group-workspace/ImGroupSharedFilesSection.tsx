import React, { useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Folder, FolderOpen, RefreshCw, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type {
  GroupWorkspaceFileEntry,
  GroupWorkspaceState
} from '../../../../shared/external-agents/group-workspace-types'
import { ImGroupFileTreeNodes } from './ImGroupFileTreeNodes'

function baseNameOf(rawPath: string): string {
  const parts = rawPath.replace(/\\/g, '/').replace(/\/+$/, '').split('/')
  return parts.at(-1) || rawPath
}

export function ImGroupSharedFilesSection({
  workspace,
  scope,
  hasLinkedProject,
  childrenByDir,
  expandedDirs,
  loadingDirs,
  loading,
  busy,
  confirmDeletePath,
  onSelectScope,
  onImportFiles,
  onRefresh,
  onOpenEntry,
  onCopyPath,
  onDeleteEntry
}: {
  workspace: GroupWorkspaceState | null
  scope: 'shared' | 'project'
  hasLinkedProject: boolean
  childrenByDir: Readonly<Record<string, GroupWorkspaceFileEntry[]>>
  expandedDirs: ReadonlySet<string>
  loadingDirs: ReadonlySet<string>
  loading: boolean
  busy: boolean
  confirmDeletePath: string | null
  onSelectScope: (nextScope: 'shared' | 'project') => void
  onImportFiles: (files: FileList | File[]) => void
  onRefresh: () => void
  onOpenEntry: (entry: GroupWorkspaceFileEntry) => void
  onCopyPath: (fullPath: string) => void
  onDeleteEntry: (entry: GroupWorkspaceFileEntry) => void
}): React.JSX.Element {
  const t = useTranslate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [rootExpanded, setRootExpanded] = useState(true)
  const isProjectScope = scope === 'project'
  const rootPath = isProjectScope ? workspace?.linkedProjectPath : workspace?.sharedDir
  const rootEntries = childrenByDir[''] ?? []

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col transition-colors',
        !isProjectScope && dragging ? 'bg-accent/35' : ''
      )}
      onDragOver={(event) => {
        if (isProjectScope) {
          return
        }
        event.preventDefault()
        if (!dragging) {
          setDragging(true)
        }
      }}
      onDragLeave={(event) => {
        if (isProjectScope) {
          return
        }
        const nextTarget = event.relatedTarget
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setDragging(false)
        }
      }}
      onDrop={(event) => {
        if (isProjectScope) {
          return
        }
        event.preventDefault()
        setDragging(false)
        if (event.dataTransfer.files.length > 0) {
          onImportFiles(event.dataTransfer.files)
        }
      }}
    >
      {hasLinkedProject ? (
        <div
          role="tablist"
          aria-label={t('imShell.groupWorkspace.fileScopeAria', 'Workspace file source')}
          className="grid shrink-0 grid-cols-2 gap-1 border-b border-border/60 bg-muted/20 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isProjectScope}
            onClick={() => onSelectScope('shared')}
            className={cn(
              'rounded-md px-2 py-1 text-2xs font-medium transition-colors active:scale-[0.98] motion-reduce:transform-none',
              !isProjectScope
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('imShell.groupWorkspace.scopeShared', 'Shared files')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isProjectScope}
            onClick={() => onSelectScope('project')}
            className={cn(
              'rounded-md px-2 py-1 text-2xs font-medium transition-colors active:scale-[0.98] motion-reduce:transform-none',
              isProjectScope
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('imShell.groupWorkspace.scopeProject', 'Project files')}
          </button>
        </div>
      ) : null}

      <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-border/60 px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {isProjectScope
              ? t('imShell.groupWorkspace.projectFilesHeading', 'Project files')
              : t('imShell.groupWorkspace.sharedFolderHeading', 'Shared files')}
          </span>
          {!isProjectScope && workspace ? (
            <span className="text-2xs text-muted-foreground">({workspace.fileCount})</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {!isProjectScope ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              disabled={busy}
              aria-label={t('imShell.groupWorkspace.addFiles', 'Add files')}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-3" />
            </Button>
          ) : null}
          {rootPath ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('imShell.groupWorkspace.openSharedFolder', 'Open shared folder')}
              onClick={() => void window.api.shell.openPath(rootPath, LOCAL_EXECUTION_HOST_ID)}
            >
              <FolderOpen className="size-3" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            disabled={loading}
            aria-label={t('imShell.groupWorkspace.refreshFiles', 'Refresh files')}
            onClick={onRefresh}
          >
            <RefreshCw
              className={cn('size-3', loading ? 'animate-spin motion-reduce:animate-none' : '')}
            />
          </Button>
        </div>
        {!isProjectScope ? (
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files) {
                onImportFiles(event.target.files)
                event.target.value = ''
              }
            }}
          />
        ) : null}
      </div>

      <div className="scrollbar-sleek overscroll-contain min-h-0 flex-1 overflow-y-auto p-1.5">
        {loading && rootEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            {t('imShell.groupWorkspace.loadingFiles', 'Loading files…')}
          </div>
        ) : rootEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 px-3 py-8 text-center">
            <Folder className="size-5 text-muted-foreground/70" />
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-foreground">
                {isProjectScope
                  ? t('imShell.groupWorkspace.emptyProjectTitle', 'Empty folder')
                  : dragging
                    ? t('imShell.groupWorkspace.dropHere', 'Drop files to add to group')
                    : t('imShell.groupWorkspace.emptyTitle', 'No shared files yet')}
              </p>
              <p className="text-2xs leading-relaxed text-muted-foreground">
                {isProjectScope
                  ? t(
                      'imShell.groupWorkspace.emptyProjectDesc',
                      'No visible files in this directory.'
                    )
                  : t(
                      'imShell.groupWorkspace.emptyDesc',
                      'Drop files here or ask local assistants to save specs, reports, and drafts to this group folder.'
                    )}
              </p>
            </div>
            {!isProjectScope ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-3" />
                {t('imShell.groupWorkspace.addFiles', 'Add files')}
              </Button>
            ) : null}
          </div>
        ) : (
          <div>
            {rootPath ? (
              <button
                type="button"
                onClick={() => setRootExpanded((prev) => !prev)}
                title={rootPath}
                className="flex h-7 w-full items-center gap-1.5 rounded-md px-1.5 text-left text-xs transition-colors hover:bg-accent/55"
              >
                {rootExpanded ? (
                  <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                )}
                {rootExpanded ? (
                  <FolderOpen className="size-3.5 shrink-0 text-foreground" />
                ) : (
                  <Folder className="size-3.5 shrink-0 text-foreground" />
                )}
                <span className="shrink-0 font-semibold text-foreground">
                  {baseNameOf(rootPath)}
                </span>
                <span className="truncate font-mono text-2xs text-muted-foreground select-text">
                  {rootPath}
                </span>
              </button>
            ) : null}

            {rootExpanded ? (
              <ImGroupFileTreeNodes
                entries={rootEntries}
                depth={1}
                isProjectScope={isProjectScope}
                childrenByDir={childrenByDir}
                expandedDirs={expandedDirs}
                loadingDirs={loadingDirs}
                busy={busy}
                confirmDeletePath={confirmDeletePath}
                onOpenEntry={onOpenEntry}
                onCopyPath={onCopyPath}
                onDeleteEntry={onDeleteEntry}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
