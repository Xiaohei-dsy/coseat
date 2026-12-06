import { useCallback, useEffect, useMemo, useRef } from 'react'
import { returnToTerminalView } from '@/components/app-rail/app-rail-navigation'
import { useAppStore } from '@/store'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'

type FolderBackedRecord = {
  folderWorkspaceId?: string | null
}

export function closeNativeOverlayPages(): void {
  // Unwind any chained rail/overlay views (e.g. tasks -> automations) all the way back to terminal.
  returnToTerminalView(useAppStore)
}

export function useAlignAwayFromBotHome(
  bots: readonly FolderBackedRecord[],
  groups: readonly FolderBackedRecord[]
): () => void {
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const lastRealProjectWorktreeIdRef = useRef<string | null>(null)

  const botHomeIds = useMemo(() => {
    const ids = new Set<string>()
    for (const bot of bots) {
      if (bot.folderWorkspaceId) {
        ids.add(bot.folderWorkspaceId)
      }
    }
    for (const group of groups) {
      if (group.folderWorkspaceId) {
        ids.add(group.folderWorkspaceId)
      }
    }
    return ids
  }, [bots, groups])

  useEffect(() => {
    if (activeWorktreeId && !botHomeIds.has(activeWorktreeId)) {
      lastRealProjectWorktreeIdRef.current = activeWorktreeId
    }
  }, [activeWorktreeId, botHomeIds])

  return useCallback(() => {
    const appStore = useAppStore.getState()
    const current = appStore.activeWorktreeId
    if (!current || !botHomeIds.has(current)) {
      return
    }
    const candidate = lastRealProjectWorktreeIdRef.current
    const folderWorkspaces = selectFolderWorkspaces(appStore)
    const worktreesByRepo = selectWorktreesByRepo(appStore)
    const candidateExists =
      candidate !== null &&
      !botHomeIds.has(candidate) &&
      (folderWorkspaces.some((workspace) => workspace.id === candidate) ||
        Object.values(worktreesByRepo).some((list) =>
          list.some((workspace) => workspace.id === candidate)
        ))
    appStore.setActiveWorktree(candidateExists ? candidate : null)
  }, [botHomeIds])
}
