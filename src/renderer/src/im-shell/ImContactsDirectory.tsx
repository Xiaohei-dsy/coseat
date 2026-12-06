import React, { useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Users
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type { ExternalAgentRecord } from '../../../shared/external-agents/external-agent-types'
import type { CoseatSocialPeer } from '../../../shared/external-agents/coseat-social-types'
import { ImFriendsContactSection } from './social/ImFriendsContactSection'
import {
  ASSISTANT_DRAG_MIME,
  assistantContactKeyForBot,
  assistantContactKeyForExternal,
  ImContactAssistantRow,
  type ImContactAssistant
} from './ImContactAssistantRow'
import {
  BUILTIN_LOCAL_CONTACT_GROUP_ID,
  BUILTIN_REMOTE_CONTACT_GROUP_ID,
  type ImContactGroup
} from './store/use-im-shell-store'

export { assistantContactKeyForBot, assistantContactKeyForExternal, type ImContactAssistant }

type ContactSection = {
  id: string
  name: string
  isCustom: boolean
  members: ImContactAssistant[]
}

const EMPTY_FRIENDS: readonly CoseatSocialPeer[] = []

export function ImContactsDirectory({
  bots,
  externalAgents,
  friends = EMPTY_FRIENDS,
  pendingFriendRequestCount = 0,
  activeFriendUserId = null,
  contactGroups,
  assistantContactGroupByKey,
  collapsedContactGroupIds,
  activeAssistantKey,
  onToggleCollapse,
  onMoveAssistant,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  onOpenAssistantProfile,
  onOpenAddAssistant,
  onOpenAddFriend,
  onOpenFriendRequests,
  onOpenFriendDm,
  onNewCloudGroup
}: {
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  friends?: readonly CoseatSocialPeer[]
  pendingFriendRequestCount?: number
  activeFriendUserId?: string | null
  contactGroups: readonly ImContactGroup[]
  assistantContactGroupByKey: Readonly<Record<string, string>>
  collapsedContactGroupIds: readonly string[]
  activeAssistantKey: string | null
  onToggleCollapse: (groupId: string) => void
  onMoveAssistant: (assistantKey: string, targetGroupId: string | null) => void
  onCreateGroup: () => void
  onRenameGroup: (group: ImContactGroup) => void
  onDeleteGroup: (groupId: string) => void
  onOpenAssistantProfile: (assistant: ImContactAssistant) => void
  onOpenAddAssistant?: () => void
  onOpenAddFriend?: () => void
  onOpenFriendRequests?: () => void
  onOpenFriendDm?: (userId: string) => void
  onNewCloudGroup?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null)

  const collapsedSet = useMemo(() => new Set(collapsedContactGroupIds), [collapsedContactGroupIds])
  const validCustomIds = useMemo(
    () => new Set(contactGroups.map((group) => group.id)),
    [contactGroups]
  )

  const sections = useMemo<ContactSection[]>(() => {
    const entries: ImContactAssistant[] = [
      ...bots.map<ImContactAssistant>((bot) => ({
        kind: 'bot',
        key: assistantContactKeyForBot(bot),
        bot,
        defaultGroupId:
          bot.hostId === LOCAL_EXECUTION_HOST_ID
            ? BUILTIN_LOCAL_CONTACT_GROUP_ID
            : BUILTIN_REMOTE_CONTACT_GROUP_ID
      })),
      ...externalAgents.map<ImContactAssistant>((agent) => ({
        kind: 'external',
        key: assistantContactKeyForExternal(agent.id),
        agent,
        defaultGroupId: BUILTIN_REMOTE_CONTACT_GROUP_ID
      }))
    ]

    const buckets = new Map<string, ImContactAssistant[]>([
      [BUILTIN_LOCAL_CONTACT_GROUP_ID, []],
      [BUILTIN_REMOTE_CONTACT_GROUP_ID, []]
    ])
    for (const group of contactGroups) {
      buckets.set(group.id, [])
    }

    for (const entry of entries) {
      const assigned = assistantContactGroupByKey[entry.key]
      const targetId = assigned && validCustomIds.has(assigned) ? assigned : entry.defaultGroupId
      buckets.get(targetId)?.push(entry)
    }

    return [
      {
        id: BUILTIN_LOCAL_CONTACT_GROUP_ID,
        name: t('imShell.contacts.localGroup', 'Local Assistants'),
        isCustom: false,
        members: buckets.get(BUILTIN_LOCAL_CONTACT_GROUP_ID) ?? []
      },
      {
        id: BUILTIN_REMOTE_CONTACT_GROUP_ID,
        name: t('imShell.contacts.remoteGroup', 'Remote Assistants'),
        isCustom: false,
        members: buckets.get(BUILTIN_REMOTE_CONTACT_GROUP_ID) ?? []
      },
      ...contactGroups.map<ContactSection>((group) => ({
        id: group.id,
        name: group.name,
        isCustom: true,
        members: buckets.get(group.id) ?? []
      }))
    ]
  }, [assistantContactGroupByKey, bots, contactGroups, externalAgents, t, validCustomIds])

  const totalAssistants = bots.length + externalAgents.length

  const handleDragOver = (event: React.DragEvent, groupId: string) => {
    if (!draggingKey && !event.dataTransfer.types.includes(ASSISTANT_DRAG_MIME)) {
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dragOverGroupId !== groupId) {
      setDragOverGroupId(groupId)
    }
  }

  const handleDrop = (event: React.DragEvent, targetGroupId: string) => {
    event.preventDefault()
    const key = event.dataTransfer.getData(ASSISTANT_DRAG_MIME) || draggingKey
    setDragOverGroupId(null)
    setDraggingKey(null)
    if (key) {
      onMoveAssistant(key, targetGroupId)
    }
  }

  if (
    totalAssistants === 0 &&
    contactGroups.length === 0 &&
    friends.length === 0 &&
    !onOpenAddFriend
  ) {
    return (
      <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-(--im-hairline) bg-muted/30 px-4 py-7 text-center">
        <Users aria-hidden="true" className="size-5 text-muted-foreground" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(
            'imShell.contacts.empty',
            'No assistants connected yet. Add a local or remote assistant to get started.'
          )}
        </p>
        {onOpenAddAssistant ? (
          <Button type="button" variant="outline" size="xs" onClick={onOpenAddAssistant}>
            <Plus aria-hidden="true" className="size-3.5" />
            {t('imShell.rail.connectAssistant', 'Add bot')}
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div data-slot="im-contacts-directory" className="space-y-1.5">
      {onOpenAddFriend ? (
        <ImFriendsContactSection
          friends={friends}
          pendingFriendRequestCount={pendingFriendRequestCount}
          activeFriendUserId={activeFriendUserId}
          onOpenAddFriend={onOpenAddFriend}
          onOpenFriendRequests={onOpenFriendRequests}
          onOpenFriendDm={onOpenFriendDm}
          onNewCloudGroup={onNewCloudGroup}
        />
      ) : null}

      {sections.map((section) => {
        const isCollapsed = collapsedSet.has(section.id)
        const isDropTarget = dragOverGroupId === section.id
        const customGroup = section.isCustom
          ? contactGroups.find((group) => group.id === section.id)
          : undefined

        const headerButton = (
          <div className="group/section flex items-center gap-1 rounded-lg px-1.5 py-1 hover:bg-muted/60">
            <button
              type="button"
              data-contact-group-header={section.id}
              aria-expanded={!isCollapsed}
              onClick={() => onToggleCollapse(section.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md text-left transition-[transform,color] duration-100 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
            >
              {isCollapsed ? (
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              )}
              <span className="truncate text-xs font-medium text-foreground">{section.name}</span>
              <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                {section.members.length}
              </span>
            </button>

            {customGroup ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('imShell.contacts.groupActions', 'Group actions')}
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/section:opacity-100"
                  >
                    <MoreHorizontal aria-hidden="true" className="size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" density="compact">
                  <DropdownMenuItem onSelect={() => onRenameGroup(customGroup)}>
                    <Pencil className="size-3.5" />
                    {t('imShell.groups.rename', 'Rename group')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onDeleteGroup(customGroup.id)}
                  >
                    <Trash2 className="size-3.5" />
                    {t('imShell.groups.delete', 'Delete group')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        )

        return (
          <section
            key={section.id}
            data-contact-group={section.id}
            onDragOver={(event) => handleDragOver(event, section.id)}
            onDragLeave={(event) => {
              const target = event.relatedTarget
              if (!(target instanceof Node) || !event.currentTarget.contains(target)) {
                setDragOverGroupId((prev) => (prev === section.id ? null : prev))
              }
            }}
            onDrop={(event) => handleDrop(event, section.id)}
            className={cn(
              'rounded-xl transition-colors duration-100',
              isDropTarget && 'bg-primary/5 ring-1 ring-primary/55'
            )}
          >
            {customGroup ? (
              <ContextMenu>
                <ContextMenuTrigger asChild>{headerButton}</ContextMenuTrigger>
                <ContextMenuContent density="compact">
                  <ContextMenuItem onSelect={() => onRenameGroup(customGroup)}>
                    <Pencil className="size-3.5" />
                    {t('imShell.groups.rename', 'Rename group')}
                  </ContextMenuItem>
                  <ContextMenuItem
                    variant="destructive"
                    onSelect={() => onDeleteGroup(customGroup.id)}
                  >
                    <Trash2 className="size-3.5" />
                    {t('imShell.groups.delete', 'Delete group')}
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            ) : (
              headerButton
            )}

            {!isCollapsed ? (
              section.members.length === 0 ? (
                <div className="px-6 py-2 text-2xs text-muted-foreground/75">
                  {t('imShell.contacts.emptyGroupHint', 'Drag an assistant here to group')}
                </div>
              ) : (
                <ul className="mt-0.5 flex flex-col gap-0.5 pl-1">
                  {section.members.map((entry) => {
                    const assignedGroupId = assistantContactGroupByKey[entry.key]
                    const currentGroupId =
                      assignedGroupId && validCustomIds.has(assignedGroupId)
                        ? assignedGroupId
                        : entry.defaultGroupId
                    return (
                      <ImContactAssistantRow
                        key={entry.key}
                        entry={entry}
                        currentGroupId={currentGroupId}
                        contactGroups={contactGroups}
                        isActive={activeAssistantKey === entry.key}
                        isDragging={draggingKey === entry.key}
                        onDragStart={setDraggingKey}
                        onDragEnd={() => {
                          setDraggingKey(null)
                          setDragOverGroupId(null)
                        }}
                        onMoveAssistant={onMoveAssistant}
                        onCreateGroup={onCreateGroup}
                        onOpenProfile={onOpenAssistantProfile}
                      />
                    )
                  })}
                </ul>
              )
            ) : null}
          </section>
        )
      })}

      <div className="pt-2">
        <Button
          type="button"
          variant="ghost-muted"
          size="sm"
          onClick={onCreateGroup}
          className="w-full justify-start"
        >
          <Plus className="size-3.5" />
          {t('imShell.contacts.newGroup', 'New contact group')}
        </Button>
      </div>
    </div>
  )
}
