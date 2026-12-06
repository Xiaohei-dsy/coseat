import React from 'react'
import { Search, UserPlus, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { ImChatFilterBar } from './ImChatFilterBar'
import type { ImChatFilter, ImChatGroup, ImNavSection } from './store/use-im-shell-store'

export function ImSidebarSearchHeader({
  query,
  onChangeQuery,
  isSearching,
  navSection,
  activeChatFilter,
  chatGroups,
  onSelectFilter,
  onNewGroup,
  onOpenAddFriend,
  pendingFriendRequestCount = 0,
  onCreateChatGroup,
  onRenameChatGroup,
  onDeleteChatGroup
}: {
  query: string
  onChangeQuery: (value: string) => void
  isSearching: boolean
  navSection: ImNavSection
  activeChatFilter: ImChatFilter
  chatGroups: readonly ImChatGroup[]
  onSelectFilter: (filter: ImChatFilter) => void
  onNewGroup: () => void
  onOpenAddFriend?: () => void
  pendingFriendRequestCount?: number
  onCreateChatGroup: () => void
  onRenameChatGroup: (group: ImChatGroup) => void
  onDeleteChatGroup: (groupId: string) => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <>
      <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center border-b border-(--im-hairline) px-3">
        <div className="right-sidebar-header-no-drag flex min-w-0 flex-1 items-center">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
            />
            <Input
              type="search"
              name="im-sidebar-search"
              autoComplete="off"
              value={query}
              onChange={(event) => onChangeQuery(event.target.value)}
              placeholder={t('imShell.sidebar.searchPlaceholder', 'Search groups or assistants')}
              aria-label={t('imShell.sidebar.searchPlaceholder', 'Search groups or assistants')}
              density="compact"
              surface="background"
              inset="leadingIcon"
              adornment={query ? 'trailing' : 'none'}
            />
            {query ? (
              <Button
                type="button"
                variant="ghost-muted"
                size="icon-xs"
                aria-label={t('imShell.sidebar.clearSearch', 'Clear search')}
                className="absolute right-0.5"
                onClick={() => onChangeQuery('')}
              >
                <X aria-hidden="true" className="size-3" />
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {!isSearching && navSection === 'chats' ? (
        <div className="shrink-0 px-3 pt-2.5 pb-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-slot="im-sidebar-new-group"
              onClick={onNewGroup}
              className="flex-1 justify-center"
            >
              <Users aria-hidden="true" className="size-3.5" />
              {t('imShell.actions.newGroup', 'New group')}
            </Button>
            {onOpenAddFriend ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-slot="im-sidebar-add-friend"
                onClick={onOpenAddFriend}
                className="relative flex-1 justify-center"
              >
                <UserPlus aria-hidden="true" className="size-3.5" />
                {t('imShell.social.tabAddFriend', 'Add Friend')}
                {pendingFriendRequestCount > 0 ? (
                  <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-chat-unread px-1 text-[10px] font-semibold leading-4 tabular-nums text-primary-foreground">
                    {pendingFriendRequestCount > 99 ? '99+' : pendingFriendRequestCount}
                  </span>
                ) : null}
              </Button>
            ) : null}
          </div>

          <ImChatFilterBar
            activeFilter={activeChatFilter}
            chatGroups={chatGroups}
            onSelectFilter={onSelectFilter}
            onCreateGroup={onCreateChatGroup}
            onRenameGroup={onRenameChatGroup}
            onDeleteGroup={onDeleteChatGroup}
          />
        </div>
      ) : null}
    </>
  )
}
