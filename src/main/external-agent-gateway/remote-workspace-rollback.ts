import { lstat, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { errnoCodeOrUnknown } from '../../shared/errors/errno-code'
import type {
  RemoteWorkspaceScope,
  RemoteWorkspaceSnapshotEntry
} from '../../shared/external-agents/remote-workspace-types'
import {
  RemoteWorkspaceError,
  resolveSafeRemotePath,
  sha256Buffer
} from './remote-workspace-service'

export async function readExistingRegularFile(
  targetPath: string,
  relPosix: string
): Promise<Buffer | null> {
  try {
    const info = await lstat(targetPath)
    if (info.isDirectory()) {
      throw new RemoteWorkspaceError(400, `Target path is a directory: ${relPosix}`)
    }
    if (info.isSymbolicLink()) {
      throw new RemoteWorkspaceError(403, `Modifying symlinks is not allowed: ${relPosix}`)
    }
    if (!info.isFile()) {
      throw new RemoteWorkspaceError(400, `Target path is not a regular file: ${relPosix}`)
    }
    return await readFile(targetPath)
  } catch (error) {
    if (error instanceof RemoteWorkspaceError) {
      throw error
    }
    if (errnoCodeOrUnknown(error) === 'ENOENT') {
      return null
    }
    throw error
  }
}

export async function restoreSnapshotEntry(
  targetPath: string,
  entry: RemoteWorkspaceSnapshotEntry
): Promise<void> {
  if (entry.existed) {
    await mkdir(path.dirname(targetPath), { recursive: true })
    await writeFile(targetPath, Buffer.from(entry.contentBase64 ?? '', 'base64'))
    return
  }
  try {
    await unlink(targetPath)
  } catch (error) {
    if (errnoCodeOrUnknown(error) !== 'ENOENT') {
      throw error
    }
  }
}

export async function revertRemoteWorkspaceSnapshots(
  rootDir: string,
  scope: RemoteWorkspaceScope,
  snapshots: readonly RemoteWorkspaceSnapshotEntry[]
): Promise<void> {
  const targets: { targetPath: string; entry: RemoteWorkspaceSnapshotEntry }[] = []
  const conflictPaths: string[] = []

  for (const entry of snapshots) {
    const safe = await resolveSafeRemotePath(rootDir, entry.path, {
      allowRoot: false,
      createRoot: scope === 'shared'
    })
    const existingBuf = await readExistingRegularFile(safe.targetPath, safe.relativePosix)
    if (entry.afterSha256 === null) {
      if (existingBuf !== null) {
        conflictPaths.push(safe.relativePosix)
        continue
      }
    } else if (
      existingBuf === null ||
      sha256Buffer(existingBuf) !== entry.afterSha256.toLowerCase()
    ) {
      conflictPaths.push(safe.relativePosix)
      continue
    }
    targets.push({ targetPath: safe.targetPath, entry })
  }

  if (conflictPaths.length > 0) {
    throw new RemoteWorkspaceError(
      409,
      `Cannot undo changeset because files were modified after apply: ${conflictPaths.join(', ')}`,
      { conflictPaths }
    )
  }

  for (const item of targets) {
    await restoreSnapshotEntry(item.targetPath, item.entry)
  }
}
