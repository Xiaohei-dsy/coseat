import { describe, expect, it } from 'vitest'
import {
  buildVisibleOnboardingTourSteps,
  computeOnboardingChecklistProgress,
  createDefaultOnboardingState,
  evaluateInitialOnboardingAction,
  parseOnboardingState
} from './im-onboarding-state'

describe('im-onboarding-state', () => {
  it('prunes hidden nav tabs and signed-in step in fixed visual order', () => {
    const fullGuest = buildVisibleOnboardingTourSteps({
      showTasksButton: true,
      showAutomationsButton: true,
      cloudSignedIn: false
    })
    expect(fullGuest.map((step) => step.id)).toEqual([
      'demo-stage',
      'connect-assistant',
      'new-group',
      'contacts',
      'projects',
      'tasks',
      'automations',
      'sign-in'
    ])

    const signedInHiddenExtra = buildVisibleOnboardingTourSteps({
      showTasksButton: false,
      showAutomationsButton: false,
      cloudSignedIn: true
    })
    expect(signedInHiddenExtra.map((step) => step.id)).toEqual([
      'demo-stage',
      'connect-assistant',
      'new-group',
      'contacts',
      'projects'
    ])
  })

  it('suppresses existing users silently and only auto-starts for clean first-run IM users', () => {
    expect(
      evaluateInitialOnboardingAction({
        tourStatus: 'unseen',
        mode: 'im',
        isOverlayActive: false,
        hasExistingWorkspaceData: false
      })
    ).toBe('start-tour')

    expect(
      evaluateInitialOnboardingAction({
        tourStatus: 'unseen',
        mode: 'im',
        isOverlayActive: false,
        hasExistingWorkspaceData: true
      })
    ).toBe('suppress-existing')

    expect(
      evaluateInitialOnboardingAction({
        tourStatus: 'unseen',
        mode: 'dev',
        isOverlayActive: false,
        hasExistingWorkspaceData: false
      })
    ).toBe('none')

    expect(
      evaluateInitialOnboardingAction({
        tourStatus: 'skipped',
        mode: 'im',
        isOverlayActive: false,
        hasExistingWorkspaceData: false
      })
    ).toBe('none')
  })

  it('auto-dismisses completed checklist on reload and falls back safely for legacy payloads', () => {
    expect(parseOnboardingState(undefined)).toEqual(createDefaultOnboardingState())
    expect(parseOnboardingState({ tourStatus: 'bogus', checklistCollapsed: 'yes' })).toEqual(
      createDefaultOnboardingState()
    )

    const reloadedCompleted = parseOnboardingState({
      tourStatus: 'completed',
      checklistCollapsed: false,
      checklistDismissed: false,
      firstRealMessageSent: true,
      checklistCompletedSeen: true
    })
    expect(reloadedCompleted.checklistDismissed).toBe(true)
    expect(reloadedCompleted.checklistCompletedSeen).toBe(true)
  })

  it('computes 3-step checklist progress from live counts and message signals', () => {
    expect(
      computeOnboardingChecklistProgress({
        assistantCount: 1,
        realGroupCount: 0,
        hasGroupOrCloudActivity: false,
        firstRealMessageSent: true
      })
    ).toEqual({
      addedAssistant: true,
      createdGroup: false,
      sentFirstMessage: true,
      completedCount: 2,
      totalCount: 3,
      allCompleted: false
    })

    expect(
      computeOnboardingChecklistProgress({
        assistantCount: 2,
        realGroupCount: 1,
        hasGroupOrCloudActivity: true,
        firstRealMessageSent: false
      }).allCompleted
    ).toBe(true)
  })
})
