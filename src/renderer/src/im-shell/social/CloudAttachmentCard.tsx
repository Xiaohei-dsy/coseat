import React, { useEffect, useState } from 'react'
import { Download, FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { CoseatSocialAttachmentRef } from '../../../../shared/external-agents/coseat-social-types'

export function isPreviewImageMime(mimeType: string): boolean {
  return (
    mimeType === 'image/png' ||
    mimeType === 'image/jpeg' ||
    mimeType === 'image/webp' ||
    mimeType === 'image/gif'
  )
}

export function formatAttachmentBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function CloudAttachmentCard({
  attachment,
  onLoadAttachment
}: {
  attachment: CoseatSocialAttachmentRef
  onLoadAttachment: (attachmentId: string) => Promise<{ dataUrl: string; mimeType: string }>
}): React.JSX.Element {
  const t = useTranslate()
  const isImage = isPreviewImageMime(attachment.mimeType)
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (!isImage) {
      return
    }
    let cancelled = false
    void onLoadAttachment(attachment.attachmentId)
      .then((res) => {
        if (!cancelled) {
          setSrc(res.dataUrl)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [attachment.attachmentId, isImage, onLoadAttachment])

  if (isImage) {
    if (failed) {
      return (
        <div className="rounded-xl border border-border/70 bg-muted/40 px-2.5 py-2 text-2xs text-muted-foreground">
          {t('imShell.social.imageLoadFailed', 'Image failed to load')}
        </div>
      )
    }
    if (!src) {
      return <div className="h-28 w-40 animate-pulse rounded-xl bg-muted/50" />
    }
    return (
      <img
        src={src}
        alt={attachment.fileName || 'image'}
        className="max-h-64 max-w-xs rounded-xl border border-border/50 object-contain"
      />
    )
  }

  const fileName = attachment.fileName || 'file'
  const handleDownload = async () => {
    setDownloading(true)
    try {
      const res = await onLoadAttachment(attachment.attachmentId)
      const anchor = document.createElement('a')
      anchor.href = res.dataUrl
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Download failed')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <button
      type="button"
      disabled={downloading}
      onClick={() => void handleDownload()}
      className="flex max-w-[260px] items-center gap-2.5 rounded-xl border border-border/70 bg-background/85 px-3 py-2 text-left text-foreground transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <FileText className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium">{fileName}</span>
        <span className="block text-[10px] text-muted-foreground">
          {formatAttachmentBytes(attachment.sizeBytes)}
        </span>
      </span>
      {downloading ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <Download className="size-3.5 shrink-0 text-muted-foreground" />
      )}
    </button>
  )
}
