import React from 'react'
import {
  Bot as BotIcon,
  ChevronRight,
  MessageSquare,
  Sparkles,
  TerminalSquare,
  Users
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { AssistantHubTab } from './AssistantHubDialog'

export function ImSidebarEmptyCard({
  isBuiltinFilter,
  onNewGroup
}: {
  isBuiltinFilter: boolean
  onNewGroup: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-(--im-hairline) bg-muted/30 px-4 py-7 text-center">
      <MessageSquare aria-hidden="true" className="size-5 text-muted-foreground" />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {isBuiltinFilter
          ? t('imShell.sidebar.empty', 'No groups or assistants yet. Start a group to collaborate.')
          : t(
              'imShell.chatGroups.emptyCustomGroup',
              'No conversations in this group yet. Right-click any chat to add it here.'
            )}
      </p>
      {isBuiltinFilter ? (
        <Button type="button" variant="outline" size="xs" onClick={onNewGroup}>
          <Users aria-hidden="true" className="size-3.5" />
          {t('imShell.actions.newGroup', 'New group')}
        </Button>
      ) : null}
    </div>
  )
}

export function ImEmptyWorkspaceState({
  onNewGroup,
  onOpenAssistantHub,
  onOpenDev
}: {
  onNewGroup: () => void
  onOpenAssistantHub: (tab: AssistantHubTab) => void
  onOpenDev: () => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <div className="scrollbar-sleek overscroll-contain flex flex-1 flex-col overflow-y-auto px-6 py-6 select-none">
      <div className="mx-auto my-auto w-full max-w-lg space-y-7">
        <div className="space-y-2.5 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border/80 bg-card shadow-xs">
            <Sparkles className="size-5 text-foreground" />
          </div>
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-foreground">
            {t('imShell.empty.heading', 'Collaborate with your assistants in one place')}
          </h2>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
            {t(
              'imShell.empty.body',
              'Bring multiple AI assistants into a shared group chat, and expand the Developer Workbench anytime you need worktrees, terminals, or diff review.'
            )}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onNewGroup}
            className="group flex w-full items-center gap-3.5 rounded-2xl border border-border/80 bg-card p-4 text-left shadow-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:border-foreground/20 hover:bg-accent/40 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <Users className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold tracking-[-0.01em] text-foreground">
                {t('imShell.empty.cardGroupTitle', 'Start a multi-assistant group')}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t(
                  'imShell.empty.cardGroupDesc',
                  'Mention assistants to debate, cross-check, and divide tasks together'
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
          </button>

          <button
            type="button"
            onClick={() => onOpenAssistantHub('local')}
            className="group flex w-full items-center gap-3.5 rounded-2xl border border-border/80 bg-card p-4 text-left shadow-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:border-foreground/20 hover:bg-accent/40 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
              <BotIcon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold tracking-[-0.01em] text-foreground">
                {t('imShell.empty.cardBotTitle', 'Add or connect an assistant')}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t(
                  'imShell.empty.cardBotDesc',
                  'Pick from 22 native local coding assistants, or connect cloud & workflow agents'
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
          </button>

          <button
            type="button"
            onClick={onOpenDev}
            className="group flex w-full items-center gap-3.5 rounded-2xl border border-border/80 bg-card p-4 text-left shadow-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:border-foreground/20 hover:bg-accent/40 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
              <TerminalSquare className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold tracking-[-0.01em] text-foreground">
                {t('imShell.empty.cardDevTitle', 'Open Developer Workbench')}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t(
                  'imShell.empty.cardDevDesc',
                  'Git worktrees, terminal splits, and diff review ready whenever you need them'
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
          </button>
        </div>
      </div>
    </div>
  )
}
