import { createHash } from 'node:crypto'
import type { BotGroup } from '../../shared/bots/bot-group'
import type Database from '../sqlite/sync-database'
import {
  checkDirectoryExists,
  ensureGroupSharedDir,
  resolveGroupSharedDir
} from './group-workspace-paths'
import { getGroupLinkedProjectPath, getGroupWorkspaceDigest } from './group-workspace-store'

export function formatGroupWorkspaceBlock(input: {
  sharedDir: string
  linkedProjectPath: string | null
  linkedProjectExists: boolean
}): { text: string; digest: string } {
  const canonical = {
    sharedDir: input.sharedDir,
    linkedProjectPath: input.linkedProjectPath,
    linkedProjectExists: input.linkedProjectExists
  }
  const digest = createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16)
  const lines: string[] = []
  if (input.linkedProjectPath && input.linkedProjectExists) {
    lines.push(
      `Primary working directory (linked project — make code changes, project docs, and deliverables here): ${input.linkedProjectPath}`
    )
    lines.push(
      `Group shared folder (optional scratchpad for temporary drafts and uploaded group reference files): ${input.sharedDir}`
    )
  } else {
    lines.push(
      `Primary working directory (group shared folder — store docs, reports, drafts, and deliverables here): ${input.sharedDir}`
    )
    if (input.linkedProjectPath && !input.linkedProjectExists) {
      lines.push(
        `Linked local project directory (currently missing on disk): ${input.linkedProjectPath}`
      )
    } else {
      lines.push('Linked local project directory: (none)')
    }
  }
  return { text: lines.join('\n'), digest }
}

export async function resolveTurnWorkspaceInjection(
  db: Database,
  group: Pick<BotGroup, 'id' | 'folder'>,
  sessionId: string,
  botsRoot?: string
): Promise<{ text: string; digest: string } | null> {
  if (!group.folder) {
    return null
  }
  const sharedDir = await ensureGroupSharedDir(resolveGroupSharedDir(group, botsRoot))
  const linkedProjectPath = getGroupLinkedProjectPath(db, group.id)
  const linkedProjectExists = linkedProjectPath
    ? await checkDirectoryExists(linkedProjectPath)
    : false
  const workspace = formatGroupWorkspaceBlock({
    sharedDir,
    linkedProjectPath,
    linkedProjectExists
  })
  if (getGroupWorkspaceDigest(db, sessionId) === workspace.digest) {
    return null
  }
  return workspace
}

export function encodeDeliveryDigests(
  rosterDigest?: string,
  workspaceDigest?: string
): string | undefined {
  if (!rosterDigest && !workspaceDigest) {
    return undefined
  }
  if (rosterDigest && !workspaceDigest) {
    return rosterDigest
  }
  return JSON.stringify({ r: rosterDigest ?? null, w: workspaceDigest ?? null })
}

export function decodeDeliveryDigests(token?: string): {
  rosterDigest?: string
  workspaceDigest?: string
} {
  if (!token) {
    return {}
  }
  if (token.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(token)
      if (typeof parsed === 'object' && parsed !== null) {
        const r = 'r' in parsed ? parsed.r : undefined
        const w = 'w' in parsed ? parsed.w : undefined
        return {
          rosterDigest: typeof r === 'string' && r.length > 0 ? r : undefined,
          workspaceDigest: typeof w === 'string' && w.length > 0 ? w : undefined
        }
      }
    } catch {
      return { rosterDigest: token }
    }
  }
  return { rosterDigest: token }
}
