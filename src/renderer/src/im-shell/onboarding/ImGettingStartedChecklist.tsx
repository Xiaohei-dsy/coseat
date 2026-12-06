import React from 'react'
import { Check, ChevronDown, ChevronRight, ChevronUp, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ImOnboardingChecklistProgress } from './im-onboarding-state'

type ChecklistRowItem = {
  id: 'add-assistant' | 'create-group' | 'send-message'
  label: string
  done: boolean
  onClick: () => void
}

export function ImGettingStartedChecklist({
  progress,
  collapsed,
  signedIn,
  onToggleCollapsed,
  onDismiss,
  onAddAssistant,
  onCreateGroup,
  onSendMessage,
  onSignIn
}: {
  progress: ImOnboardingChecklistProgress
  collapsed: boolean
  signedIn: boolean
  onToggleCollapsed: () => void
  onDismiss: () => void
  onAddAssistant: () => void
  onCreateGroup: () => void
  onSendMessage: () => void
  onSignIn: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const percent = Math.round((progress.completedCount / progress.totalCount) * 100)
  const title = progress.allCompleted
    ? t('imShell.onboarding.checklist.completedTitle', 'All set')
    : t('imShell.onboarding.checklist.title', 'Getting started')

  const items: readonly ChecklistRowItem[] = [
    {
      id: 'add-assistant',
      label: t('imShell.onboarding.checklist.stepAddAssistant', 'Add your first assistant'),
      done: progress.addedAssistant,
      onClick: onAddAssistant
    },
    {
      id: 'create-group',
      label: t('imShell.onboarding.checklist.stepCreateGroup', 'Create your first group'),
      done: progress.createdGroup,
      onClick: onCreateGroup
    },
    {
      id: 'send-message',
      label: t('imShell.onboarding.checklist.stepSendMessage', 'Send your first message'),
      done: progress.sentFirstMessage,
      onClick: onSendMessage
    }
  ]

  if (collapsed) {
    return (
      <div
        data-slot="im-onboarding-checklist"
        data-collapsed="true"
        className="shrink-0 border-t border-(--im-hairline) px-2.5 py-2 select-none"
      >
        <button
          type="button"
          data-slot="im-onboarding-checklist-expand"
          aria-label={t(
            'imShell.onboarding.checklist.expandAria',
            'Expand getting started checklist'
          )}
          onClick={onToggleCollapsed}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-3 py-2 text-left shadow-xs transition-[transform,background-color] duration-100 ease-out hover:bg-accent/60 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
            <span className="truncate text-xs font-medium text-foreground">{title}</span>
            <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
              {progress.completedCount}/{progress.totalCount}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </span>
            <ChevronUp aria-hidden="true" className="size-3.5 text-muted-foreground" />
          </span>
        </button>
      </div>
    )
  }

  return (
    <div
      data-slot="im-onboarding-checklist"
      data-collapsed="false"
      data-completed={progress.allCompleted ? 'true' : 'false'}
      className="shrink-0 border-t border-(--im-hairline) px-2.5 py-2.5 select-none"
    >
      <div className="space-y-2.5 rounded-xl border border-border/80 bg-card p-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="flex size-5 shrink-0 items-center justify-center rounded-md bg-accent text-primary"
            >
              <Sparkles className="size-3" />
            </span>
            <span className="truncate text-xs font-semibold text-foreground">{title}</span>
            <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
              {progress.completedCount}/{progress.totalCount}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              data-slot="im-onboarding-checklist-collapse"
              aria-label={t(
                'imShell.onboarding.checklist.collapseAria',
                'Collapse getting started checklist'
              )}
              onClick={onToggleCollapsed}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <ChevronDown aria-hidden="true" className="size-3.5" />
            </button>
            <button
              type="button"
              data-slot="im-onboarding-checklist-dismiss"
              aria-label={t(
                'imShell.onboarding.checklist.dismissAria',
                'Dismiss getting started checklist'
              )}
              onClick={onDismiss}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>

        <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>

        {progress.allCompleted ? (
          <div data-slot="im-onboarding-checklist-done" className="space-y-2 pt-0.5">
            <div className="space-y-1 rounded-lg bg-accent/55 px-2.5 py-2">
              <p className="text-xs font-semibold text-foreground">
                {t('imShell.onboarding.checklist.doneHeading', "You're ready to collaborate!")}
              </p>
              <p className="text-2xs leading-relaxed text-muted-foreground">
                {signedIn
                  ? t(
                      'imShell.onboarding.checklist.doneBodySignedIn',
                      'You can replay the quick tour anytime from Help in the bottom-left corner.'
                    )
                  : t(
                      'imShell.onboarding.checklist.doneBodyGuest',
                      'Sign in to unlock external assistants, friends, and cloud collab groups.'
                    )}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {!signedIn ? (
                <Button
                  type="button"
                  size="xs"
                  data-slot="im-onboarding-checklist-signin"
                  onClick={onSignIn}
                  className="flex-1"
                >
                  {t('imShell.onboarding.checklist.signInAction', 'Sign in')}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-slot="im-onboarding-checklist-hide"
                onClick={onDismiss}
                className={signedIn ? 'w-full' : undefined}
              >
                {t('imShell.onboarding.checklist.dismissDoneAction', 'Hide')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                data-slot={`im-onboarding-checklist-item-${item.id}`}
                data-done={item.done ? 'true' : 'false'}
                onClick={item.onClick}
                className={cn(
                  'group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-[transform,background-color] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                  item.done ? 'hover:bg-accent/40' : 'hover:bg-accent/70'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors motion-reduce:transition-none',
                    item.done
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background'
                  )}
                >
                  {item.done ? <Check className="size-2.5 stroke-[3]" /> : null}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate text-xs',
                    item.done ? 'text-muted-foreground line-through' : 'font-medium text-foreground'
                  )}
                >
                  {item.label}
                </span>
                {!item.done ? (
                  <ChevronRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                  />
                ) : null}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
