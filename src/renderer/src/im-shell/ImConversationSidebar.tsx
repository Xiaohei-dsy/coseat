import React, { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import {
  externalDirectMember,
  type ExternalAgentRecord
} from '../../../shared/external-agents/external-agent-types'
import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import type {
  CoseatSocialConversation,
  CoseatSocialPeer
} from '../../../shared/external-agents/coseat-social-types'
import {
  assistantContactKeyForBot,
  assistantContactKeyForExternal,
  ImContactsDirectory,
  type ImContactAssistant
} from './ImContactsDirectory'
import { conversationPinKey, ImConversationRow } from './ImConversationRow'
import { ImCustomGroupDialog } from './ImCustomGroupDialog'
import { ImDrawerResizeHandle } from './ImDrawerResizeHandle'
import { ImSidebarEmptyCard } from './ImEmptyWorkspaceState'
import type { ImNewGroupInitialMembers } from './ImGroupEditorDialog'
import { ImSidebarSearchHeader } from './ImSidebarSearchHeader'
import { ImSidebarSearchResults } from './ImSidebarSearchResults'
import type { DemoConversationId, DemoConversationSpec } from './demo/demo-conversations-types'
import { openOrCreateExternalDirectChat } from './external-bots/use-external-bots'
import { buildSidebarConversationItems, isSidebarItemActive } from './im-sidebar-conversations'
import {
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  useImShellStore,
  type ImConversationRef,
  type ImNavSection
} from './store/use-im-shell-store'

type CustomGroupModalState =
  | { scope: 'chat'; mode: 'create' }
  | { scope: 'chat'; mode: 'rename'; groupId: string; initialName: string }
  | { scope: 'contact'; mode: 'create' }
  | { scope: 'contact'; mode: 'rename'; groupId: string; initialName: string }
  | null

const EMPTY_DEMO_CONVERSATIONS: readonly DemoConversationSpec[] = []

export type ImSidebarSocialProps = {
  cloudConversations: readonly CoseatSocialConversation[]
  upgradedLocalGroupIds?: ReadonlySet<string>
  friends: readonly CoseatSocialPeer[]
  pendingFriendRequestCount: number
  onNewCloudGroup: () => void
  onOpenAddFriend: () => void
  onOpenFriendRequests: () => void
  onOpenFriendDm: (userId: string) => void
}

export function ImConversationSidebar({
  groups,
  bots,
  externalAgents,
  homes,
  demoConversations = EMPTY_DEMO_CONVERSATIONS,
  social,
  navSection,
  activeConversation,
  width,
  onResizeWidth,
  onSelectConversation,
  onOpenAssistantProfile,
  onNewGroup,
  onOpenAddAssistant,
  onDismissDemo,
  footerSlot
}: {
  groups: readonly BotGroup[]
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  homes: readonly FolderWorkspace[]
  demoConversations?: readonly DemoConversationSpec[]
  social?: ImSidebarSocialProps
  navSection: ImNavSection
  activeConversation: ImConversationRef | null
  width: number
  onResizeWidth?: (nextWidth: number, options?: { persist?: boolean }) => void
  onSelectConversation: (conversation: ImConversationRef) => void
  onOpenAssistantProfile: (assistant: ImContactAssistant) => void
  onNewGroup: (initialMembers?: ImNewGroupInitialMembers) => void
  onOpenAddAssistant?: () => void
  onDismissDemo?: (demoId: DemoConversationId) => void
  footerSlot?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const activeChatFilter = useImShellStore((state) => state.activeChatFilter)
  const setActiveChatFilter = useImShellStore((state) => state.setActiveChatFilter)
  const pinnedConversationKeys = useImShellStore((state) => state.pinnedConversationKeys)
  const togglePinConversation = useImShellStore((state) => state.togglePinConversation)
  const chatGroups = useImShellStore((state) => state.chatGroups)
  const createChatGroup = useImShellStore((state) => state.createChatGroup)
  const renameChatGroup = useImShellStore((state) => state.renameChatGroup)
  const deleteChatGroup = useImShellStore((state) => state.deleteChatGroup)
  const restoreChatGroup = useImShellStore((state) => state.restoreChatGroup)
  const toggleConversationInChatGroup = useImShellStore(
    (state) => state.toggleConversationInChatGroup
  )
  const contactGroups = useImShellStore((state) => state.contactGroups)
  const createContactGroup = useImShellStore((state) => state.createContactGroup)
  const renameContactGroup = useImShellStore((state) => state.renameContactGroup)
  const deleteContactGroup = useImShellStore((state) => state.deleteContactGroup)
  const restoreContactGroup = useImShellStore((state) => state.restoreContactGroup)
  const assistantContactGroupByKey = useImShellStore((state) => state.assistantContactGroupByKey)
  const assignAssistantToContactGroup = useImShellStore(
    (state) => state.assignAssistantToContactGroup
  )
  const collapsedContactGroupIds = useImShellStore((state) => state.collapsedContactGroupIds)
  const toggleContactGroupCollapsed = useImShellStore((state) => state.toggleContactGroupCollapsed)

  const [query, setQuery] = useState('')
  const [groupModal, setGroupModal] = useState<CustomGroupModalState>(null)

  const pinnedSet = useMemo(() => new Set(pinnedConversationKeys), [pinnedConversationKeys])
  const homesById = useMemo(
    () => new Map<string, FolderWorkspace>(homes.map((h) => [h.id, h])),
    [homes]
  )
  const externalById = useMemo(
    () => new Map<string, ExternalAgentRecord>(externalAgents.map((agent) => [agent.id, agent])),
    [externalAgents]
  )

  const chatItems = useMemo(
    () =>
      buildSidebarConversationItems({
        groups,
        bots,
        externalAgents,
        externalById,
        homesById,
        demoConversations,
        cloudConversations: social?.cloudConversations,
        upgradedLocalGroupIds: social?.upgradedLocalGroupIds,
        chatFilter: activeChatFilter,
        chatGroups,
        pinnedSet,
        t
      }),
    [
      activeChatFilter,
      bots,
      chatGroups,
      demoConversations,
      externalAgents,
      externalById,
      groups,
      homesById,
      pinnedSet,
      social?.cloudConversations,
      social?.upgradedLocalGroupIds,
      t
    ]
  )

  const notifyGroupDeleted = (name: string, onUndo: () => void) => {
    toast(t('imShell.groups.deletedToast', 'Deleted group "{{name}}"', { name }), {
      action: { label: t('imShell.groups.undo', 'Undo'), onClick: onUndo }
    })
  }

  const handleDeleteChatGroup = (groupId: string) => {
    const snapshot = deleteChatGroup(groupId)
    if (snapshot) {
      notifyGroupDeleted(snapshot.group.name, () => restoreChatGroup(snapshot))
    }
  }

  const handleDeleteContactGroup = (groupId: string) => {
    const snapshot = deleteContactGroup(groupId)
    if (snapshot) {
      notifyGroupDeleted(snapshot.group.name, () => restoreContactGroup(snapshot))
    }
  }

  const handleOpenExternalChat = (agent: ExternalAgentRecord) => {
    void openOrCreateExternalDirectChat(agent, groups)
      .then((room) => onSelectConversation({ kind: 'group', roomId: room.id }))
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : String(error))
      })
  }

  const activeContactAssistantKey = useMemo(() => {
    if (!activeConversation) {
      return null
    }
    if (activeConversation.kind === 'bot') {
      return assistantContactKeyForBot({
        hostId: activeConversation.hostId,
        id: activeConversation.botId
      })
    }
    if (activeConversation.kind !== 'group') {
      return null
    }
    const matchedGroup = groups.find((group) => group.id === activeConversation.roomId)
    const directExternal = matchedGroup ? externalDirectMember(matchedGroup) : null
    return directExternal ? assistantContactKeyForExternal(directExternal.externalAgentId) : null
  }, [activeConversation, groups])

  const isSearching = query.trim().length > 0

  return (
    <section
      data-slot="im-conversation-sidebar"
      aria-label={
        navSection === 'contacts'
          ? t('imShell.rail.contacts', 'Contacts')
          : t('imShell.sidebar.ariaLabel', 'Conversations')
      }
      style={{ width }}
      className="relative flex h-full shrink-0 flex-col border-r border-(--im-hairline) bg-(--im-sidebar-surface) select-none"
    >
      {onResizeWidth ? (
        <ImDrawerResizeHandle
          edge="right"
          ariaLabel={t('imShell.sidebar.resizeAria', 'Resize sidebar')}
          width={width}
          defaultWidth={DEFAULT_SIDEBAR_WIDTH}
          minWidth={MIN_SIDEBAR_WIDTH}
          maxWidth={MAX_SIDEBAR_WIDTH}
          onResize={onResizeWidth}
        />
      ) : null}
      <ImSidebarSearchHeader
        query={query}
        onChangeQuery={setQuery}
        isSearching={isSearching}
        navSection={navSection}
        activeChatFilter={activeChatFilter}
        chatGroups={chatGroups}
        onSelectFilter={setActiveChatFilter}
        onNewGroup={() => onNewGroup(undefined)}
        onOpenAddFriend={
          social
            ? social.pendingFriendRequestCount > 0
              ? social.onOpenFriendRequests
              : social.onOpenAddFriend
            : undefined
        }
        pendingFriendRequestCount={social?.pendingFriendRequestCount ?? 0}
        onCreateChatGroup={() => setGroupModal({ scope: 'chat', mode: 'create' })}
        onRenameChatGroup={(group) =>
          setGroupModal({
            scope: 'chat',
            mode: 'rename',
            groupId: group.id,
            initialName: group.name
          })
        }
        onDeleteChatGroup={handleDeleteChatGroup}
      />

      <div className="scrollbar-sleek overscroll-contain flex-1 overflow-y-auto px-2.5 pt-1 pb-3">
        {isSearching ? (
          <ImSidebarSearchResults
            query={query}
            groups={groups}
            bots={bots}
            externalAgents={externalAgents}
            demoConversations={demoConversations}
            onSelectConversation={onSelectConversation}
            onOpenExternalChat={handleOpenExternalChat}
          />
        ) : navSection === 'contacts' ? (
          <ImContactsDirectory
            bots={bots}
            externalAgents={externalAgents}
            friends={social?.friends}
            pendingFriendRequestCount={social?.pendingFriendRequestCount}
            activeFriendUserId={
              activeConversation?.kind === 'cloud'
                ? (social?.cloudConversations.find(
                    (c) => c.id === activeConversation.conversationId
                  )?.peer?.id ?? null)
                : null
            }
            contactGroups={contactGroups}
            assistantContactGroupByKey={assistantContactGroupByKey}
            collapsedContactGroupIds={collapsedContactGroupIds}
            activeAssistantKey={activeContactAssistantKey}
            onToggleCollapse={toggleContactGroupCollapsed}
            onMoveAssistant={assignAssistantToContactGroup}
            onCreateGroup={() => setGroupModal({ scope: 'contact', mode: 'create' })}
            onRenameGroup={(group) =>
              setGroupModal({
                scope: 'contact',
                mode: 'rename',
                groupId: group.id,
                initialName: group.name
              })
            }
            onDeleteGroup={handleDeleteContactGroup}
            onOpenAssistantProfile={onOpenAssistantProfile}
            onOpenAddAssistant={onOpenAddAssistant}
            onOpenAddFriend={social?.onOpenAddFriend}
            onOpenFriendRequests={social?.onOpenFriendRequests}
            onOpenFriendDm={social?.onOpenFriendDm}
            onNewCloudGroup={social?.onNewCloudGroup}
          />
        ) : chatItems.length === 0 ? (
          <ImSidebarEmptyCard
            isBuiltinFilter={
              activeChatFilter === 'all' ||
              activeChatFilter === 'groups' ||
              activeChatFilter === 'direct'
            }
            onNewGroup={() => onNewGroup(undefined)}
          />
        ) : (
          <ul className="flex flex-col gap-1">
            {chatItems.map((item) => {
              const isActive = isSidebarItemActive(item, activeConversation)
              const pinKey = conversationPinKey(item)
              const isPinned = item.kind !== 'demo' && pinnedSet.has(pinKey)
              return (
                <ImConversationRow
                  key={item.key}
                  item={item}
                  isActive={isActive}
                  isPinned={isPinned}
                  intlLocale={intlLocale}
                  chatGroups={chatGroups}
                  onSelectConversation={onSelectConversation}
                  onSelectExternal={(agentId) => {
                    const agent = externalAgents.find((entry) => entry.id === agentId)
                    if (agent) {
                      handleOpenExternalChat(agent)
                    }
                  }}
                  onTogglePin={
                    item.kind === 'demo' ? undefined : () => togglePinConversation(pinKey)
                  }
                  onToggleChatGroup={
                    item.kind === 'demo'
                      ? undefined
                      : (groupId) => toggleConversationInChatGroup(groupId, pinKey)
                  }
                  onCreateChatGroup={
                    item.kind === 'demo'
                      ? undefined
                      : () => setGroupModal({ scope: 'chat', mode: 'create' })
                  }
                  onDismissDemo={onDismissDemo}
                />
              )
            })}
          </ul>
        )}
      </div>

      {footerSlot}

      <ImCustomGroupDialog
        open={groupModal !== null}
        title={
          groupModal?.mode === 'rename'
            ? t('imShell.groups.renameTitle', 'Rename group')
            : groupModal?.scope === 'contact'
              ? t('imShell.contacts.newGroup', 'New contact group')
              : t('imShell.chatGroups.newGroup', 'New chat group')
        }
        initialName={groupModal?.mode === 'rename' ? groupModal.initialName : ''}
        placeholder={t('imShell.groups.namePlaceholder', 'Enter group name')}
        confirmLabel={
          groupModal?.mode === 'rename'
            ? t('imShell.groups.save', 'Save')
            : t('imShell.groups.create', 'Create')
        }
        onOpenChange={(open) => {
          if (!open) {
            setGroupModal(null)
          }
        }}
        onSubmit={(name) => {
          if (!groupModal) {
            return
          }
          if (groupModal.scope === 'chat') {
            if (groupModal.mode === 'create') {
              createChatGroup(name)
            } else {
              renameChatGroup(groupModal.groupId, name)
            }
          } else if (groupModal.mode === 'create') {
            createContactGroup(name)
          } else {
            renameContactGroup(groupModal.groupId, name)
          }
        }}
      />
    </section>
  )
}
