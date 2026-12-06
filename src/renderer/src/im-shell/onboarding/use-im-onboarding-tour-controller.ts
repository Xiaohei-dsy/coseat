import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { refreshBotHostGroups } from '@/lib/bot-group-list'
import { signInCloudAccount } from '../external-bots/coseat-cloud-account-client'
import { useCloudAccountStatus } from '../external-bots/use-cloud-account-status'
import { closeNativeOverlayPages } from '../im-host-workspace-alignment'
import { useImShellStore } from '../store/use-im-shell-store'
import {
  buildVisibleOnboardingTourSteps,
  evaluateInitialOnboardingAction,
  type ImOnboardingTourStepSpec
} from './im-onboarding-state'

export function useImOnboardingTourController(input: {
  hasExistingWorkspaceData: boolean
  externalLoaded: boolean
  showTasksButton: boolean
  showAutomationsButton: boolean
  isSettingsView: boolean
  isNativeRailPage: boolean
  railNewBotOpen: boolean
}): {
  tourOpen: boolean
  tourSteps: readonly ImOnboardingTourStepSpec[]
  stepIndex: number
  onStepChange: (nextIndex: number) => void
  onFinish: (status: 'completed' | 'skipped') => void
  onReplayOnboarding: () => void
  onTourSignIn: () => void
} {
  const {
    hasExistingWorkspaceData,
    externalLoaded,
    showTasksButton,
    showAutomationsButton,
    isSettingsView,
    isNativeRailPage,
    railNewBotOpen
  } = input

  const mode = useImShellStore((state) => state.mode)
  const setMode = useImShellStore((state) => state.setMode)
  const setNavSection = useImShellStore((state) => state.setNavSection)
  const closeAssistantHub = useImShellStore((state) => state.closeAssistantHub)
  const onboarding = useImShellStore((state) => state.onboarding)
  const onboardingTourOpen = useImShellStore((state) => state.onboardingTourOpen)
  const onboardingTourStepIndex = useImShellStore((state) => state.onboardingTourStepIndex)
  const startOnboardingTour = useImShellStore((state) => state.startOnboardingTour)
  const setOnboardingTourStep = useImShellStore((state) => state.setOnboardingTourStep)
  const finishOnboardingTour = useImShellStore((state) => state.finishOnboardingTour)
  const suppressOnboardingForExistingUser = useImShellStore(
    (state) => state.suppressOnboardingForExistingUser
  )
  const { signedIn: cloudSignedIn, loading: cloudAccountLoading } = useCloudAccountStatus()
  const [groupsCatalogListed, setGroupsCatalogListed] = useState(false)

  useEffect(() => {
    let active = true
    void refreshBotHostGroups('local')
      .then(() => true)
      .catch(() => false)
      .then(() => {
        if (active) {
          setGroupsCatalogListed(true)
        }
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (onboarding.tourStatus !== 'unseen') {
      return
    }
    if (hasExistingWorkspaceData) {
      suppressOnboardingForExistingUser()
      return
    }
    if (!groupsCatalogListed || !externalLoaded || cloudAccountLoading) {
      return
    }
    const timer = window.setTimeout(() => {
      const state = useImShellStore.getState()
      const action = evaluateInitialOnboardingAction({
        tourStatus: state.onboarding.tourStatus,
        mode: state.mode,
        isOverlayActive:
          isSettingsView || isNativeRailPage || state.assistantHubTab !== null || railNewBotOpen,
        hasExistingWorkspaceData
      })
      if (action === 'suppress-existing') {
        suppressOnboardingForExistingUser()
      } else if (action === 'start-tour') {
        startOnboardingTour()
      }
    }, 180)
    return () => window.clearTimeout(timer)
  }, [
    cloudAccountLoading,
    externalLoaded,
    groupsCatalogListed,
    hasExistingWorkspaceData,
    isNativeRailPage,
    isSettingsView,
    onboarding.tourStatus,
    railNewBotOpen,
    startOnboardingTour,
    suppressOnboardingForExistingUser
  ])

  const tourSteps = useMemo(
    () =>
      buildVisibleOnboardingTourSteps({
        showTasksButton,
        showAutomationsButton,
        cloudSignedIn
      }),
    [cloudSignedIn, showAutomationsButton, showTasksButton]
  )

  const onReplayOnboarding = useCallback(() => {
    closeNativeOverlayPages()
    closeAssistantHub()
    setNavSection('chats')
    setMode('im')
    startOnboardingTour({ replay: true })
  }, [closeAssistantHub, setMode, setNavSection, startOnboardingTour])

  const onTourSignIn = useCallback(() => {
    void signInCloudAccount().catch((error) =>
      toast.error(error instanceof Error ? error.message : String(error))
    )
  }, [])

  return {
    tourOpen: onboardingTourOpen && mode === 'im' && !isSettingsView && !isNativeRailPage,
    tourSteps,
    stepIndex: onboardingTourStepIndex,
    onStepChange: setOnboardingTourStep,
    onFinish: finishOnboardingTour,
    onReplayOnboarding,
    onTourSignIn
  }
}
