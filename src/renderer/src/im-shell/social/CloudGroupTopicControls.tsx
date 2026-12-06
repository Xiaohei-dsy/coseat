import React, { useMemo, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import type {
  CoseatAssistantLiveActivity,
  CoseatPendingAssistantApproval,
  CoseatSocialConversation,
  CoseatSocialTopic
} from '../../../../shared/external-agents/coseat-social-types'
import {
  GroupTopicStrip,
  type GroupTopicTabItem,
  type GroupTopicTabStatus
} from '../GroupTopicStrip'

const MAIN_TOPIC_KEY = 'main'

export function CloudGroupNewTopicButton({
  conversation,
  onCreateTopic,
  align = 'end'
}: {
  conversation: CoseatSocialConversation
  onCreateTopic: (conversationId: string, title: string) => Promise<CoseatSocialTopic>
  align?: 'start' | 'end'
}): React.JSX.Element | null {
  const t = useTranslate()
  const [createOpen, setCreateOpen] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [creating, setCreating] = useState(false)

  if (conversation.status !== 'active') {
    return null
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    if (creating) {
      return
    }
    const trimmed = titleDraft.trim() || t('imShell.social.defaultNewTopicTitle', 'New topic')
    setCreating(true)
    try {
      await onCreateTopic(conversation.id, trimmed)
      setTitleDraft('')
      setCreateOpen(false)
      toast.success(t('imShell.social.topicCreated', 'Topic created'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create topic')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Popover open={createOpen} onOpenChange={setCreateOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="cloud-group-new-topic"
          aria-label={t('imShell.groupThreads.newThread', 'New thread')}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-border/80 bg-card/85 px-2 text-xs font-medium text-foreground shadow-2xs transition-[transform,background-color,border-color] duration-100 ease-out hover:border-border hover:bg-accent/60 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          {creating ? (
            <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
          ) : (
            <Plus className="size-3" />
          )}
          <span className="hidden sm:inline">
            {t('imShell.groupThreads.newShort', 'New thread')}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} sideOffset={6} className="w-64">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-2">
          <div className="text-xs font-medium text-foreground">
            {t('imShell.social.createTopicTitle', 'Create topic')}
          </div>
          <Input
            autoFocus
            value={titleDraft}
            maxLength={80}
            onChange={(e) => setTitleDraft(e.target.value)}
            placeholder={t('imShell.social.topicTitlePlaceholder', 'Topic title…')}
          />
          <div className="flex justify-end gap-1.5">
            <Button type="button" variant="ghost" size="xs" onClick={() => setCreateOpen(false)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="submit" size="xs" disabled={creating}>
              {t('common.create', 'Create')}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}

function resolveTopicLiveStatus(
  topicKey: string,
  activities: readonly CoseatAssistantLiveActivity[],
  approvals: readonly CoseatPendingAssistantApproval[]
): GroupTopicTabStatus {
  const hasApproval = approvals.some((a) => (a.topicId ?? MAIN_TOPIC_KEY) === topicKey)
  if (hasApproval) {
    return 'attention'
  }
  const hasAwaiting = activities.some(
    (a) => (a.topicId ?? MAIN_TOPIC_KEY) === topicKey && a.status === 'awaiting_owner_approval'
  )
  if (hasAwaiting) {
    return 'attention'
  }
  const hasWorking = activities.some(
    (a) => (a.topicId ?? MAIN_TOPIC_KEY) === topicKey && a.status === 'thinking'
  )
  return hasWorking ? 'working' : 'idle'
}

export function CloudGroupTopicStrip({
  conversation,
  activeTopicId,
  liveActivities,
  pendingApprovals,
  onSelectTopic,
  onCreateTopic
}: {
  conversation: CoseatSocialConversation
  activeTopicId: string | null
  liveActivities: readonly CoseatAssistantLiveActivity[]
  pendingApprovals: readonly CoseatPendingAssistantApproval[]
  onSelectTopic: (topicId: string | null) => void
  onCreateTopic: (conversationId: string, title: string) => Promise<CoseatSocialTopic>
}): React.JSX.Element | null {
  const t = useTranslate()

  const items = useMemo<GroupTopicTabItem[]>(() => {
    const topics = conversation.topics ?? []
    const unreadMap = conversation.unreadByTopic ?? {}
    const mentionMap = conversation.mentionByTopic ?? {}
    const mainItem: GroupTopicTabItem = {
      id: null,
      title: t('imShell.groupThreads.mainRoom', 'Main thread'),
      isMain: true,
      unreadCount: unreadMap[MAIN_TOPIC_KEY] ?? 0,
      hasMention: Boolean(mentionMap[MAIN_TOPIC_KEY]),
      status: resolveTopicLiveStatus(MAIN_TOPIC_KEY, liveActivities, pendingApprovals),
      subtitle: t('imShell.groupThreads.mainRoomSubtitle', 'Default main room')
    }
    const subItems: GroupTopicTabItem[] = topics.map((topic) => {
      const ts = Date.parse(topic.lastMessageAt ?? topic.createdAt)
      return {
        id: topic.id,
        title: topic.title,
        isMain: false,
        unreadCount: unreadMap[topic.id] ?? 0,
        hasMention: Boolean(mentionMap[topic.id]),
        status: resolveTopicLiveStatus(topic.id, liveActivities, pendingApprovals),
        subtitle: ts ? formatShortTimeAgo(ts) : undefined
      }
    })
    return [mainItem, ...subItems]
  }, [
    conversation.mentionByTopic,
    conversation.topics,
    conversation.unreadByTopic,
    liveActivities,
    pendingApprovals,
    t
  ])

  return (
    <GroupTopicStrip
      items={items}
      activeId={activeTopicId}
      onSelect={onSelectTopic}
      dataSlot="cloud-group-topic-strip"
      newTopicAction={
        <CloudGroupNewTopicButton
          conversation={conversation}
          onCreateTopic={onCreateTopic}
          align="end"
        />
      }
    />
  )
}
