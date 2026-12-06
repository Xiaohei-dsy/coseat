import { defineFixture } from '../../component-fixtures/component-fixture'
import { ImGettingStartedChecklist } from './ImGettingStartedChecklist'
import { ImOnboardingTourOverlay } from './ImOnboardingTourOverlay'
import {
  buildVisibleOnboardingTourSteps,
  computeOnboardingChecklistProgress
} from './im-onboarding-state'

const noop = () => undefined

export const checklistInProgress = defineFixture({
  width: 280,
  render: () => (
    <div className="bg-background">
      <ImGettingStartedChecklist
        progress={computeOnboardingChecklistProgress({
          assistantCount: 1,
          realGroupCount: 0,
          hasGroupOrCloudActivity: false,
          firstRealMessageSent: false
        })}
        collapsed={false}
        signedIn={false}
        onToggleCollapsed={noop}
        onDismiss={noop}
        onAddAssistant={noop}
        onCreateGroup={noop}
        onSendMessage={noop}
        onSignIn={noop}
      />
    </div>
  )
})

export const checklistCollapsed = defineFixture({
  width: 280,
  render: () => (
    <div className="bg-background">
      <ImGettingStartedChecklist
        progress={computeOnboardingChecklistProgress({
          assistantCount: 1,
          realGroupCount: 1,
          hasGroupOrCloudActivity: false,
          firstRealMessageSent: false
        })}
        collapsed
        signedIn={false}
        onToggleCollapsed={noop}
        onDismiss={noop}
        onAddAssistant={noop}
        onCreateGroup={noop}
        onSendMessage={noop}
        onSignIn={noop}
      />
    </div>
  )
})

export const checklistCompletedGuest = defineFixture({
  width: 280,
  render: () => (
    <div className="bg-background">
      <ImGettingStartedChecklist
        progress={computeOnboardingChecklistProgress({
          assistantCount: 2,
          realGroupCount: 1,
          hasGroupOrCloudActivity: true,
          firstRealMessageSent: true
        })}
        collapsed={false}
        signedIn={false}
        onToggleCollapsed={noop}
        onDismiss={noop}
        onAddAssistant={noop}
        onCreateGroup={noop}
        onSendMessage={noop}
        onSignIn={noop}
      />
    </div>
  )
})

export const tourSignInStep = defineFixture({
  width: 900,
  render: () => {
    const steps = buildVisibleOnboardingTourSteps({
      showTasksButton: true,
      showAutomationsButton: true,
      cloudSignedIn: false
    })
    return (
      <div className="flex h-[540px] w-[900px] bg-background">
        <aside className="flex w-[84px] flex-col items-center gap-3 border-r border-border bg-muted/40 p-2">
          <button
            type="button"
            data-slot="im-rail-me"
            className="flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-xs text-muted-foreground"
          >
            <span className="size-8 rounded-full border border-border bg-card" />
            <span>Sign in</span>
          </button>
          <div data-nav-section="connect-assistant" className="h-10 w-full rounded-xl bg-card" />
          <div data-nav-section="chats" className="h-10 w-full rounded-xl bg-card" />
          <div data-nav-section="contacts" className="h-10 w-full rounded-xl bg-card" />
          <div data-nav-section="projects" className="h-10 w-full rounded-xl bg-card" />
          <div data-nav-section="tasks" className="h-10 w-full rounded-xl bg-card" />
          <div data-nav-section="automations" className="h-10 w-full rounded-xl bg-card" />
        </aside>
        <div data-slot="im-conversation-stage" className="flex-1 bg-background p-6">
          <div className="h-full rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
            Conversation Stage
          </div>
        </div>
        <ImOnboardingTourOverlay
          open
          steps={steps}
          stepIndex={steps.length - 1}
          onStepChange={noop}
          onFinish={noop}
          onSignIn={noop}
        />
      </div>
    )
  }
})
