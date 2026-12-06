import type { ImShellState } from '../store/im-shell-store-types'

type CommitPersistedFn = (next: ImShellState | null, prev: ImShellState) => ImShellState
type SetImShellState = (updater: (state: ImShellState) => ImShellState) => void

export type ImOnboardingStoreSlice = Pick<
  ImShellState,
  | 'onboardingTourOpen'
  | 'onboardingTourStepIndex'
  | 'onboardingTourReplayMode'
  | 'startOnboardingTour'
  | 'setOnboardingTourStep'
  | 'finishOnboardingTour'
  | 'suppressOnboardingForExistingUser'
  | 'setOnboardingChecklistCollapsed'
  | 'dismissOnboardingChecklist'
  | 'markFirstRealMessageSent'
  | 'markOnboardingChecklistCompletedSeen'
>

export function createImOnboardingStoreSlice(
  set: SetImShellState,
  commitPersisted: CommitPersistedFn
): ImOnboardingStoreSlice {
  return {
    onboardingTourOpen: false,
    onboardingTourStepIndex: 0,
    onboardingTourReplayMode: false,

    startOnboardingTour: (options) =>
      set((state) => {
        const replay = options?.replay === true
        const nextOnboarding = replay
          ? { ...state.onboarding, checklistDismissed: false, checklistCollapsed: false }
          : state.onboarding
        const nextState: ImShellState = {
          ...state,
          onboarding: nextOnboarding,
          onboardingTourOpen: true,
          onboardingTourStepIndex: 0,
          onboardingTourReplayMode: replay
        }
        return replay ? commitPersisted(nextState, state) : nextState
      }),

    setOnboardingTourStep: (index) =>
      set((state) => {
        const clamped = Math.max(0, Math.floor(index))
        return state.onboardingTourStepIndex === clamped
          ? state
          : { ...state, onboardingTourStepIndex: clamped }
      }),

    finishOnboardingTour: (status) =>
      set((state) => {
        const nextTourStatus = state.onboarding.tourStatus === 'completed' ? 'completed' : status
        return commitPersisted(
          {
            ...state,
            onboardingTourOpen: false,
            onboardingTourStepIndex: 0,
            onboardingTourReplayMode: false,
            onboarding: { ...state.onboarding, tourStatus: nextTourStatus }
          },
          state
        )
      }),

    suppressOnboardingForExistingUser: () =>
      set((state) => {
        if (state.onboarding.tourStatus !== 'unseen') {
          return state
        }
        return commitPersisted(
          {
            ...state,
            onboardingTourOpen: false,
            onboardingTourStepIndex: 0,
            onboardingTourReplayMode: false,
            onboarding: {
              ...state.onboarding,
              tourStatus: 'skipped',
              checklistDismissed: true
            }
          },
          state
        )
      }),

    setOnboardingChecklistCollapsed: (collapsed) =>
      set((state) =>
        state.onboarding.checklistCollapsed === collapsed
          ? state
          : commitPersisted(
              { ...state, onboarding: { ...state.onboarding, checklistCollapsed: collapsed } },
              state
            )
      ),

    dismissOnboardingChecklist: () =>
      set((state) =>
        state.onboarding.checklistDismissed
          ? state
          : commitPersisted(
              { ...state, onboarding: { ...state.onboarding, checklistDismissed: true } },
              state
            )
      ),

    markFirstRealMessageSent: () =>
      set((state) =>
        state.onboarding.firstRealMessageSent
          ? state
          : commitPersisted(
              { ...state, onboarding: { ...state.onboarding, firstRealMessageSent: true } },
              state
            )
      ),

    markOnboardingChecklistCompletedSeen: () =>
      set((state) =>
        state.onboarding.checklistCompletedSeen
          ? state
          : commitPersisted(
              { ...state, onboarding: { ...state.onboarding, checklistCompletedSeen: true } },
              state
            )
      )
  }
}
