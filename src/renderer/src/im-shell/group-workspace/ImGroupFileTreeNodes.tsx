import React from 'react'
import {
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  File as FileIcon,
  FileCode,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Trash2
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { GroupWorkspaceFileEntry } from '../../../../shared/external-agents/group-workspace-types'

function fileIconFor(entry: GroupWorkspaceFileEntry, expanded: boolean): React.JSX.Element {
  if (entry.isDirectory) {
    return expanded ? (
      <FolderOpen className="size-3.5 shrink-0 text-muted-foreground" />
    ) : (
      <Folder className="size-3.5 shrink-0 text-muted-foreground" />
    )
  }
  const lower = entry.name.toLowerCase()
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) {
    return <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" />
  }
  if (/\.(md|mdx|txt|log)$/.test(lower)) {
    return <FileText className="size-3.5 shrink-0 text-muted-foreground" />
  }
  if (/\.(ts|tsx|js|jsx|py|go|rs|json|ya?ml|toml|sql|sh|css|html)$/.test(lower)) {
    return <FileCode className="size-3.5 shrink-0 text-muted-foreground" />
  }
  return <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
}

export function ImGroupFileTreeNodes({
  entries,
  depth,
  isProjectScope,
  childrenByDir,
  expandedDirs,
  loadingDirs,
  busy,
  confirmDeletePath,
  onOpenEntry,
  onCopyPath,
  onDeleteEntry
}: {
  entries: readonly GroupWorkspaceFileEntry[]
  depth: number
  isProjectScope: boolean
  childrenByDir: Readonly<Record<string, GroupWorkspaceFileEntry[]>>
  expandedDirs: ReadonlySet<string>
  loadingDirs: ReadonlySet<string>
  busy: boolean
  confirmDeletePath: string | null
  onOpenEntry: (entry: GroupWorkspaceFileEntry) => void
  onCopyPath: (fullPath: string) => void
  onDeleteEntry: (entry: GroupWorkspaceFileEntry) => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <ul className="flex flex-col">
      {entries.map((entry) => {
        const expanded = entry.isDirectory && expandedDirs.has(entry.relativePath)
        const dirLoading = entry.isDirectory && loadingDirs.has(entry.relativePath)
        const children = expanded ? childrenByDir[entry.relativePath] : undefined
        const confirming = confirmDeletePath === entry.relativePath
        return (
          <li key={entry.relativePath}>
            <div
              style={{ paddingLeft: 6 + depth * 14 }}
              className="group flex h-7 items-center gap-1 rounded-md pr-1.5 text-xs transition-colors hover:bg-accent/55"
            >
              <button
                type="button"
                onClick={() => onOpenEntry(entry)}
                title={entry.fullPath}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left active:scale-[0.99] motion-reduce:transform-none"
              >
                {entry.isDirectory ? (
                  dirLoading ? (
                    <Loader2 className="size-3 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
                  ) : expanded ? (
                    <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                  )
                ) : (
                  <span className="size-3 shrink-0" aria-hidden="true" />
                )}
                {fileIconFor(entry, expanded)}
                <span className="truncate font-normal text-foreground">{entry.name}</span>
              </button>

              <div
                className={cn(
                  'flex shrink-0 items-center gap-0.5',
                  confirming ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                )}
              >
                {confirming ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs-compact"
                    disabled={busy}
                    onClick={() => onDeleteEntry(entry)}
                  >
                    {t('imShell.groupWorkspace.confirmDelete', 'Delete')}
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="icon-xs"
                      aria-label={t('imShell.groupWorkspace.copyPath', 'Copy path')}
                      onClick={() => onCopyPath(entry.fullPath)}
                    >
                      <Copy className="size-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="icon-xs"
                      aria-label={t('imShell.groupWorkspace.openInSystem', 'Open in system app')}
                      onClick={() =>
                        void window.api.shell.openPath(entry.fullPath, LOCAL_EXECUTION_HOST_ID)
                      }
                    >
                      <ExternalLink className="size-3" />
                    </Button>
                    {!isProjectScope ? (
                      <Button
                        type="button"
                        variant="ghost-muted"
                        size="icon-xs"
                        aria-label={t('imShell.groupWorkspace.deleteFile', 'Delete file')}
                        onClick={() => onDeleteEntry(entry)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            {expanded && children && children.length > 0 ? (
              <ImGroupFileTreeNodes
                entries={children}
                depth={depth + 1}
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
          </li>
        )
      })}
    </ul>
  )
}
