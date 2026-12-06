import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, Mail, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type { ImAuthorContactConfig } from './im-help-links'

type CopyableField = 'email' | 'wechat'

async function writeToClipboard(value: string): Promise<void> {
  if (typeof window !== 'undefined' && window.api?.ui?.writeClipboardText) {
    await window.api.ui.writeClipboardText(value)
    return
  }
  await navigator.clipboard.writeText(value)
}

export function ImAuthorContactDialog({
  open,
  onOpenChange,
  contact
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  contact: ImAuthorContactConfig
}): React.JSX.Element {
  const t = useTranslate()
  const [copiedField, setCopiedField] = useState<CopyableField | null>(null)
  const copyResetTimerRef = useRef<number | null>(null)

  const email = contact.email?.trim() || null
  const wechatQrSrc = contact.wechatQrSrc?.trim() || null
  const wechatId = contact.wechatId?.trim() || null

  useEffect(() => {
    if (!open) {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current)
        copyResetTimerRef.current = null
      }
      setCopiedField(null)
    }
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current)
        copyResetTimerRef.current = null
      }
    }
  }, [open])

  const handleCopy = (field: CopyableField, value: string): void => {
    void writeToClipboard(value)
      .then(() => {
        if (copyResetTimerRef.current !== null) {
          window.clearTimeout(copyResetTimerRef.current)
        }
        setCopiedField(field)
        toast.success(
          field === 'email'
            ? t('imShell.helpContact.emailCopied', 'Email address copied')
            : t('imShell.helpContact.wechatIdCopied', 'WeChat ID copied')
        )
        copyResetTimerRef.current = window.setTimeout(() => {
          setCopiedField(null)
          copyResetTimerRef.current = null
        }, 1800)
      })
      .catch(() => {
        toast.error(t('imShell.helpContact.copyFailed', 'Could not copy to clipboard'))
      })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="compact"
        density="compact"
        showCloseButton
        data-im-portal="true"
        data-slot="im-author-contact-dialog"
        className="sm:max-w-[360px]"
      >
        <DialogHeader>
          <DialogTitle>
            <span className="flex items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <MessageCircle aria-hidden="true" className="size-3.5" />
              </span>
              <span>{t('imShell.helpContact.title', 'Contact Author')}</span>
            </span>
          </DialogTitle>
          <DialogDescription>
            {t(
              'imShell.helpContact.subtitle',
              'Feedback, product ideas, or collaboration inquiries are always welcome.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {wechatQrSrc ? (
            <div
              data-slot="im-author-contact-wechat-qr"
              className="flex flex-col items-center rounded-xl border border-border/70 bg-muted/35 px-3.5 py-3.5 text-center"
            >
              {/* Fixed white quiet-zone container keeps QR scannable across light and dark themes. */}
              <div className="rounded-xl bg-white p-2 shadow-2xs ring-1 ring-black/10">
                <img
                  src={wechatQrSrc}
                  alt={t('imShell.helpContact.wechatQrAlt', 'Author WeChat QR code')}
                  draggable={false}
                  className="block max-h-[240px] w-auto max-w-full rounded-lg object-contain select-none"
                />
              </div>

              {wechatId ? (
                <div className="mt-2.5 inline-flex max-w-full items-center gap-1.5">
                  <span className="text-2xs text-muted-foreground">
                    {t('imShell.helpContact.wechatLabel', 'WeChat')}
                  </span>
                  <code className="truncate font-mono text-xs font-medium text-foreground select-text">
                    {wechatId}
                  </code>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs-compact"
                    data-slot="im-author-contact-copy-wechat"
                    onClick={() => handleCopy('wechat', wechatId)}
                    className="shrink-0"
                  >
                    {copiedField === 'wechat' ? (
                      <>
                        <Check aria-hidden="true" className="size-3 text-status-success" />
                        <span>{t('imShell.helpContact.copied', 'Copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="size-3" />
                        <span>{t('imShell.helpContact.copy', 'Copy')}</span>
                      </>
                    )}
                  </Button>
                </div>
              ) : null}

              <p className="mt-2 text-2xs leading-relaxed text-muted-foreground">
                {t(
                  'imShell.helpContact.wechatQrHint',
                  'Scan with WeChat to connect (mention Coseat)'
                )}
              </p>
            </div>
          ) : wechatId ? (
            <div
              data-slot="im-author-contact-wechat-row"
              className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/35 px-3 py-2.5"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/85 text-muted-foreground ring-1 ring-border/50">
                <MessageCircle aria-hidden="true" className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-2xs text-muted-foreground">
                  {t('imShell.helpContact.wechatLabel', 'WeChat')}
                </div>
                <div className="truncate font-mono text-xs font-medium text-foreground select-text">
                  {wechatId}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-slot="im-author-contact-copy-wechat"
                onClick={() => handleCopy('wechat', wechatId)}
                className="shrink-0"
              >
                {copiedField === 'wechat' ? (
                  <>
                    <Check aria-hidden="true" className="size-3 text-status-success" />
                    <span>{t('imShell.helpContact.copied', 'Copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" className="size-3" />
                    <span>{t('imShell.helpContact.copy', 'Copy')}</span>
                  </>
                )}
              </Button>
            </div>
          ) : null}

          {email ? (
            <div
              data-slot="im-author-contact-email"
              className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/35 px-3 py-2.5"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/85 text-muted-foreground ring-1 ring-border/50">
                <Mail aria-hidden="true" className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-2xs text-muted-foreground">
                  {t('imShell.helpContact.emailLabel', 'Email')}
                </div>
                <div className="truncate font-mono text-xs font-medium text-foreground select-text">
                  {email}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-slot="im-author-contact-copy-email"
                onClick={() => handleCopy('email', email)}
                className="shrink-0"
              >
                {copiedField === 'email' ? (
                  <>
                    <Check aria-hidden="true" className="size-3 text-status-success" />
                    <span>{t('imShell.helpContact.copied', 'Copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" className="size-3" />
                    <span>{t('imShell.helpContact.copy', 'Copy')}</span>
                  </>
                )}
              </Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
