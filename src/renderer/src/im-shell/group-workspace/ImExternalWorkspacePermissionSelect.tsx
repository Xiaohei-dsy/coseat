import React, { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { botErrorText } from '@/components/bots/bot-presentation'
import { useTranslate } from '@/i18n/use-translate'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import {
  RemoteWorkspaceAccessLevelSchema,
  type RemoteWorkspaceAccessLevel
} from '../../../../shared/external-agents/remote-workspace-types'

export function useGroupExternalWorkspacePermissions(groupId: string | null): {
  permissions: Record<string, RemoteWorkspaceAccessLevel>
  savingAgentId: string | null
  setPermission: (externalAgentId: string, level: RemoteWorkspaceAccessLevel) => Promise<void>
} {
  const [permissions, setPermissions] = useState<Record<string, RemoteWorkspaceAccessLevel>>({})
  const [savingAgentId, setSavingAgentId] = useState<string | null>(null)

  useEffect(() => {
    if (!groupId) {
      setPermissions({})
      return
    }
    let cancelled = false
    void callRuntimeRpc<{ permissions: Record<string, RemoteWorkspaceAccessLevel> }>(
      ownBotHost().target,
      'bots.external.workspace.getPermissions',
      { groupId }
    )
      .then((res) => {
        if (!cancelled) {
          setPermissions(res.permissions ?? {})
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [groupId])

  const setPermission = async (
    externalAgentId: string,
    accessLevel: RemoteWorkspaceAccessLevel
  ) => {
    if (!groupId) {
      return
    }
    setSavingAgentId(externalAgentId)
    try {
      await callRuntimeRpc(ownBotHost().target, 'bots.external.workspace.setPermission', {
        groupId,
        externalAgentId,
        accessLevel
      })
      setPermissions((prev) => {
        const next = { ...prev }
        if (accessLevel === 'none') {
          delete next[externalAgentId]
        } else {
          next[externalAgentId] = accessLevel
        }
        return next
      })
    } catch (error) {
      toast.error(botErrorText(error))
    } finally {
      setSavingAgentId(null)
    }
  }

  return { permissions, savingAgentId, setPermission }
}

export function ImExternalWorkspacePermissionControl({
  agentName,
  value,
  disabled,
  onChange
}: {
  agentName: string
  value: RemoteWorkspaceAccessLevel
  disabled?: boolean
  onChange: (next: RemoteWorkspaceAccessLevel) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [confirmDirect, setConfirmDirect] = useState(false)

  const handleSelect = (next: RemoteWorkspaceAccessLevel) => {
    if (next === 'direct' && value !== 'direct') {
      setConfirmDirect(true)
      return
    }
    setConfirmDirect(false)
    onChange(next)
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <select
        aria-label={t('imShell.remoteWorkspace.permissionAria', 'Workspace access for {{name}}', {
          name: agentName
        })}
        value={confirmDirect ? 'direct' : value}
        disabled={disabled}
        onChange={(event) => {
          const parsed = RemoteWorkspaceAccessLevelSchema.safeParse(event.target.value)
          if (parsed.success) {
            handleSelect(parsed.data)
          }
        }}
        className="h-6 rounded-md border border-border bg-background px-1.5 text-2xs font-medium text-foreground transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <option value="none">{t('imShell.remoteWorkspace.levelNone', 'No access')}</option>
        <option value="readonly">{t('imShell.remoteWorkspace.levelReadonly', 'Read-only')}</option>
        <option value="propose">{t('imShell.remoteWorkspace.levelPropose', 'Propose')}</option>
        <option value="direct">{t('imShell.remoteWorkspace.levelDirect', 'Direct edit')}</option>
      </select>

      {confirmDirect ? (
        <div className="w-52 rounded-md border border-chat-warning/35 bg-chat-warning/10 p-2 text-2xs text-foreground">
          <div className="flex items-start gap-1.5">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-chat-warning" />
            <p className="leading-snug text-muted-foreground">
              {t(
                'imShell.remoteWorkspace.directWarning',
                'Direct edit lets this remote assistant modify project files without approval (active turn only, undo supported).'
              )}
            </p>
          </div>
          <div className="mt-2 flex justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost-muted"
              size="xs"
              onClick={() => setConfirmDirect(false)}
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              variant="default"
              size="xs"
              disabled={disabled}
              onClick={() => {
                setConfirmDirect(false)
                onChange('direct')
              }}
            >
              {t('imShell.remoteWorkspace.confirmDirect', 'Enable')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
