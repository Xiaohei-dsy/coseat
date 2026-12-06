import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  REMOTE_WORKSPACE_MAX_FILE_BYTES,
  type RemoteWorkspaceFileDiffRecord,
  type RemoteWorkspaceOperationInput,
  type RemoteWorkspaceScope,
  type RemoteWorkspaceSnapshotEntry
} from '../../shared/external-agents/remote-workspace-types'
import { buildUnifiedDiff } from './remote-workspace-diff'
import { readExistingRegularFile, restoreSnapshotEntry } from './remote-workspace-rollback'
import {
  RemoteWorkspaceError,
  resolveSafeRemotePath,
  sha256Buffer,
  sha256Text
} from './remote-workspace-service'

export { buildUnifiedDiff } from './remote-workspace-diff'
export { revertRemoteWorkspaceSnapshots } from './remote-workspace-rollback'

function applyTextEdits(
  relPosix: string,
  sourceText: string,
  edits: readonly { oldText: string; newText: string }[]
): string {
  let current = sourceText
  for (const edit of edits) {
    const firstIdx = current.indexOf(edit.oldText)
    if (firstIdx === -1) {
      throw new RemoteWorkspaceError(
        409,
        `Edit target text not found in "${relPosix}". Re-read the file and retry.`,
        { conflictPaths: [relPosix] }
      )
    }
    const secondIdx = current.indexOf(edit.oldText, firstIdx + 1)
    if (secondIdx !== -1) {
      throw new RemoteWorkspaceError(
        400,
        `Edit target text matched multiple locations in "${relPosix}". Provide more surrounding context.`
      )
    }
    current = `${current.slice(0, firstIdx)}${edit.newText}${current.slice(firstIdx + edit.oldText.length)}`
  }
  return current
}

export async function prepareRemoteWorkspaceOperations(
  rootDir: string,
  scope: RemoteWorkspaceScope,
  inputs: readonly RemoteWorkspaceOperationInput[]
): Promise<RemoteWorkspaceFileDiffRecord[]> {
  const seenPaths = new Set<string>()
  const prepared: RemoteWorkspaceFileDiffRecord[] = []

  for (const op of inputs) {
    const safe = await resolveSafeRemotePath(rootDir, op.path, {
      allowRoot: false,
      createRoot: scope === 'shared'
    })
    if (seenPaths.has(safe.relativePosix)) {
      throw new RemoteWorkspaceError(400, `Duplicate file path in changeset: ${safe.relativePosix}`)
    }
    seenPaths.add(safe.relativePosix)

    const existingBuf = await readExistingRegularFile(safe.targetPath, safe.relativePosix)

    if (op.kind === 'create') {
      if (existingBuf !== null) {
        throw new RemoteWorkspaceError(409, `File already exists: ${safe.relativePosix}`, {
          conflictPaths: [safe.relativePosix]
        })
      }
      if (typeof op.content !== 'string') {
        throw new RemoteWorkspaceError(
          400,
          `Create operation requires content: ${safe.relativePosix}`
        )
      }
      if (Buffer.byteLength(op.content, 'utf8') > REMOTE_WORKSPACE_MAX_FILE_BYTES) {
        throw new RemoteWorkspaceError(
          413,
          `File "${safe.relativePosix}" exceeds the ${REMOTE_WORKSPACE_MAX_FILE_BYTES} byte write limit.`
        )
      }
      const { diff, addedLines, removedLines } = buildUnifiedDiff(
        safe.relativePosix,
        null,
        op.content
      )
      prepared.push({
        kind: 'create',
        path: safe.relativePosix,
        expectedSha256: null,
        beforeSha256: null,
        afterSha256: sha256Text(op.content),
        addedLines,
        removedLines,
        diff,
        newContent: op.content
      })
      continue
    }

    if (existingBuf === null) {
      throw new RemoteWorkspaceError(404, `File not found: ${safe.relativePosix}`)
    }
    if (existingBuf.byteLength > REMOTE_WORKSPACE_MAX_FILE_BYTES) {
      throw new RemoteWorkspaceError(
        413,
        `File "${safe.relativePosix}" exceeds the ${REMOTE_WORKSPACE_MAX_FILE_BYTES} byte size limit.`
      )
    }
    const currentSha = sha256Buffer(existingBuf)
    if (op.expectedSha256 && op.expectedSha256.toLowerCase() !== currentSha) {
      throw new RemoteWorkspaceError(
        409,
        `File "${safe.relativePosix}" changed on disk since it was read.`,
        { conflictPaths: [safe.relativePosix] }
      )
    }

    if (op.kind === 'delete') {
      const beforeText = existingBuf.includes(0) ? '' : existingBuf.toString('utf8')
      const { diff, addedLines, removedLines } = buildUnifiedDiff(
        safe.relativePosix,
        beforeText,
        null
      )
      prepared.push({
        kind: 'delete',
        path: safe.relativePosix,
        expectedSha256: op.expectedSha256?.toLowerCase() ?? currentSha,
        beforeSha256: currentSha,
        afterSha256: null,
        addedLines,
        removedLines,
        diff
      })
      continue
    }

    if (existingBuf.includes(0)) {
      throw new RemoteWorkspaceError(415, `Binary file cannot be modified: ${safe.relativePosix}`)
    }
    const beforeText = existingBuf.toString('utf8')
    let nextText: string
    if (op.edits && op.edits.length > 0) {
      nextText = applyTextEdits(safe.relativePosix, beforeText, op.edits)
    } else if (typeof op.content === 'string') {
      nextText = op.content
    } else {
      throw new RemoteWorkspaceError(
        400,
        `Modify operation requires edits or content: ${safe.relativePosix}`
      )
    }
    if (Buffer.byteLength(nextText, 'utf8') > REMOTE_WORKSPACE_MAX_FILE_BYTES) {
      throw new RemoteWorkspaceError(
        413,
        `Modified file "${safe.relativePosix}" exceeds the ${REMOTE_WORKSPACE_MAX_FILE_BYTES} byte write limit.`
      )
    }
    const { diff, addedLines, removedLines } = buildUnifiedDiff(
      safe.relativePosix,
      beforeText,
      nextText
    )
    prepared.push({
      kind: 'modify',
      path: safe.relativePosix,
      expectedSha256: op.expectedSha256?.toLowerCase() ?? currentSha,
      beforeSha256: currentSha,
      afterSha256: sha256Text(nextText),
      addedLines,
      removedLines,
      diff,
      newContent: nextText
    })
  }

  return prepared
}

export async function applyRemoteWorkspaceOperations(
  rootDir: string,
  scope: RemoteWorkspaceScope,
  operations: readonly RemoteWorkspaceFileDiffRecord[]
): Promise<RemoteWorkspaceSnapshotEntry[]> {
  const resolvedTargets: {
    op: RemoteWorkspaceFileDiffRecord
    targetPath: string
    snapshot: RemoteWorkspaceSnapshotEntry
  }[] = []
  const conflictPaths: string[] = []

  for (const op of operations) {
    const safe = await resolveSafeRemotePath(rootDir, op.path, {
      allowRoot: false,
      createRoot: scope === 'shared'
    })
    const existingBuf = await readExistingRegularFile(safe.targetPath, safe.relativePosix)

    if (op.kind === 'create') {
      if (existingBuf !== null) {
        conflictPaths.push(safe.relativePosix)
        continue
      }
      resolvedTargets.push({
        op,
        targetPath: safe.targetPath,
        snapshot: {
          path: safe.relativePosix,
          existed: false,
          beforeSha256: null,
          afterSha256: op.afterSha256
        }
      })
      continue
    }

    if (existingBuf === null) {
      conflictPaths.push(safe.relativePosix)
      continue
    }
    const currentSha = sha256Buffer(existingBuf)
    const expected = op.expectedSha256?.toLowerCase() ?? op.beforeSha256?.toLowerCase() ?? null
    if (expected && currentSha !== expected) {
      conflictPaths.push(safe.relativePosix)
      continue
    }
    resolvedTargets.push({
      op,
      targetPath: safe.targetPath,
      snapshot: {
        path: safe.relativePosix,
        existed: true,
        contentBase64: existingBuf.toString('base64'),
        beforeSha256: currentSha,
        afterSha256: op.afterSha256
      }
    })
  }

  if (conflictPaths.length > 0) {
    throw new RemoteWorkspaceError(
      409,
      `Cannot apply changeset because local files changed: ${conflictPaths.join(', ')}`,
      { conflictPaths }
    )
  }

  let appliedCount = 0
  try {
    for (const item of resolvedTargets) {
      if (item.op.kind === 'delete') {
        await unlink(item.targetPath)
      } else {
        await mkdir(path.dirname(item.targetPath), { recursive: true })
        await writeFile(item.targetPath, item.op.newContent ?? '', 'utf8')
      }
      appliedCount += 1
    }
  } catch (error) {
    for (let index = appliedCount - 1; index >= 0; index -= 1) {
      const rollbackItem = resolvedTargets[index]
      await restoreSnapshotEntry(rollbackItem.targetPath, rollbackItem.snapshot).catch(
        () => undefined
      )
    }
    throw error
  }

  return resolvedTargets.map((item) => item.snapshot)
}
