import React, { useCallback, useRef, useState } from 'react'
import { cn } from '@/lib/class-names'

export function ImDrawerResizeHandle({
  ariaLabel,
  width,
  defaultWidth,
  minWidth = 180,
  maxWidth,
  edge = 'left',
  onResize
}: {
  ariaLabel: string
  width: number
  defaultWidth: number
  minWidth?: number
  maxWidth?: number
  edge?: 'left' | 'right'
  onResize: (nextWidth: number, options?: { persist?: boolean }) => void
}): React.JSX.Element {
  const dragPointerIdRef = useRef<number | null>(null)
  const dragStartXRef = useRef(0)
  const dragStartWidthRef = useRef(width)
  const dragMaxWidthRef = useRef(maxWidth ?? Math.max(defaultWidth, 560))
  const dragLatestWidthRef = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)

  const resolveMaxWidth = useCallback(() => {
    const viewportCap = Math.max(defaultWidth, window.innerWidth - 520)
    return maxWidth ? Math.min(maxWidth, viewportCap) : viewportCap
  }, [defaultWidth, maxWidth])

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault()
      dragPointerIdRef.current = event.pointerId
      dragStartXRef.current = event.clientX
      dragStartWidthRef.current = width
      dragMaxWidthRef.current = resolveMaxWidth()
      dragLatestWidthRef.current = null
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(true)
    },
    [resolveMaxWidth, width]
  )

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current !== event.pointerId) {
        return
      }
      const deltaX =
        edge === 'right'
          ? event.clientX - dragStartXRef.current
          : dragStartXRef.current - event.clientX
      const nextWidth = Math.min(dragMaxWidthRef.current, dragStartWidthRef.current + deltaX)
      dragLatestWidthRef.current = nextWidth
      onResize(nextWidth, { persist: false })
    },
    [edge, onResize]
  )

  const handlePointerEnd = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragPointerIdRef.current !== event.pointerId) {
        return
      }
      dragPointerIdRef.current = null
      const latestWidth = dragLatestWidthRef.current
      dragLatestWidthRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      setDragging(false)
      if (latestWidth !== null) {
        onResize(latestWidth, { persist: true })
      }
    },
    [onResize]
  )

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const step = 16
      const growKey = edge === 'right' ? 'ArrowRight' : 'ArrowLeft'
      const shrinkKey = edge === 'right' ? 'ArrowLeft' : 'ArrowRight'
      const upper = resolveMaxWidth()

      if (event.key === growKey) {
        event.preventDefault()
        onResize(Math.min(upper, width + step))
      } else if (event.key === shrinkKey) {
        event.preventDefault()
        onResize(Math.max(minWidth, width - step))
      } else if (event.key === 'Home') {
        event.preventDefault()
        onResize(minWidth)
      } else if (event.key === 'End') {
        event.preventDefault()
        onResize(upper)
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onResize(defaultWidth)
      }
    },
    [defaultWidth, edge, minWidth, onResize, resolveMaxWidth, width]
  )

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(width)}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth ?? Math.max(defaultWidth, 560)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onKeyDown={handleKeyDown}
      onDoubleClick={() => onResize(defaultWidth)}
      className={cn(
        'group absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        edge === 'right' ? '-right-1' : '-left-1',
        dragging ? 'bg-foreground/15' : 'hover:bg-foreground/10'
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'mx-auto h-full w-px transition-colors',
          dragging ? 'bg-foreground/45' : 'bg-transparent group-hover:bg-foreground/25'
        )}
      />
    </div>
  )
}
