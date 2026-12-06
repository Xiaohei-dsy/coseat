import React from 'react'
import { X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { BotGroupMessageReplyTo } from '../../../../shared/bots/bot-group'

export function ImComposerQuoteBar({
  replyTo,
  onClear
}: {
  replyTo: BotGroupMessageReplyTo
  onClear: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="mx-auto flex w-full max-w-[var(--chat-column-max-width,48rem)] items-center justify-between gap-2 px-4 pt-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border/75 bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
        <span className="h-3.5 w-0.5 shrink-0 rounded-full bg-primary/70" aria-hidden="true" />
        <span className="min-w-0 truncate">
          <span className="font-medium text-foreground">
            {t('imShell.reply.quotingPrefix', 'Replying to {{name}}', { name: replyTo.authorName })}
            :
          </span>{' '}
          {replyTo.excerpt}
        </span>
      </div>
      <button
        type="button"
        onClick={onClear}
        aria-label={t('imShell.reply.clearQuote', 'Cancel reply quote')}
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}
