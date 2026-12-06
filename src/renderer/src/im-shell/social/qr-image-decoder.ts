import jsQR from 'jsqr'

/**
 * Decodes a QR code image file on a white canvas (retrying multiple scales for blurry screenshots)
 * and extracts the raw text payload (e.g. `https://coseat.chat/u/<handle>`).
 */
export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Failed to load QR image'))
      image.src = objectUrl
    })

    const maxDims = [Math.max(img.width, img.height), 900, 512]
    const tried = new Set<number>()

    for (const targetMax of maxDims) {
      const scale = targetMax > 0 ? Math.min(1, targetMax / Math.max(img.width, img.height, 1)) : 1
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))
      if (tried.has(width * 10000 + height)) {
        continue
      }
      tried.add(width * 10000 + height)

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) {
        continue
      }

      // Paint white backdrop first so transparent dark-mode PNG QR cards decode cleanly
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)

      const imageData = ctx.getImageData(0, 0, width, height)
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth'
      })
      if (decoded?.data?.trim()) {
        return decoded.data.trim()
      }
    }
    return null
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
