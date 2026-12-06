import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { botErrorText } from '@/components/bots/bot-presentation'
import { useTranslate } from '@/i18n/use-translate'
import { ownBotHost } from '@/lib/bot-hosts'
import { activateAndRevealFolderWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useAppStore } from '@/store'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import {
  GROUP_WORKSPACE_UPLOAD_MAX_BYTES,
  type GroupWorkspaceFileEntry,
  type GroupWorkspaceState
} from '../../../../shared/external-agents/group-workspace-types'
import { useImShellStore } from '../store/use-im-shell-store'
import { ImFileViewerEditorDialog } from '../ImFileViewerEditorDialog'
import { ImGroupLinkedProjectCard } from './ImGroupLinkedProjectCard'
import { ImGroupSharedFilesSection } from './ImGroupSharedFilesSection'
import { useGroupWorkspaceFileDialog } from './use-group-workspace-file-dialog'

function normalizeForMatch(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

function readElectronFilePath(file: File): string | null {
  if ('path' in file && typeof file.path === 'string' && file.path.length > 0) {
    return file.path
  }
  return null
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export function ImGroupWorkspacePanel({ group }: { group: BotGroup }): React.JSX.Element {
  const t = useTranslate()
  const setMode = useImShellStore((state) => state.setMode)
  const requestedScope = useImShellStore((state) => state.inspectorFileScope)
  const setRequestedScope = useImShellStore((state) => state.setInspectorFileScope)
  const setGroupWorkspaceState = useImShellStore((state) => state.setGroupWorkspaceState)
  const workspaceRefreshSeq = useImShellStore((state) => state.groupWorkspaceRefreshSeq)

  const [workspace, setWorkspace] = useState<GroupWorkspaceState | null>(null)
  const [childrenByDir, setChildrenByDir] = useState<Record<string, GroupWorkspaceFileEntry[]>>({})
  const [expandedDirs, setExpandedDirs] = useState<ReadonlySet<string>>(() => new Set())
  const [loadingDirs, setLoadingDirs] = useState<ReadonlySet<string>>(() => new Set())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null)
  const expandedDirsRef = useRef<ReadonlySet<string>>(new Set())

  const hasLinkedProject = Boolean(workspace?.linkedProjectPath && workspace.linkedProjectExists)
  const activeScope: 'shared' | 'project' =
    requestedScope === 'project' && hasLinkedProject ? 'project' : 'shared'

  const fetchDirEntries = useCallback(
    async (scope: 'shared' | 'project', relativeDir: string) => {
      const result = await callRuntimeRpc<{
        sharedDir: string
        entries: GroupWorkspaceFileEntry[]
      }>(ownBotHost().target, 'bots.groups.workspace.listFiles', {
        groupId: group.id,
        scope,
        ...(relativeDir ? { relativeDir } : {})
      })
      return result.entries
    },
    [group.id]
  )

  const refresh = useCallback(
    async (scope: 'shared' | 'project', silent = false) => {
      if (!silent) {
        setLoading(true)
      }
      try {
        const wsResult = await callRuntimeRpc<{ workspace: GroupWorkspaceState }>(
          ownBotHost().target,
          'bots.groups.workspace.get',
          { groupId: group.id }
        )
        const effectiveScope: 'shared' | 'project' =
          scope === 'project' &&
          wsResult.workspace.linkedProjectPath &&
          wsResult.workspace.linkedProjectExists
            ? 'project'
            : 'shared'
        const dirsToLoad = ['', ...expandedDirsRef.current]
        const loaded = await Promise.all(
          dirsToLoad.map(async (dir) => {
            try {
              return [dir, await fetchDirEntries(effectiveScope, dir)] as const
            } catch {
              return [dir, null] as const
            }
          })
        )
        const nextMap: Record<string, GroupWorkspaceFileEntry[]> = {}
        for (const [dir, list] of loaded) {
          if (list !== null) {
            nextMap[dir] = list
          }
        }
        setWorkspace(wsResult.workspace)
        setGroupWorkspaceState(group.id, wsResult.workspace)
        setChildrenByDir(nextMap)
      } catch (error) {
        if (!silent) {
          toast.error(botErrorText(error))
        }
      } finally {
        if (!silent) {
          setLoading(false)
        }
      }
    },
    [fetchDirEntries, group.id, setGroupWorkspaceState]
  )

  useEffect(() => {
    void refresh(activeScope)
  }, [activeScope, refresh])

  useEffect(() => {
    if (workspaceRefreshSeq > 0) {
      void refresh(activeScope, true)
    }
  }, [activeScope, refresh, workspaceRefreshSeq])

  useEffect(() => {
    const onFocus = () => {
      void refresh(activeScope, true)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [activeScope, refresh])

  const resetTree = () => {
    expandedDirsRef.current = new Set()
    setExpandedDirs(new Set())
    setLoadingDirs(new Set())
    setChildrenByDir({})
    setConfirmDeletePath(null)
  }

  const handleToggleDir = async (dirPath: string) => {
    const currentlyExpanded = expandedDirs.has(dirPath)
    const nextExpanded = new Set(expandedDirs)
    if (currentlyExpanded) {
      nextExpanded.delete(dirPath)
      expandedDirsRef.current = nextExpanded
      setExpandedDirs(nextExpanded)
      return
    }
    nextExpanded.add(dirPath)
    expandedDirsRef.current = nextExpanded
    setExpandedDirs(nextExpanded)

    if (childrenByDir[dirPath]) {
      return
    }
    setLoadingDirs((prev) => new Set(prev).add(dirPath))
    try {
      const entries = await fetchDirEntries(activeScope, dirPath)
      setChildrenByDir((prev) => ({ ...prev, [dirPath]: entries }))
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setLoadingDirs((prev) => {
        const next = new Set(prev)
        next.delete(dirPath)
        return next
      })
    }
  }

  const handleLinkProject = async () => {
    const picked = await window.api.shell.pickDirectory({
      defaultPath: workspace?.linkedProjectPath ?? undefined
    })
    if (!picked) {
      return
    }
    setBusy(true)
    try {
      const result = await callRuntimeRpc<{ workspace: GroupWorkspaceState }>(
        ownBotHost().target,
        'bots.groups.workspace.setLinkedProject',
        { groupId: group.id, linkedProjectPath: picked }
      )
      setWorkspace(result.workspace)
      setGroupWorkspaceState(group.id, result.workspace)
      resetTree()
      setRequestedScope('project')
      await refresh('project')
      toast.success(t('imShell.groupWorkspace.projectLinked', 'Project folder linked'))
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setBusy(false)
    }
  }

  const handleUnlinkProject = async () => {
    setBusy(true)
    try {
      const result = await callRuntimeRpc<{ workspace: GroupWorkspaceState }>(
        ownBotHost().target,
        'bots.groups.workspace.setLinkedProject',
        { groupId: group.id, linkedProjectPath: null }
      )
      setWorkspace(result.workspace)
      setGroupWorkspaceState(group.id, result.workspace)
      resetTree()
      setRequestedScope('shared')
      await refresh('shared')
      toast.success(t('imShell.groupWorkspace.projectUnlinked', 'Project folder unlinked'))
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setBusy(false)
    }
  }

  const handleOpenInDev = async () => {
    const projectPath = workspace?.linkedProjectPath
    if (!projectPath || !workspace.linkedProjectExists) {
      return
    }
    const normalized = normalizeForMatch(projectPath)
    const store = useAppStore.getState()
    const existingFolder = store.folderWorkspaces.find(
      (item) => normalizeForMatch(item.folderPath) === normalized
    )
    if (existingFolder) {
      activateAndRevealFolderWorkspace(existingFolder.id, {
        executionHostId: LOCAL_EXECUTION_HOST_ID,
        revealInSidebar: true
      })
      setMode('dev')
      return
    }
    const existingRepo = store.repos.find((repo) => normalizeForMatch(repo.path) === normalized)
    if (existingRepo) {
      const repoWorktrees = store.worktreesByRepo[existingRepo.id] ?? []
      const targetWorktree = repoWorktrees.find((wt) => wt.isMainWorktree) ?? repoWorktrees[0]
      if (targetWorktree) {
        store.setActiveWorktree(targetWorktree.id)
      }
      setMode('dev')
      return
    }
    setMode('dev')
    await store.addRepoPath(projectPath, 'git', { runtimeEnvironmentId: null })
  }

  const importFileList = async (files: FileList | File[]) => {
    const list = Array.from(files)
    if (list.length === 0) {
      return
    }
    setBusy(true)
    try {
      const sourcePaths: string[] = []
      const uploads: { name: string; base64: string }[] = []
      for (const file of list) {
        const electronPath = readElectronFilePath(file)
        if (electronPath) {
          sourcePaths.push(electronPath)
          continue
        }
        if (file.size > GROUP_WORKSPACE_UPLOAD_MAX_BYTES) {
          toast.error(
            t('imShell.groupWorkspace.fileTooLargeToImport', '"{{name}}" exceeds the 20 MB limit', {
              name: file.name
            })
          )
          continue
        }
        uploads.push({ name: file.name, base64: await fileToBase64(file) })
      }
      if (sourcePaths.length === 0 && uploads.length === 0) {
        return
      }
      await callRuntimeRpc(ownBotHost().target, 'bots.groups.workspace.importFiles', {
        groupId: group.id,
        ...(sourcePaths.length > 0 ? { sourcePaths } : {}),
        ...(uploads.length > 0 ? { uploads } : {})
      })
      await refresh(activeScope, true)
      toast.success(
        t('imShell.groupWorkspace.filesImported', 'Added {{count}} file(s) to group folder', {
          count: sourcePaths.length + uploads.length
        })
      )
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setBusy(false)
    }
  }

  const fileDialog = useGroupWorkspaceFileDialog({
    groupId: group.id,
    onRefreshScope: (nextScope) => void refresh(nextScope, true)
  })

  const handleOpenEntry = async (entry: GroupWorkspaceFileEntry) => {
    if (entry.isDirectory) {
      await handleToggleDir(entry.relativePath)
      return
    }
    await fileDialog.openFile(activeScope, entry.relativePath)
  }

  const handleDeleteEntry = async (entry: GroupWorkspaceFileEntry) => {
    if (confirmDeletePath !== entry.relativePath) {
      setConfirmDeletePath(entry.relativePath)
      return
    }
    setConfirmDeletePath(null)
    setBusy(true)
    try {
      await callRuntimeRpc(ownBotHost().target, 'bots.groups.workspace.deleteFile', {
        groupId: group.id,
        relativePath: entry.relativePath
      })
      await refresh(activeScope, true)
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setBusy(false)
    }
  }

  const handleCopyPath = async (fullPath: string) => {
    try {
      await window.api.ui.writeClipboardText(fullPath)
      toast.success(t('imShell.groupWorkspace.pathCopied', 'Path copied'))
    } catch {
      toast.error(t('imShell.groupWorkspace.copyFailed', 'Could not copy path'))
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ImGroupLinkedProjectCard
        workspace={workspace}
        busy={busy}
        onLink={() => void handleLinkProject()}
        onUnlink={() => void handleUnlinkProject()}
        onOpenInDev={() => void handleOpenInDev()}
      />

      <ImGroupSharedFilesSection
        workspace={workspace}
        scope={activeScope}
        hasLinkedProject={hasLinkedProject}
        childrenByDir={childrenByDir}
        expandedDirs={expandedDirs}
        loadingDirs={loadingDirs}
        loading={loading}
        busy={busy}
        confirmDeletePath={confirmDeletePath}
        onSelectScope={(nextScope) => {
          resetTree()
          setRequestedScope(nextScope)
        }}
        onImportFiles={(files) => void importFileList(files)}
        onRefresh={() => void refresh(activeScope)}
        onOpenEntry={(entry) => void handleOpenEntry(entry)}
        onCopyPath={(fullPath) => void handleCopyPath(fullPath)}
        onDeleteEntry={(entry) => void handleDeleteEntry(entry)}
      />

      <ImFileViewerEditorDialog
        open={fileDialog.open}
        loading={fileDialog.loading}
        document={fileDialog.doc}
        error={fileDialog.error}
        onSave={fileDialog.saveFile}
        onOpenChange={fileDialog.setOpen}
      />
    </div>
  )
}
