import { useEffect } from 'react'
import type { SkillsPageView } from './skills-page-view'
import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'

type UseSkillsPageKeyboardNavigationOptions = {
  closeSkillsPage: () => void
  exitSelection: () => void
  exitSharedLinks: () => void
  selectionMode: 'share' | 'delete' | null
  view: SkillsPageView
  allowCloseOnEscape?: boolean
}

export function useSkillsPageKeyboardNavigation({
  closeSkillsPage,
  exitSelection,
  exitSharedLinks,
  selectionMode,
  view,
  allowCloseOnEscape = true
}: UseSkillsPageKeyboardNavigationOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return
      }
      // Why: menus and dialogs own Escape before page-level navigation.
      if (hasVisibleOverlay()) {
        return
      }
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.matches('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
      ) {
        return
      }
      // Why: leaving the page would silently discard a selection that can hold dozens of skills.
      if (selectionMode) {
        event.preventDefault()
        exitSelection()
        return
      }
      if (view === 'shared') {
        event.preventDefault()
        exitSharedLinks()
        return
      }
      if (!allowCloseOnEscape) {
        return
      }
      event.preventDefault()
      closeSkillsPage()
    }

    // Why: tooltips can consume Escape before bubble listeners see it.
    addAppKeyListener('keydown', handleKeyDown)
    return () => removeAppKeyListener('keydown', handleKeyDown)
  }, [allowCloseOnEscape, closeSkillsPage, exitSelection, exitSharedLinks, selectionMode, view])
}
