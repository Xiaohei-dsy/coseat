import React, { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { BOT_NAME_MAX_LENGTH, BotNameSchema } from '../../../../shared/bot-types'
import {
  EXTERNAL_AGENT_ROLE_MAX_LENGTH,
  type ExternalAgentRecord
} from '../../../../shared/external-agents/external-agent-types'
import { updateExternalAgentProfile } from './use-external-bots'

export function ExternalAgentProfileEditor({
  agent,
  open,
  onOpenChange,
  onSaved
}: {
  agent: ExternalAgentRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (agent: ExternalAgentRecord) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open && agent) {
      setName(agent.name)
      setRole(agent.description ?? '')
    }
  }, [agent, open])

  const parsedName = BotNameSchema.safeParse(name)
  const nameInvalid = name.length > 0 && !parsedName.success
  const roleTooLong = role.trim().length > EXTERNAL_AGENT_ROLE_MAX_LENGTH
  const canSave = Boolean(agent) && parsedName.success && !roleTooLong && !saving

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!agent || !parsedName.success || roleTooLong) {
      return
    }
    setSaving(true)
    try {
      const updated = await updateExternalAgentProfile({
        agentId: agent.id,
        name: parsedName.data,
        role: role.trim() || null
      })
      toast.success(t('imShell.external.profileSaved', 'Assistant profile updated'))
      onSaved?.(updated)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    setSaving(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {t('imShell.external.editProfileTitle', 'Edit assistant profile')}
            </DialogTitle>
            <DialogDescription>
              {t(
                'imShell.external.editProfileDescription',
                'Update the display name and workspace role for this external assistant. Renaming syncs across all groups.'
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="external-agent-profile-name"
                className="text-xs font-medium text-foreground"
              >
                {t('imShell.external.profileNameLabel', 'Display name')}
              </label>
              <Input
                id="external-agent-profile-name"
                value={name}
                maxLength={BOT_NAME_MAX_LENGTH}
                onChange={(event) => setName(event.target.value)}
                placeholder={t(
                  'imShell.external.namePlaceholder',
                  'Optional assistant display name (e.g. Research Muse)'
                )}
                aria-invalid={nameInvalid}
                density="compact"
                surface="background"
              />
              {nameInvalid ? (
                <p className="text-2xs text-destructive">
                  {t(
                    'imShell.external.invalidName',
                    'Enter a valid name (1–64 characters, no control characters).'
                  )}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="external-agent-profile-role"
                  className="text-xs font-medium text-foreground"
                >
                  {t('imShell.external.profileRoleLabel', 'Identity & responsibilities')}
                </label>
                <span className="text-2xs text-muted-foreground">
                  {role.length} / {EXTERNAL_AGENT_ROLE_MAX_LENGTH}
                </span>
              </div>
              <Textarea
                id="external-agent-profile-role"
                value={role}
                maxLength={EXTERNAL_AGENT_ROLE_MAX_LENGTH}
                rows={5}
                onChange={(event) => setRole(event.target.value)}
                placeholder={t(
                  'imShell.external.profileRolePlaceholder',
                  'Describe who this assistant is and what it is responsible for in this workspace (e.g. Backend architect focused on code review and performance)…'
                )}
                aria-invalid={roleTooLong}
              />
              <p className="text-2xs text-muted-foreground">
                {t(
                  'imShell.external.profileRoleHint',
                  'Sent with every group ask as your workspace role. External assistants cannot overwrite it.'
                )}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              {t('imShell.external.cancelDisconnect', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={!canSave}>
              {saving ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : null}
              {t('imShell.external.saveProfile', 'Save changes')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
