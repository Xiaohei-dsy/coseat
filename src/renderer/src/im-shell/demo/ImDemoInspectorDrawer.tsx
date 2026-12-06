import React from 'react'
import { FileText, Info, Trash2, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { ImDrawerResizeHandle } from '../ImDrawerResizeHandle'
import { ExternalAgentAvatar } from '../external-bots/ExternalAgentAvatar'
import { formatAgentPlatformLabel } from '../messages/ImMessageBubble'
import {
  DEFAULT_INSPECTOR_WIDTH,
  MAX_INSPECTOR_WIDTH,
  MIN_INSPECTOR_WIDTH,
  useImShellStore
} from '../store/use-im-shell-store'
import type { DemoConversationId, DemoConversationSpec } from './demo-conversations-types'

export function ImDemoInspectorDrawer({
  demo,
  overlay = false,
  maxOverlayWidth,
  reserveWindowControls = false,
  onDismissDemo,
  onClose
}: {
  demo: DemoConversationSpec
  overlay?: boolean
  maxOverlayWidth?: number
  reserveWindowControls?: boolean
  onDismissDemo?: (demoId: DemoConversationId) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const inspectorWidth = useImShellStore((state) => state.inspectorWidth)
  const setInspectorWidth = useImShellStore((state) => state.setInspectorWidth)

  const effectiveWidth =
    overlay && maxOverlayWidth ? Math.min(inspectorWidth, maxOverlayWidth) : inspectorWidth

  return (
    <aside
      data-slot="im-inspector-drawer"
      data-demo-inspector="true"
      data-overlay={overlay ? 'true' : undefined}
      aria-label={t('imShell.demo.inspectorTitle', 'Example details')}
      style={{ width: effectiveWidth }}
      className={cn(
        'flex h-full shrink-0 flex-col border-l border-(--im-hairline) bg-(--im-inspector-surface) select-none animate-in fade-in-0 duration-150 motion-reduce:animate-none',
        overlay ? 'absolute inset-y-0 right-0 z-30 shadow-floating' : 'relative'
      )}
    >
      <ImDrawerResizeHandle
        ariaLabel={t('imShell.inspector.resizeAria', 'Resize details panel')}
        width={effectiveWidth}
        defaultWidth={DEFAULT_INSPECTOR_WIDTH}
        minWidth={MIN_INSPECTOR_WIDTH}
        maxWidth={overlay && maxOverlayWidth ? maxOverlayWidth : MAX_INSPECTOR_WIDTH}
        onResize={setInspectorWidth}
      />

      <header className="right-sidebar-header-drag flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-(--im-hairline) px-3">
        <span className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('imShell.demo.inspectorTitle', 'Example details')}
        </span>
        <div className="right-sidebar-header-no-drag flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('imShell.inspector.close', 'Close details')}
            onClick={onClose}
          >
            <X aria-hidden="true" className="size-3.5" />
          </Button>
          {reserveWindowControls ? (
            <div className="window-controls-titlebar-spacer shrink-0" aria-hidden="true" />
          ) : null}
        </div>
      </header>

      <div className="scrollbar-sleek overscroll-contain flex-1 space-y-5 overflow-y-auto px-3.5 py-4">
        <div className="flex items-start gap-2 rounded-xl border border-status-warning-border bg-status-warning-background px-3 py-2.5 text-xs leading-relaxed text-status-warning-text">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t(
              'imShell.demo.inspectorNotice',
              'Read-only walkthrough — creates no local files and sends no live requests.'
            )}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">{demo.summary}</p>

        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Users aria-hidden="true" className="size-3.5" />
            <span>
              {t('imShell.demo.inspectorMembersHeading', 'Example members ({{count}})', {
                count: demo.members.length
              })}
            </span>
          </div>
          <ul className="space-y-1.5">
            {demo.members.map((member) => {
              const typeLabel = formatAgentPlatformLabel(member.platform)
              const badge =
                member.origin === 'local'
                  ? t('imShell.badge.localAgentType', 'Local · {{type}}', { type: typeLabel })
                  : t('imShell.badge.externalAgentType', 'External · {{type}}', {
                      type: typeLabel
                    })
              return (
                <li
                  key={member.id}
                  className="rounded-xl border border-border/70 bg-card/85 px-3 py-2.5 shadow-2xs"
                >
                  <div className="flex items-center gap-2.5">
                    <ExternalAgentAvatar
                      platform={member.platform}
                      iconSize={15}
                      className="size-7"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-foreground">
                          {member.name}
                        </span>
                        <span className="shrink-0 rounded-full border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-2xs font-medium leading-none text-primary">
                          {badge}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-2xs font-medium text-muted-foreground">
                        {member.roleTitle}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-2xs leading-relaxed text-muted-foreground">
                    {member.responsibilities}
                  </p>
                </li>
              )
            })}
          </ul>
        </section>

        {demo.sharedFiles.length > 0 ? (
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
              <FileText aria-hidden="true" className="size-3.5" />
              <span>
                {t('imShell.demo.inspectorFilesHeading', 'Example shared files ({{count}})', {
                  count: demo.sharedFiles.length
                })}
              </span>
            </div>
            <ul className="space-y-1.5">
              {demo.sharedFiles.map((file) => (
                <li
                  key={file.path}
                  className="rounded-xl border border-border/70 bg-card/85 px-3 py-2.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-2xs font-medium text-foreground">
                      {file.path}
                    </span>
                    <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                      {file.sizeLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-2xs leading-relaxed text-muted-foreground">
                    {file.updatedBy} · {file.summary}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {onDismissDemo ? (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-center"
              onClick={() => onDismissDemo(demo.id)}
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {t('imShell.demo.dismiss', 'Remove example')}
            </Button>
          </div>
        ) : null}
      </div>
    </aside>
  )
}
