import { useCallback, useState } from 'react'
import { botErrorText } from '@/components/bots/bot-presentation'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { GroupWorkspaceFilePreview } from '../../../../shared/external-agents/group-workspace-types'

export function useGroupWorkspaceFileDialog({
  groupId,
  onRefreshScope
}: {
  groupId: string
  onRefreshScope: (scope: 'shared' | 'project') => void
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [doc, setDoc] = useState<GroupWorkspaceFilePreview | null>(null)
  const [scope, setScope] = useState<'shared' | 'project'>('shared')
  const [error, setError] = useState<string | null>(null)

  const openFile = useCallback(
    async (fileScope: 'shared' | 'project', relativePath: string) => {
      setOpen(true)
      setLoading(true)
      setDoc(null)
      setScope(fileScope)
      setError(null)
      try {
        const { preview } = await callRuntimeRpc<{ preview: GroupWorkspaceFilePreview }>(
          ownBotHost().target,
          'bots.groups.workspace.readFile',
          { groupId, scope: fileScope, relativePath }
        )
        setDoc(preview)
      } catch (readError) {
        setError(botErrorText(readError))
      }
      setLoading(false)
    },
    [groupId]
  )

  const saveFile = useCallback(
    async (content: string) => {
      if (!doc) {
        return
      }
      const { preview } = await callRuntimeRpc<{ preview: GroupWorkspaceFilePreview }>(
        ownBotHost().target,
        'bots.groups.workspace.writeFile',
        {
          groupId,
          scope,
          relativePath: doc.relativePath,
          content
        }
      )
      setDoc(preview)
      onRefreshScope(scope)
      return preview
    },
    [doc, groupId, onRefreshScope, scope]
  )

  return { open, setOpen, loading, doc, error, openFile, saveFile }
}
