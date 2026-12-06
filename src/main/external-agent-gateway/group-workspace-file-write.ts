import { stat, writeFile } from 'node:fs/promises'
import {
  GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES,
  type GroupWorkspaceFilePreview
} from '../../shared/external-agents/group-workspace-types'
import { readGroupSharedFilePreview, resolveContainedPath } from './group-workspace-files'

function errnoCodeOrUnknown(error: unknown): string {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : ''
}

export async function writeGroupWorkspaceTextFile(
  rootDir: string,
  relativePath: string,
  content: string,
  options: { createRoot?: boolean } = {}
): Promise<GroupWorkspaceFilePreview> {
  if (Buffer.byteLength(content, 'utf8') > GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES) {
    throw new Error('File content exceeds the 1 MB edit limit.')
  }
  const { targetPath } = await resolveContainedPath(rootDir, relativePath, {
    allowRoot: false,
    followTargetSymlink: true,
    createRoot: options.createRoot
  })
  try {
    const info = await stat(targetPath)
    if (!info.isFile()) {
      throw new Error('Only files can be edited.')
    }
  } catch (error) {
    if (errnoCodeOrUnknown(error) !== 'ENOENT') {
      throw error
    }
  }
  await writeFile(targetPath, content, 'utf8')
  return readGroupSharedFilePreview(rootDir, relativePath, options)
}
