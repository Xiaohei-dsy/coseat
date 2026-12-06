import type { ImShellMode } from '../store/im-shell-persistence'

export type ImOnboardingTourStatus = 'unseen' | 'completed' | 'skipped'

export type ImOnboardingPersistedState = {
  tourStatus: ImOnboardingTourStatus
  checklistCollapsed: boolean
  checklistDismissed: boolean
  firstRealMessageSent: boolean
  checklistCompletedSeen: boolean
}

export type ImOnboardingTourStepId =
  | 'demo-stage'
  | 'connect-assistant'
  | 'new-group'
  | 'contacts'
  | 'projects'
  | 'tasks'
  | 'automations'
  | 'sign-in'

export type ImOnboardingTourPlacement = 'right' | 'bottom-start' | 'inside-stage'

export type ImOnboardingTourStepSpec = {
  id: ImOnboardingTourStepId
  selectors: readonly string[]
  placement: ImOnboardingTourPlacement
  isSignInStep?: boolean
}

export type ImOnboardingChecklistProgress = {
  addedAssistant: boolean
  createdGroup: boolean
  sentFirstMessage: boolean
  completedCount: number
  totalCount: 3
  allCompleted: boolean
}

export type ImOnboardingInitialAction = 'start-tour' | 'suppress-existing' | 'none'

const ALL_TOUR_STEPS: readonly ImOnboardingTourStepSpec[] = [
  {
    id: 'demo-stage',
    selectors: [
      '[data-slot="im-demo-conversation-stage"]',
      '[data-slot="im-conversation-stage"]',
      '[data-slot="cloud-conversation-stage"]'
    ],
    placement: 'inside-stage'
  },
  {
    id: 'connect-assistant',
    selectors: ['[data-nav-section="connect-assistant"]'],
    placement: 'right'
  },
  {
    id: 'new-group',
    selectors: ['[data-slot="im-sidebar-new-group"]', '[data-nav-section="chats"]'],
    placement: 'bottom-start'
  },
  {
    id: 'contacts',
    selectors: ['[data-nav-section="contacts"]'],
    placement: 'right'
  },
  {
    id: 'projects',
    selectors: ['[data-nav-section="projects"]'],
    placement: 'right'
  },
  {
    id: 'tasks',
    selectors: ['[data-nav-section="tasks"]'],
    placement: 'right'
  },
  {
    id: 'automations',
    selectors: ['[data-nav-section="automations"]'],
    placement: 'right'
  },
  {
    id: 'sign-in',
    selectors: ['[data-slot="im-rail-me"]'],
    placement: 'right',
    isSignInStep: true
  }
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTourStatus(value: unknown): value is ImOnboardingTourStatus {
  return value === 'unseen' || value === 'completed' || value === 'skipped'
}

export function createDefaultOnboardingState(): ImOnboardingPersistedState {
  return {
    tourStatus: 'unseen',
    checklistCollapsed: false,
    checklistDismissed: false,
    firstRealMessageSent: false,
    checklistCompletedSeen: false
  }
}

export function parseOnboardingState(value: unknown): ImOnboardingPersistedState {
  const fallback = createDefaultOnboardingState()
  if (!isRecord(value)) {
    return fallback
  }
  const checklistCompletedSeen = value.checklistCompletedSeen === true
  return {
    tourStatus: isTourStatus(value.tourStatus) ? value.tourStatus : fallback.tourStatus,
    checklistCollapsed: value.checklistCollapsed === true,
    // Auto-dismiss on next launch once the user has already seen the 3/3 completion state.
    checklistDismissed: value.checklistDismissed === true || checklistCompletedSeen,
    firstRealMessageSent: value.firstRealMessageSent === true,
    checklistCompletedSeen
  }
}

export function buildVisibleOnboardingTourSteps(options: {
  showTasksButton: boolean
  showAutomationsButton: boolean
  cloudSignedIn: boolean
}): readonly ImOnboardingTourStepSpec[] {
  return ALL_TOUR_STEPS.filter((step) => {
    if (step.id === 'tasks' && !options.showTasksButton) {
      return false
    }
    if (step.id === 'automations' && !options.showAutomationsButton) {
      return false
    }
    if (step.id === 'sign-in' && options.cloudSignedIn) {
      return false
    }
    return true
  })
}

export function evaluateInitialOnboardingAction(input: {
  tourStatus: ImOnboardingTourStatus
  mode: ImShellMode
  isOverlayActive: boolean
  hasExistingWorkspaceData: boolean
}): ImOnboardingInitialAction {
  if (input.tourStatus !== 'unseen') {
    return 'none'
  }
  if (input.hasExistingWorkspaceData) {
    return 'suppress-existing'
  }
  if (input.mode === 'im' && !input.isOverlayActive) {
    return 'start-tour'
  }
  return 'none'
}

export function computeOnboardingChecklistProgress(input: {
  assistantCount: number
  realGroupCount: number
  hasGroupOrCloudActivity: boolean
  firstRealMessageSent: boolean
}): ImOnboardingChecklistProgress {
  const addedAssistant = input.assistantCount > 0
  const createdGroup = input.realGroupCount > 0
  const sentFirstMessage = input.firstRealMessageSent || input.hasGroupOrCloudActivity
  const completedCount =
    (addedAssistant ? 1 : 0) + (createdGroup ? 1 : 0) + (sentFirstMessage ? 1 : 0)
  return {
    addedAssistant,
    createdGroup,
    sentFirstMessage,
    completedCount,
    totalCount: 3,
    allCompleted: completedCount === 3
  }
}
