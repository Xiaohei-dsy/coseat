import type Database from '../sqlite/sync-database'

export type GroupWorkspaceRecord = {
  groupId: string
  linkedProjectPath: string | null
  updatedAt: number
}

export function getGroupLinkedProjectPath(db: Database, groupId: string): string | null {
  const row = db
    .prepare('SELECT linked_project_path FROM bot_group_workspaces WHERE group_id = ?')
    .get(groupId)
  if (!row || row.linked_project_path === null || row.linked_project_path === undefined) {
    return null
  }
  const value = String(row.linked_project_path).trim()
  return value.length > 0 ? value : null
}

export function setGroupLinkedProjectPath(
  db: Database,
  groupId: string,
  linkedProjectPath: string | null
): GroupWorkspaceRecord {
  const updatedAt = Date.now()
  db.prepare(
    `INSERT INTO bot_group_workspaces(group_id, linked_project_path, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(group_id) DO UPDATE SET
       linked_project_path = excluded.linked_project_path,
       updated_at = excluded.updated_at`
  ).run(groupId, linkedProjectPath, updatedAt)
  return { groupId, linkedProjectPath, updatedAt }
}

export function getGroupWorkspaceDigest(db: Database, sessionId: string): string | null {
  const row = db
    .prepare('SELECT digest FROM bot_group_workspace_digests WHERE session_id = ?')
    .get(sessionId)
  return row ? String(row.digest) : null
}

export function setGroupWorkspaceDigest(
  db: Database,
  sessionId: string,
  groupId: string,
  digest: string
): void {
  db.prepare(
    `INSERT INTO bot_group_workspace_digests(session_id, group_id, digest) VALUES (?, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET group_id = excluded.group_id, digest = excluded.digest`
  ).run(sessionId, groupId, digest)
}
