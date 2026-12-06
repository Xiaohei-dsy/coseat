import {
  ExternalWorkspaceChangesetActionInputSchema,
  ExternalWorkspaceGetChangesetInputSchema,
  ExternalWorkspaceGetPermissionsInputSchema,
  ExternalWorkspaceListChangesetsInputSchema,
  ExternalWorkspaceSetPermissionInputSchema,
  type RemoteWorkspaceScope
} from '../../../../shared/external-agents/remote-workspace-types'
import { runtimeExternalAgentGateway } from '../../../external-agent-gateway/external-agent-gateway-service'
import {
  applyRemoteWorkspaceOperations,
  revertRemoteWorkspaceSnapshots
} from '../../../external-agent-gateway/remote-workspace-changesets'
import { RemoteWorkspaceError } from '../../../external-agent-gateway/remote-workspace-service'
import { assertBotGroupOwner } from './bot-groups'
import { defineMethod, type RpcContext, notShared } from '../core'

async function resolveChangesetRoot(
  context: Pick<RpcContext, 'runtime'>,
  groupId: string,
  scope: RemoteWorkspaceScope
): Promise<string> {
  const gateway = runtimeExternalAgentGateway(context.runtime)
  const roots = await gateway.bridge.resolveGroupWorkspaceRoots(groupId)
  if (!roots) {
    throw new RemoteWorkspaceError(404, 'Group workspace is not available.')
  }
  if (scope === 'project') {
    if (!roots.linkedProjectPath || !roots.linkedProjectExists) {
      throw new RemoteWorkspaceError(
        404,
        'Linked local project directory is not available for this group.'
      )
    }
    return roots.linkedProjectPath
  }
  return roots.sharedDir
}

export const EXTERNAL_WORKSPACE_METHODS = [
  defineMethod({
    name: 'bots.external.workspace.getPermissions',
    ...notShared('workspace'),
    params: ExternalWorkspaceGetPermissionsInputSchema,
    handler: async (params, context) => {
      const gateway = runtimeExternalAgentGateway(context.runtime)
      return {
        permissions: gateway.store.remoteWorkspace.listGroupPermissions(params.groupId)
      }
    }
  }),
  defineMethod({
    name: 'bots.external.workspace.setPermission',
    ...notShared('workspace'),
    params: ExternalWorkspaceSetPermissionInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const gateway = runtimeExternalAgentGateway(context.runtime)
      gateway.store.remoteWorkspace.setPermission(
        params.groupId,
        params.externalAgentId,
        params.accessLevel
      )
      gateway.bridge.notifyGroupChanged(params.groupId)
      return { ok: true as const, accessLevel: params.accessLevel }
    }
  }),
  defineMethod({
    name: 'bots.external.workspace.listChangesets',
    ...notShared('workspace'),
    params: ExternalWorkspaceListChangesetsInputSchema,
    handler: async (params, context) => {
      const gateway = runtimeExternalAgentGateway(context.runtime)
      return {
        changesets: gateway.store.remoteWorkspace.listChangesets(params.groupId, {
          requestId: params.requestId,
          limit: params.limit
        })
      }
    }
  }),
  defineMethod({
    name: 'bots.external.workspace.getChangeset',
    ...notShared('workspace'),
    params: ExternalWorkspaceGetChangesetInputSchema,
    handler: async (params, context) => {
      const gateway = runtimeExternalAgentGateway(context.runtime)
      const found = gateway.store.remoteWorkspace.getChangeset(params.changesetId)
      if (!found) {
        throw new Error('Changeset not found.')
      }
      return { changeset: found.detail }
    }
  }),
  defineMethod({
    name: 'bots.external.workspace.applyChangeset',
    ...notShared('workspace'),
    params: ExternalWorkspaceChangesetActionInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const gateway = runtimeExternalAgentGateway(context.runtime)
      const found = gateway.store.remoteWorkspace.getChangeset(params.changesetId)
      if (!found) {
        throw new Error('Changeset not found.')
      }
      if (found.detail.status !== 'pending') {
        throw new Error(`Changeset cannot be applied from status "${found.detail.status}".`)
      }
      const rootDir = await resolveChangesetRoot(context, found.detail.groupId, found.detail.scope)
      const snapshots = await applyRemoteWorkspaceOperations(
        rootDir,
        found.detail.scope,
        found.detail.operations
      )
      const updated = gateway.store.remoteWorkspace.markChangesetApplied(found.detail.id, snapshots)
      gateway.bridge.notifyGroupChanged(found.detail.groupId)
      return { changeset: updated ?? found.detail }
    }
  }),
  defineMethod({
    name: 'bots.external.workspace.rejectChangeset',
    ...notShared('workspace'),
    params: ExternalWorkspaceChangesetActionInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const gateway = runtimeExternalAgentGateway(context.runtime)
      const found = gateway.store.remoteWorkspace.getChangeset(params.changesetId)
      if (!found) {
        throw new Error('Changeset not found.')
      }
      if (found.detail.status !== 'pending') {
        throw new Error(`Changeset cannot be rejected from status "${found.detail.status}".`)
      }
      const updated = gateway.store.remoteWorkspace.markChangesetRejected(found.detail.id)
      gateway.bridge.notifyGroupChanged(found.detail.groupId)
      return { changeset: updated ?? found.detail }
    }
  }),
  defineMethod({
    name: 'bots.external.workspace.revertChangeset',
    ...notShared('workspace'),
    params: ExternalWorkspaceChangesetActionInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const gateway = runtimeExternalAgentGateway(context.runtime)
      const found = gateway.store.remoteWorkspace.getChangeset(params.changesetId)
      if (!found) {
        throw new Error('Changeset not found.')
      }
      if (found.detail.status !== 'applied') {
        throw new Error(`Changeset cannot be reverted from status "${found.detail.status}".`)
      }
      if (!found.snapshots || found.snapshots.length === 0) {
        throw new Error('Rollback snapshot is no longer available for this changeset.')
      }
      const rootDir = await resolveChangesetRoot(context, found.detail.groupId, found.detail.scope)
      await revertRemoteWorkspaceSnapshots(rootDir, found.detail.scope, found.snapshots)
      const updated = gateway.store.remoteWorkspace.markChangesetReverted(found.detail.id)
      gateway.bridge.notifyGroupChanged(found.detail.groupId)
      return { changeset: updated ?? found.detail }
    }
  })
] as const
