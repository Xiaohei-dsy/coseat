import React, { useState } from 'react'
import {
  Check,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  MessagesSquare,
  Pencil,
  Trash2,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import type {
  CoseatSocialConversation,
  CoseatSocialTopic
} from '../../../../shared/external-agents/coseat-social-types'

export function CloudGroupTopicsPanel({
  conversation,
  meId,
  activeTopicId,
  onSelectTopic,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic
}: {
  conversation: CoseatSocialConversation
  meId: string | null
  activeTopicId: string | null
  onSelectTopic: (topicId: string | null) => void
  onCreateTopic: (conversationId: string, title: string) => Promise<CoseatSocialTopic>
  onRenameTopic: (
    conversationId: string,
    topicId: string,
    title: string
  ) => Promise<CoseatSocialTopic>
  onDeleteTopic: (conversationId: string, topicId: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')

  const topics = conversation.topics ?? []
  const unreadByTopic = conversation.unreadByTopic ?? {}
  const mentionByTopic = conversation.mentionByTopic ?? {}
  const mainUnread = unreadByTopic.main ?? 0
  const isOwner = Boolean(meId && conversation.ownerUserId === meId)
  const isActive = conversation.status === 'active'
  const totalCount = 1 + topics.length

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!isActive || creating) {
      return
    }
    const trimmed = newTitle.trim() || t('imShell.social.defaultNewTopicTitle', 'New topic')
    setCreating(true)
    try {
      await onCreateTopic(conversation.id, trimmed)
      setNewTitle('')
      toast.success(t('imShell.social.topicCreated', 'Topic created'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create topic')
    } finally {
      setCreating(false)
    }
  }

  const handleSaveRename = async (topicId: string) => {
    const trimmed = editTitle.trim()
    if (!trimmed) {
      setEditingTopicId(null)
      return
    }
    try {
      await onRenameTopic(conversation.id, topicId, trimmed)
      setEditingTopicId(null)
      toast.success(t('imShell.social.topicRenamed', 'Topic renamed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to rename topic')
    }
  }

  const handleDelete = async (topic: CoseatSocialTopic) => {
    if (
      !window.confirm(
        t('imShell.social.confirmDeleteTopic', 'Delete topic "{{title}}"?', { title: topic.title })
      )
    ) {
      return
    }
    try {
      await onDeleteTopic(conversation.id, topic.id)
      toast.success(t('imShell.social.topicDeleted', 'Topic deleted'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete topic')
    }
  }

  return (
    <div
      data-slot="cloud-group-topics-panel"
      className="scrollbar-sleek overscroll-contain flex flex-1 flex-col gap-3.5 overflow-y-auto p-3"
    >
      {isActive ? (
        <form onSubmit={(e) => void handleCreate(e)} className="flex items-center gap-1.5">
          <Input
            value={newTitle}
            maxLength={80}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={t('imShell.social.topicTitlePlaceholder', 'Topic title…')}
          />
          <Button type="submit" variant="outline" size="icon-sm" disabled={creating}>
            {creating ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <MessageSquarePlus className="size-3.5" />
            )}
          </Button>
        </form>
      ) : null}

      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('imShell.groupThreads.panelHeading', 'Threads ({{count}})', { count: totalCount })}
          </span>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            data-active={activeTopicId === null ? 'true' : undefined}
            onClick={() => onSelectTopic(null)}
            className={cn(
              'flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-[transform,background-color,border-color] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
              activeTopicId === null
                ? 'border-primary/45 bg-accent/65 shadow-2xs'
                : 'border-border/70 bg-card/70 hover:border-border hover:bg-accent/35'
            )}
          >
            <MessagesSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-foreground">
                  {t('imShell.groupThreads.mainRoom', 'Main thread')}
                </span>
                {mainUnread > 0 ? (
                  <span
                    className={cn(
                      'inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums',
                      mentionByTopic.main
                        ? 'bg-destructive text-destructive-foreground'
                        : 'bg-primary text-primary-foreground'
                    )}
                  >
                    {mentionByTopic.main
                      ? `@${mainUnread > 99 ? '99+' : mainUnread}`
                      : mainUnread > 99
                        ? '99+'
                        : mainUnread}
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 text-2xs text-muted-foreground">
                {t('imShell.groupThreads.mainRoomSubtitle', 'Default main room')}
              </div>
            </div>
          </button>

          {topics.map((topic) => {
            const selected = activeTopicId === topic.id
            const topicUnread = unreadByTopic[topic.id] ?? 0
            const topicMention = Boolean(mentionByTopic[topic.id])
            const canManage = isActive && (isOwner || (meId && topic.createdByUserId === meId))
            const isEditing = editingTopicId === topic.id
            const parsedTs = Date.parse(topic.lastMessageAt ?? topic.createdAt)
            const timeLabel = parsedTs ? formatShortTimeAgo(parsedTs) : ''
            return (
              <div
                key={topic.id}
                className={cn(
                  'rounded-xl border px-2.5 py-2 transition-colors',
                  selected
                    ? 'border-primary/45 bg-accent/65 shadow-2xs'
                    : 'border-border/70 bg-card/70 hover:border-border hover:bg-accent/35'
                )}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1">
                    <Input
                      autoFocus
                      value={editTitle}
                      maxLength={80}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void handleSaveRename(topic.id)
                        } else if (e.key === 'Escape') {
                          setEditingTopicId(null)
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void handleSaveRename(topic.id)}
                    >
                      <Check className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="icon-xs"
                      onClick={() => setEditingTopicId(null)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTopic(topic.id)}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-foreground">
                            {topic.title}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {topicUnread > 0 ? (
                              <span
                                className={cn(
                                  'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums',
                                  topicMention
                                    ? 'bg-destructive text-destructive-foreground'
                                    : 'bg-primary text-primary-foreground'
                                )}
                              >
                                {topicMention
                                  ? `@${topicUnread > 99 ? '99+' : topicUnread}`
                                  : topicUnread > 99
                                    ? '99+'
                                    : topicUnread}
                              </span>
                            ) : null}
                            <span className="text-2xs tabular-nums text-muted-foreground">
                              {timeLabel}
                            </span>
                          </div>
                        </div>
                        <div className="mt-0.5 text-2xs text-muted-foreground">
                          {t('imShell.social.topicMessageCount', '{{count}} messages', {
                            count: topic.messageCount
                          })}
                        </div>
                      </div>
                    </button>
                    {canManage ? (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost-muted"
                          size="icon-xs"
                          aria-label={t('common.rename', 'Rename')}
                          onClick={() => {
                            setEditingTopicId(topic.id)
                            setEditTitle(topic.title)
                          }}
                        >
                          <Pencil className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost-muted"
                          size="icon-xs"
                          aria-label={t('common.delete', 'Delete')}
                          onClick={() => void handleDelete(topic)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {topics.length === 0 ? (
          <p className="px-1 pt-1 text-2xs leading-relaxed text-muted-foreground">
            {t(
              'imShell.social.topicsEmptyHint',
              'Create a sub-topic to keep separate discussions and assistant contexts organized.'
            )}
          </p>
        ) : null}
      </section>
    </div>
  )
}
