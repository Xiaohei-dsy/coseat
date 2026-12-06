import { randomUUID } from 'node:crypto'
import * as z from 'zod'
import {
  REMOTE_WORKSPACE_MAX_SNAPSHOTS_PER_GROUP,
  RemoteWorkspaceAccessLevelSchema,
  RemoteWorkspaceChangesetModeSchema,
  RemoteWorkspaceChangesetStatusSchema,
  RemoteWorkspaceScopeSchema,
  type RemoteWorkspaceAccessLevel,
  type RemoteWorkspaceChangesetDetail,
  type RemoteWorkspaceChangesetMode,
  type RemoteWorkspaceChangesetStatus,
  type RemoteWorkspaceChangesetSummary,
  type RemoteWorkspaceFileDiffRecord,
  type RemoteWorkspaceScope,
  type RemoteWorkspaceSnapshotEntry
} from '../../shared/external-agents/remote-workspace-types'
import type SyncDatabase from '../sqlite/sync-database'
import { nullableInt, nullableString } from './gateway-store-schema'

export type StoredRemoteWorkspaceChangeset = {
  detail: RemoteWorkspaceChangesetDetail
  snapshots: RemoteWorkspaceSnapshotEntry[] | null
}

const StoredFileDiffRecordSchema = z.object({
  kind: z.enum(['create', 'modify', 'delete']),
  path: z.string(),
  expectedSha256: z.string().nullable(),
  beforeSha256: z.string().nullable(),
  afterSha256: z.string().nullable(),
  addedLines: z.number(),
  removedLines: z.number(),
  diff: z.string(),
  newContent: z.string().optional()
})

const StoredSnapshotEntrySchema = z.object({
  path: z.string(),
  existed: z.boolean(),
  contentBase64: z.string().optional(),
  beforeSha256: z.string().nullable(),
  afterSha256: z.string().nullable()
})

function parseAccessLevel(value: unknown): RemoteWorkspaceAccessLevel {
  const parsed = RemoteWorkspaceAccessLevelSchema.safeParse(value)
  return parsed.success ? parsed.data : 'none'
}

function parseJsonArray<T>(raw: unknown, schema: z.ZodType<T>): T[] {
  if (typeof raw !== 'string' || raw.length === 0) {
    return []
  }
  try {
    const parsed = z.array(schema).safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : []
  } catch {
    return []
  }
}

function mapChangesetRow(row: Record<string, unknown>): StoredRemoteWorkspaceChangeset {
  const operations: RemoteWorkspaceFileDiffRecord[] = parseJsonArray(
    row.operations_json,
    StoredFileDiffRecordSchema
  )
  const snapshotRaw = nullableString(row.snapshot_json)
  const snapshots: RemoteWorkspaceSnapshotEntry[] | null = snapshotRaw
    ? parseJsonArray(snapshotRaw, StoredSnapshotEntrySchema)
    : null
  const scopeParsed = RemoteWorkspaceScopeSchema.safeParse(row.scope)
  const modeParsed = RemoteWorkspaceChangesetModeSchema.safeParse(row.mode)
  const statusParsed = RemoteWorkspaceChangesetStatusSchema.safeParse(row.status)
  const detail: RemoteWorkspaceChangesetDetail = {
    id: String(row.id),
    groupId: String(row.group_id),
    externalAgentId: String(row.external_agent_id),
    requestId: String(row.request_id),
    scope: scopeParsed.success ? scopeParsed.data : 'project',
    mode: modeParsed.success ? modeParsed.data : 'propose',
    status: statusParsed.success ? statusParsed.data : 'failed',
    summary: String(row.summary),
    fileCount: operations.length,
    files: operations.map((op) => ({
      kind: op.kind,
      path: op.path,
      addedLines: op.addedLines,
      removedLines: op.removedLines
    })),
    hasSnapshot: snapshots !== null && snapshots.length > 0,
    errorMessage: nullableString(row.error_message),
    createdAt: Number(row.created_at),
    appliedAt: nullableInt(row.applied_at),
    revertedAt: nullableInt(row.reverted_at),
    operations
  }
  return { detail, snapshots }
}

function toSummary(detail: RemoteWorkspaceChangesetDetail): RemoteWorkspaceChangesetSummary {
  const { operations: _operations, ...summary } = detail
  return summary
}

export class RemoteWorkspaceStore {
  constructor(private readonly db: SyncDatabase) {}

  getPermission(groupId: string, externalAgentId: string): RemoteWorkspaceAccessLevel {
    const row = this.db
      .prepare(
        `SELECT access_level FROM external_group_workspace_permissions
         WHERE group_id = ? AND external_agent_id = ?`
      )
      .get(groupId, externalAgentId)
    return row ? parseAccessLevel(row.access_level) : 'none'
  }

  listGroupPermissions(groupId: string): Record<string, RemoteWorkspaceAccessLevel> {
    const rows = this.db
      .prepare(
        `SELECT external_agent_id, access_level FROM external_group_workspace_permissions
         WHERE group_id = ?`
      )
      .all(groupId)
    const out: Record<string, RemoteWorkspaceAccessLevel> = {}
    for (const row of rows) {
      const level = parseAccessLevel(row.access_level)
      if (level !== 'none') {
        out[String(row.external_agent_id)] = level
      }
    }
    return out
  }

  setPermission(
    groupId: string,
    externalAgentId: string,
    accessLevel: RemoteWorkspaceAccessLevel,
    now = Date.now()
  ): void {
    if (accessLevel === 'none') {
      this.db
        .prepare(
          `DELETE FROM external_group_workspace_permissions
           WHERE group_id = ? AND external_agent_id = ?`
        )
        .run(groupId, externalAgentId)
      return
    }
    this.db
      .prepare(
        `INSERT INTO external_group_workspace_permissions(group_id, external_agent_id, access_level, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(group_id, external_agent_id) DO UPDATE SET
           access_level = excluded.access_level,
           updated_at = excluded.updated_at`
      )
      .run(groupId, externalAgentId, accessLevel, now)
  }

  clearPermissionsForAgent(externalAgentId: string): void {
    this.db
      .prepare('DELETE FROM external_group_workspace_permissions WHERE external_agent_id = ?')
      .run(externalAgentId)
  }

  createChangeset(input: {
    groupId: string
    externalAgentId: string
    requestId: string
    scope: RemoteWorkspaceScope
    mode: RemoteWorkspaceChangesetMode
    status: RemoteWorkspaceChangesetStatus
    summary: string
    operations: readonly RemoteWorkspaceFileDiffRecord[]
    snapshots?: readonly RemoteWorkspaceSnapshotEntry[] | null
    errorMessage?: string | null
    now?: number
  }): RemoteWorkspaceChangesetDetail {
    const id = `rwcs_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const now = input.now ?? Date.now()
    const appliedAt = input.status === 'applied' ? now : null
    const snapshotJson =
      input.snapshots && input.snapshots.length > 0 ? JSON.stringify(input.snapshots) : null
    this.db
      .prepare(
        `INSERT INTO external_workspace_changesets(
           id, group_id, external_agent_id, request_id, scope, mode, status, summary,
           operations_json, snapshot_json, error_message, created_at, applied_at, reverted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      )
      .run(
        id,
        input.groupId,
        input.externalAgentId,
        input.requestId,
        input.scope,
        input.mode,
        input.status,
        input.summary,
        JSON.stringify(input.operations),
        snapshotJson,
        input.errorMessage ?? null,
        now,
        appliedAt
      )
    if (snapshotJson) {
      this.pruneOldSnapshots(input.groupId)
    }
    return this.getChangeset(id)!.detail
  }

  getChangeset(changesetId: string): StoredRemoteWorkspaceChangeset | null {
    const row = this.db
      .prepare('SELECT * FROM external_workspace_changesets WHERE id = ?')
      .get(changesetId)
    return row ? mapChangesetRow(row) : null
  }

  listChangesets(
    groupId: string,
    options?: { requestId?: string; limit?: number }
  ): RemoteWorkspaceChangesetSummary[] {
    const limit = Math.min(100, Math.max(1, options?.limit ?? 40))
    const rows = options?.requestId
      ? this.db
          .prepare(
            `SELECT * FROM external_workspace_changesets
             WHERE group_id = ? AND request_id = ?
             ORDER BY created_at DESC LIMIT ?`
          )
          .all(groupId, options.requestId, limit)
      : this.db
          .prepare(
            `SELECT * FROM external_workspace_changesets
             WHERE group_id = ?
             ORDER BY created_at DESC LIMIT ?`
          )
          .all(groupId, limit)
    return rows.map((row) => toSummary(mapChangesetRow(row).detail))
  }

  markChangesetApplied(
    changesetId: string,
    snapshots: readonly RemoteWorkspaceSnapshotEntry[],
    appliedAt = Date.now()
  ): RemoteWorkspaceChangesetDetail | null {
    const existing = this.getChangeset(changesetId)
    if (!existing) {
      return null
    }
    this.db
      .prepare(
        `UPDATE external_workspace_changesets
         SET status = 'applied', snapshot_json = ?, error_message = NULL, applied_at = ?
         WHERE id = ?`
      )
      .run(JSON.stringify(snapshots), appliedAt, changesetId)
    this.pruneOldSnapshots(existing.detail.groupId)
    return this.getChangeset(changesetId)?.detail ?? null
  }

  markChangesetRejected(changesetId: string): RemoteWorkspaceChangesetDetail | null {
    this.db
      .prepare(
        `UPDATE external_workspace_changesets
         SET status = 'rejected', error_message = NULL
         WHERE id = ? AND status = 'pending'`
      )
      .run(changesetId)
    return this.getChangeset(changesetId)?.detail ?? null
  }

  markChangesetReverted(
    changesetId: string,
    revertedAt = Date.now()
  ): RemoteWorkspaceChangesetDetail | null {
    this.db
      .prepare(
        `UPDATE external_workspace_changesets
         SET status = 'reverted', snapshot_json = NULL, error_message = NULL, reverted_at = ?
         WHERE id = ? AND status = 'applied'`
      )
      .run(revertedAt, changesetId)
    return this.getChangeset(changesetId)?.detail ?? null
  }

  markChangesetFailed(
    changesetId: string,
    errorMessage: string
  ): RemoteWorkspaceChangesetDetail | null {
    this.db
      .prepare(
        `UPDATE external_workspace_changesets
         SET status = 'failed', error_message = ?
         WHERE id = ?`
      )
      .run(errorMessage, changesetId)
    return this.getChangeset(changesetId)?.detail ?? null
  }

  pruneOldSnapshots(groupId: string, keepCount = REMOTE_WORKSPACE_MAX_SNAPSHOTS_PER_GROUP): void {
    const rows = this.db
      .prepare(
        `SELECT id FROM external_workspace_changesets
         WHERE group_id = ? AND snapshot_json IS NOT NULL
         ORDER BY created_at DESC LIMIT -1 OFFSET ?`
      )
      .all(groupId, Math.max(0, keepCount))
    for (const row of rows) {
      this.db
        .prepare('UPDATE external_workspace_changesets SET snapshot_json = NULL WHERE id = ?')
        .run(String(row.id))
    }
  }
}
