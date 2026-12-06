import React, { useEffect, useState } from 'react'
import {
  BookUser,
  CalendarClock,
  ListChecks,
  MessageSquare,
  Settings,
  TerminalSquare,
  UserPlus
} from 'lucide-react'
import { SettingsTooltipLabel } from '@/components/sidebar/chrome/SidebarSettingsHelpMenu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { hasMacTrafficLights, isMac } from '@/app-shell/chrome/app-window-chrome'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import type { CoseatCloudAccountStatus } from '../../../shared/external-agents/coseat-cloud-auth-types'
import {
  getCachedCloudAccount,
  onCloudAccountChanged,
  prefetchCloudAccountIfStale
} from './external-bots/use-external-bots'
import { ImMyProfilePopover } from './ImMyProfilePopover'
import { ImRailHelpMenu } from './ImRailHelpMenu'
import { ImUserAvatar } from './ImUserAvatar'
import type { ImNavSection } from './store/use-im-shell-store'

export type ImRailActiveDestination =
  | 'chats'
  | 'projects'
  | 'tasks'
  | 'automations'
  | 'contacts'
  | 'settings'

type PrimaryNavButtonProps = {
  id: string
  active: boolean
  label: string
  icon: React.ReactNode
  badge?: number
  badgeAriaLabel?: string
  tooltip?: string
  dataModeSwitch?: string
  onClick: () => void
}

function PrimaryNavButton({
  id,
  active,
  label,
  icon,
  badge,
  badgeAriaLabel,
  tooltip,
  dataModeSwitch,
  onClick
}: PrimaryNavButtonProps): React.JSX.Element {
  const button = (
    <button
      type="button"
      data-nav-section={id}
      data-im-mode-switch={dataModeSwitch}
      data-current={active ? 'true' : undefined}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'group relative flex w-full flex-col items-center gap-1 rounded-xl py-2 [@media(max-height:520px)]:gap-0.5 [@media(max-height:520px)]:py-1 transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
        active
          ? 'bg-background/95 text-foreground shadow-xs'
          : 'text-muted-foreground hover:bg-background/55 hover:text-foreground'
      )}
    >
      {active ? (
        <span
          aria-hidden="true"
          className="absolute top-2.5 bottom-2.5 left-0 w-0.5 rounded-r-full bg-foreground"
        />
      ) : null}
      <span className="relative flex items-center justify-center">
        {icon}
        {badge && badge > 0 ? (
          <span
            aria-label={badgeAriaLabel}
            className="absolute -top-1.5 -right-2.5 flex min-w-4 items-center justify-center rounded-full bg-chat-unread px-1 text-2xs font-semibold leading-4 tabular-nums text-primary-foreground ring-2 ring-background"
          >
            {badge > 99 ? '99+' : badge}
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          'max-w-full truncate px-0.5 text-2xs leading-tight',
          active ? 'font-semibold' : 'font-medium'
        )}
      >
        {label}
      </span>
    </button>
  )

  if (!tooltip) {
    return button
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={6}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}

export function ImNavRail({
  unreadTotal,
  contactsBadge = 0,
  activeDestination,
  onSelectChats,
  onSelectProjects,
  onSelectTasks,
  onSelectAutomations,
  onSelectContacts,
  onCreateBot,
  onOpenSettings,
  onOpenShortcuts,
  onReplayOnboarding
}: {
  unreadTotal: number
  contactsBadge?: number
  activeDestination: ImRailActiveDestination
  onSelectChats: () => void
  onSelectProjects: () => void
  onSelectTasks: () => void
  onSelectAutomations: () => void
  onSelectContacts: () => void
  onCreateBot: () => void
  onOpenSettings: () => void
  onOpenShortcuts: () => void
  onReplayOnboarding: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const showTasksButton = useAppStore((state) => state.settings?.showTasksButton !== false)
  const showAutomationsButton = useAppStore(
    (state) => state.settings?.showAutomationsButton !== false
  )
  const [cloudAccount, setCloudAccount] = useState<CoseatCloudAccountStatus | null>(() =>
    getCachedCloudAccount()
  )
  const [accountLoading, setAccountLoading] = useState(() => getCachedCloudAccount() === null)
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    const unsubscribe = onCloudAccountChanged((next) => {
      setCloudAccount(next)
      setAccountLoading(false)
    })
    void prefetchCloudAccountIfStale()
      .catch(() => undefined)
      .then(() => {
        setAccountLoading(false)
      })
    return unsubscribe
  }, [])

  const signedInUser = cloudAccount?.signedIn ? cloudAccount.user : null
  const devShortcutLabel = isMac ? '⌘⇧D' : 'Ctrl+Shift+D'
  const railAccountLabel = signedInUser
    ? signedInUser.displayName
    : t('imShell.cloudAccount.signIn', 'Sign in')

  const handleProfileOpenChange = (open: boolean) => {
    setProfileOpen(open)
    if (open) {
      void prefetchCloudAccountIfStale(15_000).catch(() => undefined)
    }
  }

  return (
    <aside
      data-slot="im-nav-rail"
      aria-label={t('imShell.rail.ariaLabel', 'IM navigation rail')}
      className="flex h-full w-[84px] min-w-[84px] shrink-0 flex-col items-center border-r border-(--im-hairline) bg-(--im-rail-surface) select-none"
    >
      {/* Keep macOS traffic-light gutter unobstructed, optically centered in 84px rail, and draggable. */}
      <div
        className={cn(
          'right-sidebar-header-drag w-full shrink-0',
          hasMacTrafficLights ? 'h-9' : 'h-3'
        )}
      />

      <div className="right-sidebar-header-no-drag flex w-full flex-col items-center px-2 pt-1 pb-2 [@media(max-height:520px)]:pb-1">
        <Popover open={profileOpen} onOpenChange={handleProfileOpenChange}>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-slot="im-rail-me"
              data-signed-in={signedInUser ? 'true' : 'false'}
              aria-label={railAccountLabel}
              className="group relative flex w-full flex-col items-center gap-1 rounded-xl px-1 py-1.5 [@media(max-height:520px)]:py-1 transition-[transform,background-color] duration-100 ease-out hover:bg-background/60 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
            >
              <ImUserAvatar
                displayName={signedInUser?.displayName ?? ''}
                avatarUrl={signedInUser?.avatarUrl}
                signedIn={Boolean(signedInUser)}
                size="rail"
                showOnlineDot={Boolean(signedInUser)}
              />
              <span className="max-w-full truncate px-0.5 text-2xs font-medium leading-tight text-muted-foreground group-hover:text-foreground">
                {railAccountLabel}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="right"
            align="start"
            sideOffset={10}
            tone="menu"
            className="w-[276px]"
          >
            <ImMyProfilePopover
              account={cloudAccount}
              loading={accountLoading}
              onClose={() => setProfileOpen(false)}
            />
          </PopoverContent>
        </Popover>
      </div>

      <div className="mx-3 h-px w-10 shrink-0 bg-(--im-hairline)" />

      <nav
        aria-label={t('imShell.rail.primaryNavAria', 'Primary sections')}
        className="right-sidebar-header-no-drag scrollbar-sleek overscroll-contain flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto px-2 py-2.5 [@media(max-height:520px)]:gap-0.5 [@media(max-height:520px)]:py-1.5"
      >
        <button
          type="button"
          data-nav-section="connect-assistant"
          onClick={onCreateBot}
          className="group relative flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-(--im-hairline) bg-background/40 py-2 [@media(max-height:520px)]:gap-0.5 [@media(max-height:520px)]:py-1 text-muted-foreground transition-[transform,background-color,color,border-color] duration-100 ease-out hover:border-foreground/25 hover:bg-background/80 hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
        >
          <UserPlus aria-hidden="true" className="size-[19px]" />
          <span className="max-w-full truncate px-0.5 text-2xs font-medium leading-tight">
            {t('imShell.rail.connectAssistant', 'Add bot')}
          </span>
        </button>

        <div className="my-0.5 h-px w-8 shrink-0 bg-(--im-hairline)" />

        <PrimaryNavButton
          id="chats"
          active={activeDestination === 'chats'}
          label={t('imShell.sidebar.tabChats', 'Chats')}
          icon={<MessageSquare className="size-[20px]" />}
          badge={unreadTotal}
          badgeAriaLabel={t('imShell.rail.unreadCount', '{{count}} unread', {
            count: unreadTotal
          })}
          onClick={onSelectChats}
        />

        <PrimaryNavButton
          id="contacts"
          active={activeDestination === 'contacts'}
          label={t('imShell.rail.contacts', 'Contacts')}
          icon={<BookUser className="size-[20px]" />}
          badge={contactsBadge}
          badgeAriaLabel={t('imShell.social.pendingRequestsAria', '{{count}} pending requests', {
            count: contactsBadge
          })}
          onClick={onSelectContacts}
        />

        <PrimaryNavButton
          id="projects"
          active={activeDestination === 'projects'}
          label={t('imShell.rail.projects', 'Projects')}
          icon={<TerminalSquare className="size-[20px]" />}
          dataModeSwitch="dev"
          tooltip={t('imShell.rail.projectsWithShortcut', 'Projects workbench ({{shortcut}})', {
            shortcut: devShortcutLabel
          })}
          onClick={onSelectProjects}
        />

        {showTasksButton ? (
          <PrimaryNavButton
            id="tasks"
            active={activeDestination === 'tasks'}
            label={t('imShell.rail.tasks', 'Tasks')}
            icon={<ListChecks className="size-[20px]" />}
            onClick={onSelectTasks}
          />
        ) : null}

        {showAutomationsButton ? (
          <PrimaryNavButton
            id="automations"
            active={activeDestination === 'automations'}
            label={t('imShell.rail.automations', 'Automations')}
            icon={<CalendarClock className="size-[20px]" />}
            onClick={onSelectAutomations}
          />
        ) : null}
      </nav>

      <div className="mx-3 h-px w-10 shrink-0 bg-(--im-hairline)" />

      <div className="right-sidebar-header-no-drag flex w-full flex-col items-center gap-1 px-2 py-2 [@media(max-height:520px)]:py-1">
        <ImRailHelpMenu onOpenShortcuts={onOpenShortcuts} onReplayOnboarding={onReplayOnboarding} />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-slot="im-rail-settings"
              data-active={activeDestination === 'settings' ? 'true' : undefined}
              aria-current={activeDestination === 'settings' ? 'page' : undefined}
              aria-label={t('imShell.rail.settings', 'Settings')}
              onClick={onOpenSettings}
              className={cn(
                'flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 [@media(max-height:520px)]:py-1 transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                activeDestination === 'settings'
                  ? 'bg-background/95 text-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-background/55 hover:text-foreground'
              )}
            >
              <Settings aria-hidden="true" className="size-[18px]" />
              <span className="max-w-full truncate px-0.5 text-2xs font-medium leading-tight [@media(max-height:520px)]:hidden">
                {t('imShell.rail.settings', 'Settings')}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={6}>
            <span className="inline-flex items-center gap-1.5">
              <SettingsTooltipLabel />
            </span>
          </TooltipContent>
        </Tooltip>
      </div>
    </aside>
  )
}

export type { ImNavSection }
