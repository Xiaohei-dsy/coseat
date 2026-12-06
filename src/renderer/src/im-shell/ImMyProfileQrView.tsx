import React, { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { CoseatCloudUser } from '../../../shared/external-agents/coseat-cloud-auth-types'
import { ImUserAvatar } from './ImUserAvatar'

const QR_QUIET_ZONE = 2
const MAX_ENCODED_AVATAR_BYTES = 60_000
const COSEAT_PROFILE_URL_BASE = 'https://coseat.chat/u/'

type QrMatrix = {
  size: number
  cells: boolean[][]
}

async function loadQrMatrix(payload: string): Promise<QrMatrix | null> {
  try {
    const qrcode = await import('qrcode')
    const qr = qrcode.create(payload, { errorCorrectionLevel: 'M' })
    const { size, data } = qr.modules
    const cells: boolean[][] = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => Boolean(data[r * size + c]))
    )
    return { size, cells }
  } catch {
    return null
  }
}

export async function resizeAvatarFileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Failed to load image'))
      image.src = objectUrl
    })
    const size = 160
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas unavailable')
    }
    const minDim = Math.min(img.width, img.height)
    const sx = (img.width - minDim) / 2
    const sy = (img.height - minDim) / 2
    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size)
    for (const quality of [0.85, 0.72, 0.58]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      if (dataUrl.length <= MAX_ENCODED_AVATAR_BYTES) {
        return dataUrl
      }
    }
    throw new Error('Image exceeds maximum avatar size')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function ImMyProfileQrView({
  user,
  onBack
}: {
  user: CoseatCloudUser
  onBack: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [qrMatrix, setQrMatrix] = useState<QrMatrix | null>(null)
  const [copied, setCopied] = useState(false)

  const handle = user.handle.trim()
  const qrPayload = `${COSEAT_PROFILE_URL_BASE}${encodeURIComponent(handle || user.id)}`

  useEffect(() => {
    let cancelled = false
    void loadQrMatrix(qrPayload).then((matrix) => {
      if (!cancelled) {
        setQrMatrix(matrix)
      }
    })
    return () => {
      cancelled = true
    }
  }, [qrPayload])

  const viewBoxSize = qrMatrix ? qrMatrix.size + QR_QUIET_ZONE * 2 : 0

  const handleCopyId = () => {
    const value = handle || user.id
    const write = async () => {
      if (typeof window !== 'undefined' && window.api?.ui?.writeClipboardText) {
        await window.api.ui.writeClipboardText(value)
        return
      }
      await navigator.clipboard.writeText(value)
    }
    void write()
      .then(() => {
        setCopied(true)
        toast.success(t('imShell.profile.idCopied', 'Coseat ID copied'))
        window.setTimeout(() => setCopied(false), 1800)
      })
      .catch(() => toast.error(t('imShell.external.copyFailed', 'Could not copy to clipboard')))
  }

  return (
    <div className="p-3.5">
      <div className="flex items-center gap-2 pb-3">
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('imShell.profile.back', 'Back')}
          onClick={onBack}
        >
          <ArrowLeft className="size-3.5" />
        </Button>
        <span className="text-xs font-semibold text-foreground">
          {t('imShell.profile.qrTitle', 'My QR Card')}
        </span>
      </div>

      <div className="flex flex-col items-center pt-1 pb-0.5 text-center">
        <div className="flex w-full items-center gap-2.5 px-1 pb-3.5 text-left">
          <ImUserAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold tracking-[-0.015em] text-foreground">
              {user.displayName}
            </div>
            {handle ? (
              <button
                type="button"
                onClick={handleCopyId}
                className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded px-1 py-0.5 -ml-1 font-mono text-2xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-text"
              >
                <span className="truncate">ID: {handle}</span>
                {copied ? (
                  <Check aria-hidden="true" className="size-3 shrink-0 text-status-success" />
                ) : (
                  <Copy aria-hidden="true" className="size-3 shrink-0" />
                )}
              </button>
            ) : null}
          </div>
        </div>

        {qrMatrix ? (
          <div className="rounded-xl bg-background p-2.5 text-foreground shadow-xs ring-1 ring-border/50 dark:bg-foreground dark:text-background">
            <svg
              viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
              shapeRendering="crispEdges"
              className="size-40"
              role="img"
              aria-label={t('imShell.profile.qrTitle', 'My QR Card')}
            >
              {qrMatrix.cells.map((row, r) =>
                row.map((filled, c) =>
                  filled ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c + QR_QUIET_ZONE}
                      y={r + QR_QUIET_ZONE}
                      width={1}
                      height={1}
                      fill="currentColor"
                    />
                  ) : null
                )
              )}
            </svg>
          </div>
        ) : null}

        <p className="mt-3 max-w-[220px] text-2xs leading-relaxed text-muted-foreground">
          {t(
            'imShell.profile.qrHint',
            'Share this QR card or Coseat ID so friends can add you directly.'
          )}
        </p>
      </div>
    </div>
  )
}
