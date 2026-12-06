import * as z from 'zod'

export const REMOTE_WORKSPACE_MAX_FILE_BYTES = 512 * 1024
export const REMOTE_WORKSPACE_MAX_OPERATIONS_PER_CHANGESET = 20
export const REMOTE_WORKSPACE_MAX_SEARCH_RESULTS = 100
export const REMOTE_WORKSPACE_MAX_GIT_OUTPUT_BYTES = 64 * 1024
export const REMOTE_WORKSPACE_MAX_SNAPSHOTS_PER_GROUP = 50

export const RemoteWorkspaceAccessLevelSchema = z.enum(['none', 'readonly', 'propose', 'direct'])
export type RemoteWorkspaceAccessLevel = z.infer<typeof RemoteWorkspaceAccessLevelSchema>

export const RemoteWorkspaceScopeSchema = z.enum(['project', 'shared'])
export type RemoteWorkspaceScope = z.infer<typeof RemoteWorkspaceScopeSchema>

export const RemoteWorkspaceGitActionSchema = z.enum(['status', 'diff', 'log'])
export type RemoteWorkspaceGitAction = z.infer<typeof RemoteWorkspaceGitActionSchema>

export const RemoteWorkspaceChangesetStatusSchema = z.enum([
  'pending',
  'applied',
  'rejected',
  'reverted',
  'failed'
])
export type RemoteWorkspaceChangesetStatus = z.infer<typeof RemoteWorkspaceChangesetStatusSchema>

export const RemoteWorkspaceChangesetModeSchema = z.enum(['propose', 'direct'])
export type RemoteWorkspaceChangesetMode = z.infer<typeof RemoteWorkspaceChangesetModeSchema>

export const RemoteWorkspaceEditChunkSchema = z.object({
  oldText: z.string().min(1),
  newText: z.string()
})
export type RemoteWorkspaceEditChunk = z.infer<typeof RemoteWorkspaceEditChunkSchema>

const Sha256HexSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/i, 'expectedSha256 must be a 64-character hex SHA-256 digest')

export const RemoteWorkspaceOperationInputSchema = z.object({
  kind: z.enum(['create', 'modify', 'delete']),
  path: z.string().min(1).max(1024),
  expectedSha256: Sha256HexSchema.nullable().optional(),
  content: z.string().optional(),
  edits: z.array(RemoteWorkspaceEditChunkSchema).min(1).max(50).optional()
})
export type RemoteWorkspaceOperationInput = z.infer<typeof RemoteWorkspaceOperationInputSchema>

export const RemoteWorkspaceSubmitChangesetBodySchema = z.object({
  requestId: z.string().min(1).max(200),
  scope: RemoteWorkspaceScopeSchema,
  summary: z.string().trim().min(1).max(500),
  operations: z
    .array(RemoteWorkspaceOperationInputSchema)
    .min(1)
    .max(REMOTE_WORKSPACE_MAX_OPERATIONS_PER_CHANGESET)
})
export type RemoteWorkspaceSubmitChangesetBody = z.infer<
  typeof RemoteWorkspaceSubmitChangesetBodySchema
>

export const RemoteWorkspaceSearchBodySchema = z.object({
  scope: RemoteWorkspaceScopeSchema.default('project'),
  query: z.string().trim().min(1).max(200),
  pathPrefix: z.string().max(1024).optional(),
  mode: z.enum(['content', 'filename', 'both']).default('both'),
  maxResults: z.number().int().min(1).max(REMOTE_WORKSPACE_MAX_SEARCH_RESULTS).optional()
})
export type RemoteWorkspaceSearchBody = z.infer<typeof RemoteWorkspaceSearchBodySchema>

export const ExternalWorkspaceGetPermissionsInputSchema = z.object({
  groupId: z.string().min(1)
})

export const ExternalWorkspaceSetPermissionInputSchema = z.object({
  groupId: z.string().min(1),
  externalAgentId: z.string().min(1),
  accessLevel: RemoteWorkspaceAccessLevelSchema
})

export const ExternalWorkspaceListChangesetsInputSchema = z.object({
  groupId: z.string().min(1),
  requestId: z.string().min(1).optional(),
  limit: z.number().int().min(1).max(100).optional()
})

export const ExternalWorkspaceGetChangesetInputSchema = z.object({
  changesetId: z.string().min(1)
})

export const ExternalWorkspaceChangesetActionInputSchema = z.object({
  changesetId: z.string().min(1)
})

export type RemoteWorkspaceCapabilityDescriptor = {
  accessLevel: RemoteWorkspaceAccessLevel
  scopes: {
    shared: boolean
    project: boolean
  }
}

export type RemoteWorkspaceInfoResult = RemoteWorkspaceCapabilityDescriptor & {
  isGitRepo: boolean
}

export type RemoteWorkspaceReadResult = {
  scope: RemoteWorkspaceScope
  path: string
  content: string
  totalLines: number
  startLine: number
  endLine: number
  bytes: number
  sha256: string
}

export type RemoteWorkspaceSearchMatch = {
  path: string
  kind: 'filename' | 'content'
  line?: number
  preview?: string
}

export type RemoteWorkspaceSearchResult = {
  scope: RemoteWorkspaceScope
  query: string
  truncated: boolean
  matches: RemoteWorkspaceSearchMatch[]
}

export type RemoteWorkspaceGitResult = {
  action: RemoteWorkspaceGitAction
  isGitRepo: boolean
  output: string
  truncated: boolean
}

export type RemoteWorkspaceFileDiffRecord = {
  kind: 'create' | 'modify' | 'delete'
  path: string
  expectedSha256: string | null
  beforeSha256: string | null
  afterSha256: string | null
  addedLines: number
  removedLines: number
  diff: string
  newContent?: string
}

export type RemoteWorkspaceSnapshotEntry = {
  path: string
  existed: boolean
  contentBase64?: string
  beforeSha256: string | null
  afterSha256: string | null
}

export type RemoteWorkspaceChangesetSummary = {
  id: string
  groupId: string
  externalAgentId: string
  requestId: string
  scope: RemoteWorkspaceScope
  mode: RemoteWorkspaceChangesetMode
  status: RemoteWorkspaceChangesetStatus
  summary: string
  fileCount: number
  files: {
    kind: 'create' | 'modify' | 'delete'
    path: string
    addedLines: number
    removedLines: number
  }[]
  hasSnapshot: boolean
  errorMessage: string | null
  createdAt: number
  appliedAt: number | null
  revertedAt: number | null
}

export type RemoteWorkspaceChangesetDetail = RemoteWorkspaceChangesetSummary & {
  operations: RemoteWorkspaceFileDiffRecord[]
}
