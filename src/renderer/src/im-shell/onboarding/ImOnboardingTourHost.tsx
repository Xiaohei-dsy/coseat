import React from 'react'
import { closeNativeOverlayPages } from '../im-host-workspace-alignment'
import { useImShellStore } from '../store/use-im-shell-store'
import { ImOnboardingTourOverlay } from './ImOnboardingTourOverlay'
import { useImOnboardingTourController } from './use-im-onboarding-tour-controller'

export function replayImOnboardingTour(): void {
  closeNativeOverlayPages()
  const store = useImShellStore.getState()
  store.closeAssistantHub()
  store.setNavSection('chats')
  store.setMode('im')
  store.startOnboardingTour({ replay: true })
}

export function ImOnboardingTourHost(props: {
  hasExistingWorkspaceData: boolean
  externalLoaded: boolean
  showTasksButton: boolean
  showAutomationsButton: boolean
  isSettingsView: boolean
  isNativeRailPage: boolean
  railNewBotOpen: boolean
}): React.JSX.Element {
  const tour = useImOnboardingTourController(props)

  return (
    <ImOnboardingTourOverlay
      open={tour.tourOpen}
      steps={tour.tourSteps}
      stepIndex={tour.stepIndex}
      onStepChange={tour.onStepChange}
      onFinish={tour.onFinish}
      onSignIn={tour.onTourSignIn}
    />
  )
}
