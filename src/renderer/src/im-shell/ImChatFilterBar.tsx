import React from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ImChatFilter, ImChatGroup } from './store/use-im-shell-store'
import { handleHorizontalTabListKeyDown } from './tablist-keyboard-navigation'

export function ImChatFilterBar({
  activeFilter,
  chatGroups,
  onSelectFilter,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup
}: {
  activeFilter: ImChatFilter
  chatGroups: readonly ImChatGroup[]
  onSelectFilter: (filter: ImChatFilter) => void
  onCreateGroup: () => void
  onRenameGroup: (group: ImChatGroup) => void
  onDeleteGroup: (groupId: string) => void
}): React.JSX.Element {
  const t = useTranslate()

  const builtInFilters: readonly { id: ImChatFilter; label: string }[] = [
    { id: 'all', label: t('imShell.chatGroups.filterAll', 'All') },
    { id: 'groups', label: t('imShell.chatGroups.filterGroups', 'Groups') },
    { id: 'direct', label: t('imShell.chatGroups.filterDirect', 'Direct') }
  ]

  const orderedFilterIds: readonly ImChatFilter[] = [
    ...builtInFilters.map((filter) => filter.id),
    ...chatGroups.map((group) => group.id)
  ]

  return (
    <div className="scrollbar-sleek overscroll-contain right-sidebar-header-no-drag mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
      <div
        role="tablist"
        aria-label={t('imShell.sidebar.tabsAria', 'Filter conversation type')}
        className="flex items-center gap-1"
      >
        {builtInFilters.map((filter) => {
          const selected = activeFilter === filter.id
          return (
            <button
              key={filter.id}
              type="button"
              role="tab"
              tabIndex={selected ? 0 : -1}
              data-chat-filter={filter.id}
              aria-selected={selected}
              onClick={() => onSelectFilter(filter.id)}
              onKeyDown={(event) =>
                handleHorizontalTabListKeyDown(
                  event,
                  orderedFilterIds,
                  activeFilter,
                  onSelectFilter
                )
              }
              className={cn(
                'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                selected
                  ? 'bg-foreground text-background shadow-xs'
                  : 'bg-muted/65 text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {filter.label}
            </button>
          )
        })}

        {chatGroups.map((group) => {
          const selected = activeFilter === group.id
          return (
            <ContextMenu key={group.id}>
              <ContextMenuTrigger asChild>
                <button
                  type="button"
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  data-chat-filter={group.id}
                  aria-selected={selected}
                  onClick={() => onSelectFilter(group.id)}
                  onKeyDown={(event) =>
                    handleHorizontalTabListKeyDown(
                      event,
                      orderedFilterIds,
                      activeFilter,
                      onSelectFilter
                    )
                  }
                  className={cn(
                    'max-w-28 shrink-0 truncate rounded-full px-2.5 py-1 text-xs font-medium transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                    selected
                      ? 'bg-foreground text-background shadow-xs'
                      : 'bg-muted/65 text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {group.name}
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent density="compact">
                <ContextMenuItem onSelect={() => onRenameGroup(group)}>
                  <Pencil aria-hidden="true" className="size-3.5" />
                  {t('imShell.groups.rename', 'Rename group')}
                </ContextMenuItem>
                <ContextMenuItem variant="destructive" onSelect={() => onDeleteGroup(group.id)}>
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  {t('imShell.groups.delete', 'Delete group')}
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          )
        })}
      </div>

      <button
        type="button"
        data-slot="im-add-chat-group"
        aria-label={t('imShell.chatGroups.newGroup', 'New chat group')}
        title={t('imShell.chatGroups.newGroup', 'New chat group')}
        onClick={onCreateGroup}
        className="flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground transition-[transform,color,border-color] duration-100 ease-out hover:border-foreground/50 hover:text-foreground active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
      >
        <Plus aria-hidden="true" className="size-3" />
      </button>
    </div>
  )
}
