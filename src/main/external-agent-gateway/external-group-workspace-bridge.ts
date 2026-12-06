import type { RemoteWorkspaceCapabilityDescriptor } from '../../shared/external-agents/remote-workspace-types'
import type { ExternalGroupRuntimeHandle } from './external-group-reply-commit'
import { findExternalAskMessage } from './external-group-store-queries'
import type { ExternalAgentGatewayStore } from './gateway-store'
import {
  checkDirectoryExists,
  ensureGroupSharedDir,
  resolveGroupSharedDir
} from './group-workspace-paths'
import { getGroupLinkedProjectPath } from './group-workspace-store'

export function hasActiveExternalTurn(
  groups: Pick<ExternalGroupRuntimeHandle, 'store'>,
  agentId: string,
  groupId: string,
  requestId: string
): boolean {
  const msg = findExternalAskMessage(groups.store, requestId)
  if (!msg || msg.groupId !== groupId) {
    return false
  }
  const ask = msg.externalAsks?.find(
    (entry) => entry.requestId === requestId && entry.externalAgentId === agentId
  )
  return Boolean(ask && !ask.reply && !ask.stopped)
}

export function resolveExternalWorkspaceDescriptor(
  store: ExternalAgentGatewayStore,
  groups: Pick<ExternalGroupRuntimeHandle, 'store'>,
  groupId: string,
  externalAgentId: string
): RemoteWorkspaceCapabilityDescriptor | null {
  const accessLevel = store.remoteWorkspace.getPermission(groupId, externalAgentId)
  if (accessLevel === 'none') {
    return null
  }
  const linked = getGroupLinkedProjectPath(groups.store.db, groupId)
  return {
    accessLevel,
    scopes: {
      shared: true,
      project: Boolean(linked)
    }
  }
}

export async function resolveExternalGroupWorkspaceRoots(
  groups: Pick<ExternalGroupRuntimeHandle, 'store'>,
  groupId: string
): Promise<{
  sharedDir: string
  linkedProjectPath: string | null
  linkedProjectExists: boolean
} | null> {
  let group
  try {
    group = groups.store.get(groupId)
  } catch {
    return null
  }
  if (!group.folder) {
    return null
  }
  const sharedDir = await ensureGroupSharedDir(resolveGroupSharedDir(group))
  const linkedProjectPath = getGroupLinkedProjectPath(groups.store.db, groupId)
  const linkedProjectExists = linkedProjectPath
    ? await checkDirectoryExists(linkedProjectPath)
    : false
  return { sharedDir, linkedProjectPath, linkedProjectExists }
}
