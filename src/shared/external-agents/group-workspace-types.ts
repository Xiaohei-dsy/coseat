import * as z from 'zod'

export const GROUP_WORKSPACE_TEXT_PREVIEW_MAX_BYTES = 256 * 1024
export const GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES = 1024 * 1024
export const GROUP_WORKSPACE_IMAGE_PREVIEW_MAX_BYTES = 5 * 1024 * 1024
export const GROUP_WORKSPACE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024
export const GROUP_WORKSPACE_LIST_MAX_ENTRIES = 500

export const GroupWorkspaceGetInputSchema = z.object({
  groupId: z.string().min(1)
})

export const GroupWorkspaceSetLinkedProjectInputSchema = z.object({
  groupId: z.string().min(1),
  linkedProjectPath: z.string().trim().min(1).max(4096).nullable()
})

export const GroupWorkspaceFileScopeSchema = z.enum(['shared', 'project'])

export const GroupWorkspaceListFilesInputSchema = z.object({
  groupId: z.string().min(1),
  scope: GroupWorkspaceFileScopeSchema.optional(),
  relativeDir: z.string().max(1024).optional()
})

export const GroupWorkspaceReadFileInputSchema = z.object({
  groupId: z.string().min(1),
  scope: GroupWorkspaceFileScopeSchema.optional(),
  relativePath: z.string().min(1).max(1024)
})

export const GroupWorkspaceWriteFileInputSchema = z.object({
  groupId: z.string().min(1),
  scope: GroupWorkspaceFileScopeSchema.optional(),
  relativePath: z.string().min(1).max(1024),
  content: z.string().max(GROUP_WORKSPACE_TEXT_WRITE_MAX_BYTES)
})

export const GroupWorkspaceUploadFileSchema = z.object({
  name: z.string().min(1).max(255),
  base64: z.string().max(Math.ceil((GROUP_WORKSPACE_UPLOAD_MAX_BYTES * 4) / 3) + 64)
})

export const GroupWorkspaceImportFilesInputSchema = z
  .object({
    groupId: z.string().min(1),
    targetDir: z.string().max(1024).optional(),
    sourcePaths: z.array(z.string().min(1).max(4096)).max(50).optional(),
    uploads: z.array(GroupWorkspaceUploadFileSchema).max(20).optional()
  })
  .refine(
    (value) => (value.sourcePaths?.length ?? 0) > 0 || (value.uploads?.length ?? 0) > 0,
    'At least one file to import is required.'
  )

export const GroupWorkspaceDeleteFileInputSchema = z.object({
  groupId: z.string().min(1),
  relativePath: z.string().min(1).max(1024)
})

export type GroupWorkspaceGetInput = z.infer<typeof GroupWorkspaceGetInputSchema>
export type GroupWorkspaceSetLinkedProjectInput = z.infer<
  typeof GroupWorkspaceSetLinkedProjectInputSchema
>
export type GroupWorkspaceListFilesInput = z.infer<typeof GroupWorkspaceListFilesInputSchema>
export type GroupWorkspaceReadFileInput = z.infer<typeof GroupWorkspaceReadFileInputSchema>
export type GroupWorkspaceWriteFileInput = z.infer<typeof GroupWorkspaceWriteFileInputSchema>
export type GroupWorkspaceImportFilesInput = z.infer<typeof GroupWorkspaceImportFilesInputSchema>
export type GroupWorkspaceDeleteFileInput = z.infer<typeof GroupWorkspaceDeleteFileInputSchema>

export type GroupWorkspaceState = {
  sharedDir: string
  linkedProjectPath: string | null
  linkedProjectExists: boolean
  fileCount: number
}

export type GroupWorkspaceFileEntry = {
  name: string
  relativePath: string
  fullPath: string
  isDirectory: boolean
  bytes: number
  mtimeMs: number
}

export type GroupWorkspaceFilePreview =
  | {
      kind: 'markdown'
      name: string
      relativePath: string
      fullPath: string
      bytes: number
      content: string
    }
  | {
      kind: 'text'
      name: string
      relativePath: string
      fullPath: string
      bytes: number
      content: string
    }
  | {
      kind: 'image'
      name: string
      relativePath: string
      fullPath: string
      bytes: number
      mimeType: string
      dataUrl: string
    }
  | {
      kind: 'tooLarge'
      name: string
      relativePath: string
      fullPath: string
      bytes: number
      limitBytes: number
    }
  | {
      kind: 'unsupported'
      name: string
      relativePath: string
      fullPath: string
      bytes: number
    }
