import type { Translate } from '@/i18n/use-translate'
import type { ImOnboardingTourStepId, ImOnboardingTourStepSpec } from './im-onboarding-state'

export type SpotlightRect = {
  left: number
  top: number
  width: number
  height: number
}

export const VIEWPORT_MARGIN = 16
export const POPOVER_GAP = 14
export const POPOVER_WIDTH = 316

export function getTourStepCopy(
  t: Translate,
  stepId: ImOnboardingTourStepId
): { title: string; desc: string } {
  switch (stepId) {
    case 'demo-stage':
      return {
        title: t(
          'imShell.onboarding.tour.steps.demo-stage.title',
          'Collaborate with multiple AI assistants'
        ),
        desc: t(
          'imShell.onboarding.tour.steps.demo-stage.desc',
          'Bring several AI assistants into one group chat—use @mentions, smart routing, and shared workspace files together.'
        )
      }
    case 'connect-assistant':
      return {
        title: t(
          'imShell.onboarding.tour.steps.connect-assistant.title',
          'Add local or cloud assistants'
        ),
        desc: t(
          'imShell.onboarding.tour.steps.connect-assistant.desc',
          'Connect local CLI coding assistants with zero sign-in, or pair external cloud and workflow agents.'
        )
      }
    case 'new-group':
      return {
        title: t('imShell.onboarding.tour.steps.new-group.title', 'Manage chats & start a group'),
        desc: t(
          'imShell.onboarding.tour.steps.new-group.desc',
          'Keep direct chats and groups organized here, and start a multi-assistant or human+AI group in one click.'
        )
      }
    case 'contacts':
      return {
        title: t('imShell.onboarding.tour.steps.contacts.title', 'Contacts & custom groups'),
        desc: t(
          'imShell.onboarding.tour.steps.contacts.desc',
          'Browse all local assistants, external assistants, and friends in one directory with custom groups and requests.'
        )
      }
    case 'projects':
      return {
        title: t('imShell.onboarding.tour.steps.projects.title', 'Projects workbench'),
        desc: t(
          'imShell.onboarding.tour.steps.projects.desc',
          'Switch or split into full repositories, Git worktrees, terminals, and diff review anytime.'
        )
      }
    case 'tasks':
      return {
        title: t('imShell.onboarding.tour.steps.tasks.title', 'Tasks'),
        desc: t(
          'imShell.onboarding.tour.steps.tasks.desc',
          'Track active and queued assistant tasks across workspaces in one place.'
        )
      }
    case 'automations':
      return {
        title: t('imShell.onboarding.tour.steps.automations.title', 'Automations'),
        desc: t(
          'imShell.onboarding.tour.steps.automations.desc',
          'Schedule recurring AI workflows to run automatically in the background.'
        )
      }
    case 'sign-in':
      return {
        title: t(
          'imShell.onboarding.tour.steps.sign-in.title',
          'Sign in to cloud account (optional)'
        ),
        desc: t(
          'imShell.onboarding.tour.steps.sign-in.desc',
          'Local assistants work right away. Sign in anytime to unlock external assistants, friends, and cloud collab groups.'
        )
      }
  }
}

export function findVisibleTargetElement(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const element = document.querySelector<HTMLElement>(selector)
    if (!element) {
      continue
    }
    const rect = element.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      return element
    }
  }
  return null
}

export function measureSpotlightRect(
  element: HTMLElement,
  step: ImOnboardingTourStepSpec
): SpotlightRect {
  const raw = element.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const pad = step.id === 'demo-stage' ? -6 : 6
  const left = Math.max(4, Math.min(vw - 8, raw.left - pad))
  const top = Math.max(4, Math.min(vh - 8, raw.top - pad))
  const right = Math.max(left + 8, Math.min(vw - 4, raw.right + pad))
  const bottom = Math.max(top + 8, Math.min(vh - 4, raw.bottom + pad))
  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top)
  }
}

export function buildCutoutClipPath(rect: SpotlightRect): string {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const r = Math.min(14, Math.floor(rect.width / 2), Math.floor(rect.height / 2))
  const left = rect.left
  const top = rect.top
  const right = rect.left + rect.width
  const bottom = rect.top + rect.height
  return `path(evenodd, "M0 0 H${vw} V${vh} H0 Z M${left + r} ${top} H${right - r} Q${right} ${top} ${right} ${top + r} V${bottom - r} Q${right} ${bottom} ${right - r} ${bottom} H${left + r} Q${left} ${bottom} ${left} ${bottom - r} V${top + r} Q${left} ${top} ${left + r} ${top} Z")`
}

export function computePopoverPosition(
  target: SpotlightRect,
  step: ImOnboardingTourStepSpec,
  popoverHeight: number
): { left: number; top: number } {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const effectiveWidth = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2)
  const effectiveHeight = Math.max(168, popoverHeight)

  let left: number
  let top: number

  if (step.placement === 'inside-stage') {
    left = target.left + 24
    top = target.top + 68
  } else if (step.placement === 'bottom-start') {
    left = target.left
    top = target.top + target.height + POPOVER_GAP
    if (top + effectiveHeight > vh - VIEWPORT_MARGIN) {
      left = target.left + target.width + POPOVER_GAP
      top = target.top
    }
  } else {
    left = target.left + target.width + POPOVER_GAP
    top = target.top - 4
    if (left + effectiveWidth > vw - VIEWPORT_MARGIN) {
      left = target.left - effectiveWidth - POPOVER_GAP
    }
  }

  return {
    left: Math.round(
      Math.min(
        Math.max(VIEWPORT_MARGIN, left),
        Math.max(VIEWPORT_MARGIN, vw - effectiveWidth - VIEWPORT_MARGIN)
      )
    ),
    top: Math.round(
      Math.min(
        Math.max(VIEWPORT_MARGIN, top),
        Math.max(VIEWPORT_MARGIN, vh - effectiveHeight - VIEWPORT_MARGIN)
      )
    )
  }
}
