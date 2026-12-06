import React, { useRef, useState } from 'react'
import {
  CircleHelp,
  ExternalLink,
  Github,
  Keyboard,
  Loader2,
  Mail,
  MessageSquareText,
  RefreshCw,
  RotateCw,
  Sparkles,
  Users
} from 'lucide-react'
import { toast } from 'sonner'
import { resolveClientEnvironmentInfo } from '@/app-shell/platform/client-environment-info'
import {
  getUpdateCheckClickOptions,
  getUpdateCheckHint
} from '@/app-shell/updates/update-check-click-options'
import { openHelpLink } from '@/components/sidebar/chrome/help-link-open'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import { buildCoseatFeedbackIssueUrl } from '../../../shared/branding/coseat-release-config'
import { ImAuthorContactDialog } from './ImAuthorContactDialog'
import { IM_AUTHOR_CONTACT, IM_HELP_LINKS, hasAuthorContact } from './im-help-links'

const NO_UPDATE_CHECK_MODIFIERS = {
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false
}

export function ImRailHelpMenu({
  onOpenShortcuts,
  onReplayOnboarding
}: {
  onOpenShortcuts: () => void
  onReplayOnboarding?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const updateStatus = useAppStore((state) => state.updateStatus)
  const mountedRef = useMountedRef()
  const updateCheckModifiersRef = useRef(NO_UPDATE_CHECK_MODIFIERS)

  const [menuOpen, setMenuOpen] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)
  const [restarting, setRestarting] = useState(false)

  const helpLabel = t('auto.components.sidebar.SidebarSettingsHelpMenu.2991a0106c', 'Help')
  const githubUrl = IM_HELP_LINKS.github
  const wechatGroupUrl = IM_HELP_LINKS.wechatGroup
  const showAuthorContact = hasAuthorContact(IM_AUTHOR_CONTACT)
  const showFeedbackSection = Boolean(githubUrl || wechatGroupUrl || showAuthorContact)
  const updateCheckHint = getUpdateCheckHint()
  const isCheckingUpdates = updateStatus.state === 'checking'
  const isUpdateBusy = isCheckingUpdates || updateStatus.state === 'downloading'

  const handleOpenChange = (open: boolean): void => {
    updateCheckModifiersRef.current = NO_UPDATE_CHECK_MODIFIERS
    setMenuOpen(open)
  }

  const handleSendFeedback = (): void => {
    if (!githubUrl) {
      return
    }
    void resolveClientEnvironmentInfo()
      .then((info) => {
        const url = buildCoseatFeedbackIssueUrl(
          {
            appVersion: info.appVersion,
            platform: info.platform,
            osVersion: info.osRelease,
            arch: info.arch
          },
          githubUrl
        )
        if (url) {
          openHelpLink(url)
        }
      })
      .catch(() => {
        const fallbackUrl = buildCoseatFeedbackIssueUrl({}, githubUrl)
        if (fallbackUrl) {
          openHelpLink(fallbackUrl)
        }
      })
  }

  const handleCheckForUpdatesPointerDown = (event: React.PointerEvent): void => {
    updateCheckModifiersRef.current = {
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey
    }
  }

  const handleCheckForUpdates = (): void => {
    const modifiers = updateCheckModifiersRef.current
    updateCheckModifiersRef.current = NO_UPDATE_CHECK_MODIFIERS
    void window.api?.updater?.check?.(getUpdateCheckClickOptions(modifiers))
  }

  const handleRestartApp = (): void => {
    if (restarting) {
      return
    }
    setRestarting(true)
    toast.info(t('auto.components.sidebar.SidebarSettingsHelpMenu.5161eef55d', 'Restarting Orca…'))
    void window.api.app.restart().catch((error) => {
      if (mountedRef.current) {
        setRestarting(false)
        toast.error(
          t('auto.components.sidebar.SidebarSettingsHelpMenu.4e8f5710d3', "Couldn't restart Orca."),
          {
            description: error instanceof Error ? error.message : undefined
          }
        )
      }
    })
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={handleOpenChange}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-slot="im-rail-help"
                data-active={menuOpen ? 'true' : undefined}
                aria-label={helpLabel}
                aria-expanded={menuOpen}
                className={cn(
                  'flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 [@media(max-height:520px)]:py-1 transition-[transform,background-color,color] duration-100 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none',
                  menuOpen
                    ? 'bg-background/95 text-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-background/55 hover:text-foreground'
                )}
              >
                <CircleHelp aria-hidden="true" className="size-[18px]" />
                <span className="max-w-full truncate px-0.5 text-2xs font-medium leading-tight [@media(max-height:520px)]:hidden">
                  {helpLabel}
                </span>
              </button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={6}>
            {helpLabel}
          </TooltipContent>
        </Tooltip>

        <DropdownMenuContent
          side="right"
          align="end"
          sideOffset={10}
          data-slot="im-rail-help-menu"
          className="w-56"
        >
          <DropdownMenuItem data-slot="im-help-shortcuts" onSelect={onOpenShortcuts}>
            <Keyboard className="size-3.5" />
            <span>
              {t(
                'auto.components.sidebar.SidebarSettingsHelpMenu.e565171a7c',
                'Keyboard Shortcuts'
              )}
            </span>
          </DropdownMenuItem>

          {onReplayOnboarding ? (
            <DropdownMenuItem data-slot="im-help-onboarding" onSelect={onReplayOnboarding}>
              <Sparkles className="size-3.5" />
              <span>{t('imShell.onboarding.helpMenuReplay', 'Quick Tour')}</span>
            </DropdownMenuItem>
          ) : null}

          {showFeedbackSection ? (
            <>
              <DropdownMenuSeparator />
              {githubUrl ? (
                <>
                  <DropdownMenuItem data-slot="im-help-feedback" onSelect={handleSendFeedback}>
                    <MessageSquareText className="size-3.5" />
                    <span>
                      {t(
                        'auto.components.sidebar.SidebarSettingsHelpMenu.4cf5b868d7',
                        'Send Feedback'
                      )}
                    </span>
                    <ExternalLink className="ml-auto size-3 text-muted-foreground" />
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    data-slot="im-help-github"
                    onSelect={() => openHelpLink(githubUrl)}
                  >
                    <Github className="size-3.5" />
                    <span>
                      {t('auto.components.sidebar.SidebarSettingsHelpMenu.5687ab246a', 'GitHub')}
                    </span>
                    <ExternalLink className="ml-auto size-3 text-muted-foreground" />
                  </DropdownMenuItem>
                </>
              ) : null}
              {wechatGroupUrl ? (
                <DropdownMenuItem
                  data-slot="im-help-wechat-group"
                  onSelect={() => openHelpLink(wechatGroupUrl)}
                >
                  <Users className="size-3.5" />
                  <span>{t('imShell.helpContact.wechatGroup', 'WeChat Group')}</span>
                  <ExternalLink className="ml-auto size-3 text-muted-foreground" />
                </DropdownMenuItem>
              ) : null}
              {showAuthorContact ? (
                <DropdownMenuItem
                  data-slot="im-help-contact-author"
                  onSelect={() => setContactOpen(true)}
                >
                  <Mail className="size-3.5" />
                  <span>{t('imShell.helpContact.menuItem', 'Contact Author')}</span>
                </DropdownMenuItem>
              ) : null}
            </>
          ) : null}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            data-slot="im-help-check-updates"
            disabled={isUpdateBusy}
            onPointerDown={handleCheckForUpdatesPointerDown}
            onSelect={handleCheckForUpdates}
            title={updateCheckHint}
          >
            {isCheckingUpdates ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            <span>
              {t('auto.components.sidebar.SidebarSettingsHelpMenu.29c56f30ee', 'Check for Updates')}
            </span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            data-slot="im-help-restart"
            onSelect={handleRestartApp}
            disabled={restarting}
          >
            <RotateCw className="size-3.5" />
            <span>
              {t('auto.components.sidebar.SidebarSettingsHelpMenu.ad3d3ed7f1', 'Restart Orca')}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {showAuthorContact ? (
        <ImAuthorContactDialog
          open={contactOpen}
          onOpenChange={setContactOpen}
          contact={IM_AUTHOR_CONTACT}
        />
      ) : null}
    </>
  )
}
