import path from 'node:path'
import {
  GroupWorkspaceDeleteFileInputSchema,
  GroupWorkspaceGetInputSchema,
  GroupWorkspaceImportFilesInputSchema,
  GroupWorkspaceListFilesInputSchema,
  GroupWorkspaceReadFileInputSchema,
  GroupWorkspaceSetLinkedProjectInputSchema,
  GroupWorkspaceWriteFileInputSchema,
  type GroupWorkspaceState
} from '../../../../shared/external-agents/group-workspace-types'
import { runtimeBotGroups } from '../../../bots/bot-group-runtime'
import {
  checkDirectoryExists,
  countGroupSharedFiles,
  deleteGroupSharedFile,
  ensureGroupSharedDir,
  importFilesIntoGroupSharedDir,
  listGroupSharedFiles,
  readGroupSharedFilePreview,
  resolveGroupSharedDir
} from '../../../external-agent-gateway/group-workspace-files'
import { writeGroupWorkspaceTextFile } from '../../../external-agent-gateway/group-workspace-file-write'
import {
  getGroupLinkedProjectPath,
  setGroupLinkedProjectPath
} from '../../../external-agent-gateway/group-workspace-store'
import { assertBotGroupOwner } from './bot-groups'
import { defineMethod, type RpcContext, notShared } from '../core'

async function readGroupWorkspaceState(
  context: Pick<RpcContext, 'runtime'>,
  groupId: string
): Promise<GroupWorkspaceState> {
  const groups = runtimeBotGroups(context.runtime)
  const group = groups.store.get(groupId)
  const sharedDir = await ensureGroupSharedDir(resolveGroupSharedDir(group))
  const linkedProjectPath = getGroupLinkedProjectPath(groups.store.db, group.id)
  const [linkedProjectExists, fileCount] = await Promise.all([
    linkedProjectPath ? checkDirectoryExists(linkedProjectPath) : Promise.resolve(false),
    countGroupSharedFiles(sharedDir)
  ])
  return {
    sharedDir,
    linkedProjectPath,
    linkedProjectExists,
    fileCount
  }
}

export const GROUP_WORKSPACE_METHODS = [
  defineMethod({
    name: 'bots.groups.workspace.get',
    ...notShared('workspace'),
    params: GroupWorkspaceGetInputSchema,
    handler: async (params, context) => ({
      workspace: await readGroupWorkspaceState(context, params.groupId)
    })
  }),
  defineMethod({
    name: 'bots.groups.workspace.setLinkedProject',
    ...notShared('workspace'),
    params: GroupWorkspaceSetLinkedProjectInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const groups = runtimeBotGroups(context.runtime)
      const group = groups.store.get(params.groupId)
      const normalized = params.linkedProjectPath ? path.resolve(params.linkedProjectPath) : null
      if (normalized && !(await checkDirectoryExists(normalized))) {
        throw new Error(`Directory does not exist: ${normalized}`)
      }
      setGroupLinkedProjectPath(groups.store.db, group.id, normalized)
      return {
        workspace: await readGroupWorkspaceState(context, group.id)
      }
    }
  }),
  defineMethod({
    name: 'bots.groups.workspace.listFiles',
    ...notShared('workspace'),
    params: GroupWorkspaceListFilesInputSchema,
    handler: async (params, context) => {
      const groups = runtimeBotGroups(context.runtime)
      const group = groups.store.get(params.groupId)
      if (params.scope === 'project') {
        const linked = getGroupLinkedProjectPath(groups.store.db, group.id)
        if (!linked || !(await checkDirectoryExists(linked))) {
          throw new Error('Linked project directory is not available.')
        }
        return listGroupSharedFiles(linked, params.relativeDir, {
          createRoot: false,
          ignoreProjectNoise: true
        })
      }
      const sharedDir = resolveGroupSharedDir(group)
      return listGroupSharedFiles(sharedDir, params.relativeDir)
    }
  }),
  defineMethod({
    name: 'bots.groups.workspace.readFile',
    ...notShared('workspace'),
    params: GroupWorkspaceReadFileInputSchema,
    handler: async (params, context) => {
      const groups = runtimeBotGroups(context.runtime)
      const group = groups.store.get(params.groupId)
      if (params.scope === 'project') {
        const linked = getGroupLinkedProjectPath(groups.store.db, group.id)
        if (!linked || !(await checkDirectoryExists(linked))) {
          throw new Error('Linked project directory is not available.')
        }
        return {
          preview: await readGroupSharedFilePreview(linked, params.relativePath, {
            createRoot: false
          })
        }
      }
      const sharedDir = resolveGroupSharedDir(group)
      return {
        preview: await readGroupSharedFilePreview(sharedDir, params.relativePath)
      }
    }
  }),
  defineMethod({
    name: 'bots.groups.workspace.writeFile',
    ...notShared('workspace'),
    params: GroupWorkspaceWriteFileInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const groups = runtimeBotGroups(context.runtime)
      const group = groups.store.get(params.groupId)
      if (params.scope === 'project') {
        const linked = getGroupLinkedProjectPath(groups.store.db, group.id)
        if (!linked || !(await checkDirectoryExists(linked))) {
          throw new Error('Linked project directory is not available.')
        }
        return {
          preview: await writeGroupWorkspaceTextFile(linked, params.relativePath, params.content, {
            createRoot: false
          })
        }
      }
      const sharedDir = resolveGroupSharedDir(group)
      return {
        preview: await writeGroupWorkspaceTextFile(sharedDir, params.relativePath, params.content)
      }
    }
  }),
  defineMethod({
    name: 'bots.groups.workspace.importFiles',
    ...notShared('workspace'),
    params: GroupWorkspaceImportFilesInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const group = runtimeBotGroups(context.runtime).store.get(params.groupId)
      const sharedDir = resolveGroupSharedDir(group)
      const imported = await importFilesIntoGroupSharedDir(sharedDir, {
        targetDir: params.targetDir,
        sourcePaths: params.sourcePaths,
        uploads: params.uploads
      })
      return { imported }
    }
  }),
  defineMethod({
    name: 'bots.groups.workspace.deleteFile',
    ...notShared('workspace'),
    params: GroupWorkspaceDeleteFileInputSchema,
    handler: async (params, context) => {
      assertBotGroupOwner(context)
      const group = runtimeBotGroups(context.runtime).store.get(params.groupId)
      const sharedDir = resolveGroupSharedDir(group)
      await deleteGroupSharedFile(sharedDir, params.relativePath)
      return { ok: true }
    }
  })
] as const
