import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isMac } from '@/app-shell/chrome/app-window-chrome'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ImOnboardingTourStepSpec } from './im-onboarding-state'
import {
  buildCutoutClipPath,
  computePopoverPosition,
  findVisibleTargetElement,
  getTourStepCopy,
  measureSpotlightRect,
  POPOVER_WIDTH,
  VIEWPORT_MARGIN,
  type SpotlightRect
} from './im-onboarding-tour-geometry'

export function ImOnboardingTourOverlay({
  open,
  steps,
  stepIndex,
  onStepChange,
  onFinish,
  onSignIn
}: {
  open: boolean
  steps: readonly ImOnboardingTourStepSpec[]
  stepIndex: number
  onStepChange: (nextIndex: number) => void
  onFinish: (status: 'completed' | 'skipped') => void
  onSignIn: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null)
  const [popoverHeight, setPopoverHeight] = useState(196)

  const safeIndex = steps.length > 0 ? Math.min(Math.max(0, stepIndex), steps.length - 1) : 0
  const currentStep = steps[safeIndex] ?? null
  const isFirst = safeIndex === 0
  const isLast = safeIndex === steps.length - 1
  const devShortcutLabel = isMac ? '⌘⇧D' : 'Ctrl+Shift+D'

  const measureCurrentStep = useCallback(
    (allowScrollIntoView: boolean) => {
      if (!open || !currentStep) {
        return
      }
      const element = findVisibleTargetElement(currentStep.selectors)
      if (!element) {
        const nextVisible = steps.findIndex(
          (candidate, index) =>
            index > safeIndex && findVisibleTargetElement(candidate.selectors) !== null
        )
        if (nextVisible !== -1) {
          onStepChange(nextVisible)
        } else {
          const prevVisible = steps.findIndex(
            (candidate, index) =>
              index < safeIndex && findVisibleTargetElement(candidate.selectors) !== null
          )
          if (prevVisible !== -1) {
            onStepChange(prevVisible)
          } else {
            onFinish('skipped')
          }
        }
        return
      }
      if (allowScrollIntoView && typeof element.scrollIntoView === 'function') {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      setTargetRect(measureSpotlightRect(element, currentStep))
    },
    [currentStep, onFinish, onStepChange, open, safeIndex, steps]
  )

  useLayoutEffect(() => {
    if (!open || !currentStep) {
      setTargetRect(null)
      return
    }
    const rafId = window.requestAnimationFrame(() => {
      measureCurrentStep(true)
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [currentStep, measureCurrentStep, open])

  useEffect(() => {
    if (!open || !currentStep) {
      return
    }
    const handleRelayout = () => measureCurrentStep(false)
    window.addEventListener('resize', handleRelayout)
    window.addEventListener('scroll', handleRelayout, true)
    return () => {
      window.removeEventListener('resize', handleRelayout)
      window.removeEventListener('scroll', handleRelayout, true)
    }
  }, [currentStep, measureCurrentStep, open])

  useLayoutEffect(() => {
    if (!open || !popoverRef.current) {
      return
    }
    const measured = Math.round(popoverRef.current.getBoundingClientRect().height)
    if (measured > 0 && measured !== popoverHeight) {
      setPopoverHeight(measured)
    }
  }, [currentStep, open, popoverHeight, targetRect])

  useEffect(() => {
    if (!open || !currentStep) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) {
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onFinish('skipped')
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        event.stopPropagation()
        if (isLast) {
          onFinish('completed')
        } else {
          onStepChange(safeIndex + 1)
        }
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        event.stopPropagation()
        if (!isFirst) {
          onStepChange(safeIndex - 1)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [currentStep, isFirst, isLast, onFinish, onStepChange, open, safeIndex])

  const popoverPosition = useMemo(() => {
    if (!targetRect || !currentStep) {
      return null
    }
    return computePopoverPosition(targetRect, currentStep, popoverHeight)
  }, [currentStep, popoverHeight, targetRect])

  if (!open || !currentStep || !targetRect || !popoverPosition || typeof document === 'undefined') {
    return null
  }

  const { title, desc } = getTourStepCopy(t, currentStep.id)

  return createPortal(
    <div
      data-slot="im-onboarding-tour-overlay"
      data-im-portal="true"
      data-step-id={currentStep.id}
      role="dialog"
      aria-modal="true"
      aria-label={t('imShell.onboarding.tour.dialogAria', 'Workspace quick tour')}
      className="fixed inset-0 z-[90] select-none"
    >
      <div
        aria-hidden="true"
        style={{ clipPath: buildCutoutClipPath(targetRect) }}
        className="pointer-events-auto fixed inset-0 bg-foreground/45 dark:bg-background/70"
      />

      <div
        aria-hidden="true"
        style={{
          left: targetRect.left,
          top: targetRect.top,
          width: targetRect.width,
          height: targetRect.height
        }}
        className="pointer-events-none fixed rounded-[14px] ring-2 ring-primary/90 shadow-lg transition-[top,left,width,height] duration-200 ease-out motion-reduce:transition-none"
      />

      <div
        ref={popoverRef}
        data-slot="im-onboarding-tour-card"
        style={{
          left: popoverPosition.left,
          top: popoverPosition.top,
          width: `min(${POPOVER_WIDTH}px, calc(100vw - ${VIEWPORT_MARGIN * 2}px))`
        }}
        className="fixed rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl transition-[top,left] duration-200 ease-out motion-reduce:transition-none"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">
            {t('imShell.onboarding.tour.stepCounter', '{{current}} / {{total}}', {
              current: safeIndex + 1,
              total: steps.length
            })}
          </span>
          <button
            type="button"
            data-slot="im-onboarding-tour-skip"
            onClick={() => onFinish('skipped')}
            className="rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
          >
            {t('imShell.onboarding.tour.skip', 'Skip')}
          </button>
        </div>

        <div className="mt-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">{title}</h3>
            {currentStep.id === 'projects' ? (
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-2xs font-medium text-muted-foreground">
                {devShortcutLabel}
              </kbd>
            ) : null}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">{desc}</p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div aria-hidden="true" className="flex items-center gap-1">
            {steps.map((step, index) => (
              <span
                key={step.id}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-150 motion-reduce:transition-none',
                  index === safeIndex ? 'w-4 bg-primary' : 'w-1.5 bg-border'
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {!isFirst ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-slot="im-onboarding-tour-prev"
                onClick={() => onStepChange(safeIndex - 1)}
              >
                {t('imShell.onboarding.tour.prev', 'Back')}
              </Button>
            ) : null}

            {isLast && currentStep.isSignInStep ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-slot="im-onboarding-tour-signin"
                onClick={() => {
                  onFinish('completed')
                  onSignIn()
                }}
              >
                {t('imShell.onboarding.tour.signIn', 'Sign in')}
              </Button>
            ) : null}

            <Button
              type="button"
              size="xs"
              data-slot="im-onboarding-tour-next"
              onClick={() => {
                if (isLast) {
                  onFinish('completed')
                } else {
                  onStepChange(safeIndex + 1)
                }
              }}
            >
              {isLast
                ? t('imShell.onboarding.tour.finish', 'Get started')
                : t('imShell.onboarding.tour.next', 'Next')}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
