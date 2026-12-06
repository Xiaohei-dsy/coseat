import React, { useState } from 'react'
import { Flag } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'

export type ReportAbuseTarget = {
  targetType: 'user' | 'group' | 'message'
  targetId: string
  conversationId?: string | null
  label: string
}

type ReportReasonCode = 'spam' | 'harassment' | 'illegal_content' | 'security_abuse' | 'other'

export function ReportAbuseDialog({
  target,
  onOpenChange,
  onSubmit
}: {
  target: ReportAbuseTarget | null
  onOpenChange: (open: boolean) => void
  onSubmit: (input: {
    targetType: 'user' | 'group' | 'message'
    targetId: string
    conversationId?: string | null
    reasonCode: 'spam' | 'harassment' | 'illegal_content' | 'security_abuse' | 'other'
    detail?: string
  }) => Promise<unknown>
}): React.JSX.Element {
  const t = useTranslate()
  const [reasonCode, setReasonCode] = useState<
    'spam' | 'harassment' | 'illegal_content' | 'security_abuse' | 'other'
  >('spam')
  const [detail, setDetail] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleConfirm = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!target) {
      return
    }
    setSubmitting(true)
    try {
      await onSubmit({
        targetType: target.targetType,
        targetId: target.targetId,
        conversationId: target.conversationId ?? null,
        reasonCode,
        detail: detail.trim()
      })
      toast.success(t('imShell.social.reportSubmitted', 'Report submitted for review'))
      setDetail('')
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit report')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleConfirm(e)}>
          <DialogHeader>
            <DialogTitle>
              <span className="flex items-center gap-2">
                <Flag className="size-4 text-destructive" />
                {t('imShell.social.reportTitle', 'Report Abuse')}
              </span>
            </DialogTitle>
            <DialogDescription>
              {target
                ? t('imShell.social.reportTargetDesc', 'Reporting: {{label}}', {
                    label: target.label
                  })
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-foreground">
                {t('imShell.social.reportReasonLabel', 'Reason')}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    ['spam', t('imShell.social.reportReasonSpam', 'Spam or scam')],
                    [
                      'harassment',
                      t('imShell.social.reportReasonHarassment', 'Harassment or abuse')
                    ],
                    [
                      'illegal_content',
                      t('imShell.social.reportReasonIllegal', 'Illegal or harmful content')
                    ],
                    [
                      'security_abuse',
                      t('imShell.social.reportReasonSecurity', 'Prompt injection / security abuse')
                    ],
                    ['other', t('imShell.social.reportReasonOther', 'Other')]
                  ] as const satisfies readonly (readonly [ReportReasonCode, string])[]
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setReasonCode(code)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      reasonCode === code
                        ? 'border-primary bg-primary/8 font-medium text-foreground'
                        : 'border-border/70 bg-background text-muted-foreground hover:bg-muted/50'
                    }`}
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {t('imShell.social.reportDetailLabel', 'Additional details (optional)')}
              </label>
              <textarea
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder={t(
                  'imShell.social.reportDetailPlaceholder',
                  'Describe what happened so moderators can act quickly…'
                )}
                className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="submit" variant="destructive" size="sm" disabled={submitting}>
              {submitting
                ? t('imShell.social.submitting', 'Submitting…')
                : t('imShell.social.submitReport', 'Submit report')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
