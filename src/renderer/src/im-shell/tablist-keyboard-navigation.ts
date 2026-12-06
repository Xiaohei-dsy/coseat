import type React from 'react'

export function handleHorizontalTabListKeyDown<T extends string>(
  event: React.KeyboardEvent<HTMLElement>,
  orderedIds: readonly T[],
  activeId: T,
  onSelect: (nextId: T) => void
): void {
  if (orderedIds.length === 0) {
    return
  }
  const currentIndex = Math.max(0, orderedIds.indexOf(activeId))
  let nextIndex: number | null = null

  if (event.key === 'ArrowRight') {
    nextIndex = (currentIndex + 1) % orderedIds.length
  } else if (event.key === 'ArrowLeft') {
    nextIndex = (currentIndex - 1 + orderedIds.length) % orderedIds.length
  } else if (event.key === 'Home') {
    nextIndex = 0
  } else if (event.key === 'End') {
    nextIndex = orderedIds.length - 1
  }

  if (nextIndex === null) {
    return
  }
  event.preventDefault()
  const nextId = orderedIds[nextIndex]
  onSelect(nextId)

  const tablist = event.currentTarget.closest('[role="tablist"]')
  const tabs = tablist?.querySelectorAll<HTMLElement>('[role="tab"]')
  tabs?.[nextIndex]?.focus()
}
