import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FileText, Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import type {
  CoseatCollabLocalProjectLink,
  CoseatSocialConversation,
  CoseatSocialGroupFile
} from '../../../../shared/external-agents/coseat-social-types'
import { formatAttachmentBytes, isPreviewImageMime } from './CloudAttachmentCard'
import { CloudGroupLocalProjectCard } from './CloudGroupLocalProjectCard'

const MAX_CLOUD_FILE_BYTES = 5 * 1024 * 1024

export function CloudGroupFilesPanel({
  conversation,
  meId,
  revision,
  localProjectLink,
  onListFiles,
  onUploadFile,
  onDeleteFile,
  onGetAttachment,
  onSetLocalProject
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  revision: number
  localProjectLink: CoseatCollabLocalProjectLink | null
  onListFiles: (conversationId: string) => Promise<CoseatSocialGroupFile[]>
  onUploadFile: (input: {
    conversationId: string
    fileName: string
    mimeType: string
    base64Data: string
  }) => Promise<CoseatSocialGroupFile>
  onDeleteFile: (conversationId: string, attachmentId: string) => Promise<boolean>
  onGetAttachment: (attachmentId: string) => Promise<{ dataUrl: string; mimeType: string }>
  onSetLocalProject: (input: {
    conversationId: string
    folderPath: string | null
    allowOwnerAssistants?: boolean
  }) => Promise<CoseatCollabLocalProjectLink | null>
}): React.JSX.Element {
  const t = useTranslate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [files, setFiles] = useState<CoseatSocialGroupFile[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ fileName: string; dataUrl: string } | null>(null)

  const isOwner = Boolean(meId && conversation.ownerUserId === meId)
  const isActive = conversation.status === 'active'

  const loadFiles = useCallback(async () => {
    try {
      const list = await onListFiles(conversation.id)
      setFiles(list)
    } catch {
      // Keep last known file list
    } finally {
      setLoading(false)
    }
  }, [conversation.id, onListFiles])

  useEffect(() => {
    void loadFiles()
  }, [loadFiles, revision])

  const handleUpload = async (file: File) => {
    if (file.size <= 0) {
      toast.error(t('imShell.social.fileEmpty', 'Cannot upload an empty file.'))
      return
    }
    if (file.size > MAX_CLOUD_FILE_BYTES) {
      toast.error(t('imShell.social.fileTooLarge', 'File exceeds 5MB limit.'))
      return
    }
    setUploading(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Failed to read file'))
        reader.readAsDataURL(file)
      })
      const created = await onUploadFile({
        conversationId: conversation.id,
        fileName: file.name || 'file',
        mimeType: file.type || 'application/octet-stream',
        base64Data: dataUrl
      })
      setFiles((prev) => [created, ...prev.filter((f) => f.attachmentId !== created.attachmentId)])
      toast.success(t('imShell.social.cloudFileUploaded', 'Uploaded to cloud group files'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDownloadOrPreview = async (
    file: CoseatSocialGroupFile,
    mode: 'download' | 'preview'
  ) => {
    setDownloadingId(file.attachmentId)
    try {
      const { dataUrl } = await onGetAttachment(file.attachmentId)
      if (mode === 'preview' && isPreviewImageMime(file.mimeType)) {
        setPreview({ fileName: file.fileName, dataUrl })
        return
      }
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = file.fileName || 'file'
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Download failed')
    } finally {
      setDownloadingId(null)
    }
  }

  const handleDelete = async (file: CoseatSocialGroupFile) => {
    try {
      await onDeleteFile(conversation.id, file.attachmentId)
      setFiles((prev) => prev.filter((item) => item.attachmentId !== file.attachmentId))
      toast.success(t('imShell.social.cloudFileDeleted', 'File removed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delete failed')
    }
  }

  return (
    <div
      data-slot="cloud-group-files-panel"
      className="scrollbar-sleek overscroll-contain flex flex-1 flex-col overflow-y-auto text-xs"
    >
      <div className="space-y-2.5 border-b border-(--im-hairline) p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.social.cloudFilesHeading', 'Cloud Group Files')} ({files.length})
          </span>
          {isActive ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0]
                  e.target.value = ''
                  if (picked) {
                    void handleUpload(picked)
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Upload className="size-3" />
                )}
                {t('imShell.social.uploadFile', 'Upload')}
              </Button>
            </>
          ) : null}
        </div>

        <p className="text-2xs leading-relaxed text-muted-foreground">
          {t(
            'imShell.social.cloudFilesHint',
            'Files here sync automatically to assistants’ isolated sandboxes (≤5MB each).'
          )}
        </p>

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-2xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            {t('common.loading', 'Loading…')}
          </div>
        ) : files.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 px-3 py-5 text-center text-2xs text-muted-foreground">
            {t('imShell.social.cloudFilesEmpty', 'No cloud files in this group yet.')}
          </div>
        ) : (
          <div className="space-y-1.5">
            {files.map((file) => {
              const isImg = isPreviewImageMime(file.mimeType)
              const canDelete = isActive && (isOwner || (meId && file.uploaderUserId === meId))
              const busy = downloadingId === file.attachmentId
              const createdTs = Date.parse(file.createdAt)
              return (
                <div
                  key={file.attachmentId}
                  className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadOrPreview(file, isImg ? 'preview' : 'download')
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
                      {isImg ? (
                        <ImageIcon className="size-3.5" />
                      ) : (
                        <FileText className="size-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-foreground">{file.fileName}</div>
                      <div className="truncate text-2xs text-muted-foreground">
                        {formatAttachmentBytes(file.sizeBytes)} · {file.uploaderDisplayName}
                        {createdTs ? ` · ${formatShortTimeAgo(createdTs)}` : ''}
                      </div>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="icon-xs"
                      disabled={busy}
                      aria-label={t('common.download', 'Download')}
                      onClick={() => void handleDownloadOrPreview(file, 'download')}
                    >
                      {busy ? (
                        <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Download className="size-3" />
                      )}
                    </Button>
                    {canDelete ? (
                      <Button
                        type="button"
                        variant="ghost-muted"
                        size="icon-xs"
                        aria-label={t('common.delete', 'Delete')}
                        onClick={() => void handleDelete(file)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <CloudGroupLocalProjectCard
        conversationId={conversation.id}
        localProjectLink={localProjectLink}
        onSetLocalProject={onSetLocalProject}
      />

      {preview ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6"
          onClick={() => setPreview(null)}
        >
          <img
            src={preview.dataUrl}
            alt={preview.fileName}
            className="max-h-full max-w-full rounded-xl object-contain shadow-floating"
          />
        </div>
      ) : null}
    </div>
  )
}
