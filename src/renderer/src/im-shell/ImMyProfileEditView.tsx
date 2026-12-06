import React, { useId, useRef, useState } from 'react'
import { ArrowLeft, Camera, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import {
  COSEAT_HANDLE_REGEX,
  MAX_COSEAT_DISPLAY_NAME_LENGTH,
  type CoseatCloudUser
} from '../../../shared/external-agents/coseat-cloud-auth-types'
import { updateCloudProfile } from './external-bots/use-external-bots'
import { resizeAvatarFileToDataUrl } from './ImMyProfileQrView'
import { ImUserAvatar } from './ImUserAvatar'

export function ImMyProfileEditView({
  user,
  onBack
}: {
  user: CoseatCloudUser
  onBack: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const nicknameInputId = useId()
  const handleInputId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [draftName, setDraftName] = useState(user.displayName)
  const [draftHandle, setDraftHandle] = useState(user.handle)
  const [draftAvatar, setDraftAvatar] = useState<string | null>(user.avatarUrl)
  const [savingProfile, setSavingProfile] = useState(false)
  const [handleError, setHandleError] = useState<string | null>(null)

  const handleAvatarPicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }
    try {
      const dataUrl = await resizeAvatarFileToDataUrl(file)
      setDraftAvatar(dataUrl)
    } catch {
      toast.error(t('imShell.profile.avatarUploadFailed', 'Could not read that image'))
    }
  }

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (savingProfile) {
      return
    }
    const trimmedName = draftName.trim()
    const trimmedHandle = draftHandle.trim()
    if (!trimmedName) {
      toast.error(t('imShell.profile.nicknameRequired', 'Please enter a nickname'))
      return
    }
    if (trimmedHandle && !COSEAT_HANDLE_REGEX.test(trimmedHandle)) {
      setHandleError(
        t(
          'imShell.profile.handleFormatError',
          'Use 3–24 letters, numbers, _ or -, starting with a letter or number.'
        )
      )
      return
    }

    const patch: {
      displayName?: string
      handle?: string
      avatarUrl?: string | null
    } = {}
    if (trimmedName !== user.displayName) {
      patch.displayName = trimmedName
    }
    if (trimmedHandle && trimmedHandle !== user.handle) {
      patch.handle = trimmedHandle
    }
    if (draftAvatar !== user.avatarUrl) {
      patch.avatarUrl = draftAvatar
    }

    if (Object.keys(patch).length === 0) {
      onBack()
      return
    }

    setHandleError(null)
    setSavingProfile(true)
    try {
      await updateCloudProfile(patch)
      toast.success(t('imShell.profile.savedToast', 'Profile updated'))
      onBack()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (message.includes('HANDLE_TAKEN')) {
        setHandleError(t('imShell.profile.handleTakenError', 'This Coseat ID is already taken.'))
      } else {
        toast.error(message)
      }
    }
    setSavingProfile(false)
  }

  return (
    <form onSubmit={(event) => void handleSaveProfile(event)} className="p-3.5 space-y-3.5">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          disabled={savingProfile}
          aria-label={t('imShell.profile.back', 'Back')}
          onClick={onBack}
        >
          <ArrowLeft className="size-3.5" />
        </Button>
        <span className="text-xs font-semibold text-foreground">
          {t('imShell.profile.editTitle', 'Edit profile')}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={savingProfile}
          aria-label={t('imShell.profile.changeAvatar', 'Change avatar')}
          onClick={() => fileInputRef.current?.click()}
          className="group relative shrink-0 rounded-xl transition-[transform] duration-100 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          <ImUserAvatar
            displayName={draftName || user.displayName}
            avatarUrl={draftAvatar}
            size="lg"
          />
          <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-foreground/45 opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none">
            <Camera aria-hidden="true" className="size-4 text-background" />
          </span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => void handleAvatarPicked(event)}
        />
        <div className="flex flex-col gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={savingProfile}
            onClick={() => fileInputRef.current?.click()}
          >
            {t('imShell.profile.changeAvatar', 'Change avatar')}
          </Button>
          {draftAvatar ? (
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              disabled={savingProfile}
              onClick={() => setDraftAvatar(null)}
            >
              {t('imShell.profile.removeAvatar', 'Remove avatar')}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={nicknameInputId} className="text-2xs font-medium text-muted-foreground">
          {t('imShell.profile.nicknameLabel', 'Nickname')}
        </label>
        <Input
          id={nicknameInputId}
          name="im-profile-nickname"
          autoComplete="nickname"
          value={draftName}
          disabled={savingProfile}
          onChange={(event) => setDraftName(event.target.value)}
          placeholder={t('imShell.profile.nicknamePlaceholder', 'Enter your display name')}
          density="compact"
          maxLength={MAX_COSEAT_DISPLAY_NAME_LENGTH}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={handleInputId} className="text-2xs font-medium text-muted-foreground">
          {t('imShell.profile.handleLabel', 'Coseat ID')}
        </label>
        <Input
          id={handleInputId}
          name="im-profile-handle"
          autoComplete="username"
          value={draftHandle}
          disabled={savingProfile}
          aria-invalid={handleError ? true : undefined}
          onChange={(event) => {
            setDraftHandle(event.target.value)
            if (handleError) {
              setHandleError(null)
            }
          }}
          placeholder={t('imShell.profile.handlePlaceholder', 'e.g. alex_dev')}
          density="compact"
          variant="code"
          maxLength={24}
        />
        {handleError ? (
          <p className="text-2xs leading-snug text-destructive">{handleError}</p>
        ) : (
          <p className="text-2xs leading-snug text-muted-foreground">
            {t(
              'imShell.profile.handleHint',
              '3–24 letters, numbers, _ or -. Used to find and add friends.'
            )}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-1.5 pt-0.5">
        <Button type="button" variant="ghost" size="xs" disabled={savingProfile} onClick={onBack}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" size="xs" disabled={savingProfile || !draftName.trim()}>
          {savingProfile ? (
            <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
          ) : null}
          {t('imShell.groups.save', 'Save')}
        </Button>
      </div>
    </form>
  )
}
