import React, { useEffect, useState } from 'react'
import { User } from 'lucide-react'
import { cn } from '@/lib/class-names'

type ImUserAvatarSize = 'rail' | 'sm' | 'md' | 'lg'

const SIZE_CLASSES: Record<ImUserAvatarSize, string> = {
  rail: 'size-10 [@media(max-height:520px)]:size-8 rounded-xl text-sm',
  sm: 'size-9 rounded-xl text-xs',
  md: 'size-11 rounded-xl text-sm',
  lg: 'size-14 rounded-xl text-base'
}

function resolveInitial(displayName: string): string {
  const trimmed = displayName.trim()
  if (!trimmed) {
    return ''
  }
  const first = Array.from(trimmed)[0] ?? ''
  return /[a-z]/.test(first) ? first.toUpperCase() : first
}

export function ImUserAvatar({
  displayName,
  avatarUrl,
  signedIn = true,
  size = 'md',
  showOnlineDot = false,
  className
}: {
  displayName: string
  avatarUrl?: string | null
  signedIn?: boolean
  size?: ImUserAvatarSize
  showOnlineDot?: boolean
  className?: string
}): React.JSX.Element {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [avatarUrl])

  const showImage = Boolean(signedIn && avatarUrl && !imgFailed)
  const initial = signedIn ? resolveInitial(displayName) : ''

  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'flex items-center justify-center overflow-hidden font-semibold tracking-tight select-none',
          signedIn
            ? 'bg-secondary text-foreground shadow-xs ring-1 ring-border/70'
            : 'bg-muted/70 text-muted-foreground ring-1 ring-border/60',
          SIZE_CLASSES[size]
        )}
      >
        {showImage && avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="size-full object-cover"
            onError={() => setImgFailed(true)}
          />
        ) : initial ? (
          <span aria-hidden="true">{initial}</span>
        ) : (
          <User
            aria-hidden="true"
            className={cn(
              size === 'rail'
                ? 'size-[18px] [@media(max-height:520px)]:size-4'
                : size === 'lg'
                  ? 'size-6'
                  : 'size-4'
            )}
          />
        )}
      </span>
      {signedIn && showOnlineDot ? (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-status-success ring-2 ring-(--im-rail-surface)"
        />
      ) : null}
    </span>
  )
}
