import React from 'react'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/class-names'

export function ImSettingsCard({
  title,
  description,
  headerAction,
  children,
  className
}: {
  title?: string
  description?: string
  headerAction?: React.ReactNode
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-2xl border border-border/75 bg-card/90 shadow-2xs',
        className
      )}
    >
      {title || description || headerAction ? (
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-sm font-semibold leading-tight tracking-[-0.01em] text-foreground">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
        </div>
      ) : null}
      <div className="divide-y divide-border/55">{children}</div>
    </section>
  )
}

export function ImSettingsRow({
  label,
  description,
  control,
  className
}: {
  label: string
  description?: string
  control: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div className={cn('flex items-center justify-between gap-4 px-4 py-3', className)}>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium leading-snug text-foreground">{label}</div>
        {description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  )
}

export function ImSettingsSwitchRow({
  label,
  description,
  checked,
  disabled,
  onCheckedChange
}: {
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}): React.JSX.Element {
  return (
    <ImSettingsRow
      label={label}
      description={description}
      control={
        <Switch
          aria-label={label}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
        />
      }
    />
  )
}
