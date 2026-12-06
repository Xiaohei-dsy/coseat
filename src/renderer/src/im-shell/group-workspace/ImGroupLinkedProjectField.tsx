import React from 'react'
import { FolderOpen, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

export function ImGroupLinkedProjectField({
  value,
  onChange
}: {
  value: string | null
  onChange: (next: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()

  const handlePick = async () => {
    const picked = await window.api.shell.pickDirectory({ defaultPath: value ?? undefined })
    if (picked) {
      onChange(picked)
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-2xs font-medium text-muted-foreground">
        <span>
          {t('imShell.groupWorkspace.optionalLinkedProject', 'Linked project folder (optional)')}
        </span>
        {value ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-0.5 text-2xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="size-3" />
            {t('imShell.groupWorkspace.clearProject', 'Clear')}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => void handlePick()}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.99] motion-reduce:transform-none',
          value
            ? 'border-foreground/30 bg-accent/50'
            : 'border-border/70 bg-background hover:bg-muted/40'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <FolderOpen className="size-3.5 shrink-0 text-muted-foreground" />
          <span
            className={cn(
              'truncate text-xs',
              value ? 'font-mono text-foreground' : 'text-muted-foreground'
            )}
            title={value ?? undefined}
          >
            {value ??
              t(
                'imShell.groupWorkspace.pickProjectPlaceholder',
                'Choose a local folder or repository…'
              )}
          </span>
        </span>
      </button>
    </div>
  )
}
