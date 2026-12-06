import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { botErrorText } from '@/components/bots/bot-presentation'
import type { Translate } from '@/i18n/use-translate'
import { refreshBotHostGroups } from '@/lib/bot-group-list'
import { callBotGroupRpc } from '@/lib/bot-group-rpc'
import type { BotGroup, BotGroupMember } from '../../../../shared/bots/bot-group'
import { useImShellStore } from '../store/use-im-shell-store'

export type ImGroupThreadRoom = {
  roomId: string
  threadId: string | null
  isMain: boolean
  title: string | null
  createdAt: number | null
  members: readonly BotGroupMember[]
}

export function resolveEffectiveGroupThreadId(
  group: Pick<BotGroup, 'threads'> | null | undefined,
  selectedThreadId: string | null | undefined
): string | null {
  if (!group || !selectedThreadId) {
    return null
  }
  return group.threads?.some((thread) => thread.id === selectedThreadId) ? selectedThreadId : null
}

export function listGroupThreadRooms(
  group: Pick<BotGroup, 'id' | 'members' | 'threads'>
): ImGroupThreadRoom[] {
  const mainRoom: ImGroupThreadRoom = {
    roomId: group.id,
    threadId: null,
    isMain: true,
    title: null,
    createdAt: null,
    members: group.members
  }
  const childRooms: ImGroupThreadRoom[] = [...(group.threads ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((thread) => ({
      roomId: thread.id,
      threadId: thread.id,
      isMain: false,
      title: thread.title ?? null,
      createdAt: thread.createdAt,
      members: thread.members
    }))
  return [mainRoom, ...childRooms]
}

export function formatGroupThreadTitle(
  room: Pick<ImGroupThreadRoom, 'isMain' | 'title'>,
  t: Translate
): string {
  if (room.isMain) {
    return t('imShell.groupThreads.mainThread', 'Main thread')
  }
  const trimmed = room.title?.trim()
  if (trimmed && trimmed.length > 0) {
    return trimmed
  }
  return t('imShell.groupThreads.newThreadFallback', 'New thread')
}

export function useGroupThreadActions(group: BotGroup): {
  creating: boolean
  createThread: () => Promise<void>
} {
  const setActiveGroupThread = useImShellStore((state) => state.setActiveGroupThread)
  const [creating, setCreating] = useState(false)
  const creatingRef = useRef(false)

  const createThread = useCallback(async () => {
    if (creatingRef.current) {
      return
    }
    creatingRef.current = true
    setCreating(true)
    try {
      const { threadId } = await callBotGroupRpc<{ group: BotGroup; threadId: string }>(
        group,
        'bots.groups.newThread',
        { groupId: group.id }
      )
      await refreshBotHostGroups(group.hostId).catch(() => undefined)
      setActiveGroupThread(group.id, threadId)
    } catch (error) {
      toast.error(botErrorText(error))
    }
    creatingRef.current = false
    setCreating(false)
  }, [group, setActiveGroupThread])

  return { creating, createThread }
}
