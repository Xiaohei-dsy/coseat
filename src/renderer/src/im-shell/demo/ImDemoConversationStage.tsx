import React, { useMemo, useState } from 'react'
import { ArrowRight, Bot as BotIcon, FileText, Sparkles, Users, ZoomIn } from 'lucide-react'
import { NativeChatTranscriptColumn } from '@/components/native-chat/NativeChatTranscriptColumn'
import { NativeChatMarkdown } from '@/components/native-chat/markdown/NativeChatMarkdown'
import { NativeChatMentionNamesContext } from '@/components/native-chat/native-chat-markdown-mentions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { AssistantHubTab } from '../AssistantHubDialog'
import { ExternalAgentAvatar } from '../external-bots/ExternalAgentAvatar'
import { formatAgentPlatformLabel, ImMessageBubble } from '../messages/ImMessageBubble'
import { ImMentionStagesStatusLine } from '../messages/ImMentionStagesStatusLine'
import { DemoMessageChart } from './demo-charts'
import { isZhDemoLocale } from './demo-conversations-data'
import type { DemoConversationSpec, DemoMember } from './demo-conversations-types'

function todayTimestampFromHHMM(timeLabel: string): number {
  const [hoursRaw, minutesRaw] = timeLabel.split(':')
  const hours = Number.parseInt(hoursRaw ?? '9', 10)
  const minutes = Number.parseInt(minutesRaw ?? '0', 10)
  const date = new Date()
  date.setHours(Number.isFinite(hours) ? hours : 9, Number.isFinite(minutes) ? minutes : 0, 0, 0)
  return date.getTime()
}

export function ImDemoConversationStage({
  demo,
  primaryRealGroup,
  hasRealAssistants,
  onOpenRealGroup,
  onNewGroup,
  onOpenAssistantHub,
  onInspectFiles
}: {
  demo: DemoConversationSpec
  primaryRealGroup: BotGroup | null
  hasRealAssistants: boolean
  onOpenRealGroup: (roomId: string) => void
  onNewGroup: () => void
  onOpenAssistantHub: (tab: AssistantHubTab) => void
  onInspectFiles: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const isZh = isZhDemoLocale(intlLocale)
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null)

  const membersById = useMemo(
    () => new Map<string, DemoMember>(demo.members.map((member) => [member.id, member])),
    [demo.members]
  )

  const mentionNames = useMemo(
    () => [...demo.members.map((member) => member.name), 'all'],
    [demo.members]
  )

  const formatMemberBadge = (member: DemoMember): string => {
    const typeLabel = formatAgentPlatformLabel(member.platform)
    return member.origin === 'local'
      ? t('imShell.badge.localAgentType', 'Local · {{type}}', { type: typeLabel })
      : t('imShell.badge.externalAgentType', 'External · {{type}}', { type: typeLabel })
  }

  const bannerSubtitle = primaryRealGroup
    ? t(
        'imShell.demo.bannerBodyWithGroup',
        'Your own group is ready whenever you want to jump back in.'
      )
    : hasRealAssistants
      ? t(
          'imShell.demo.bannerBodyWithAssistants',
          'Your assistants are ready — bring them into a group to collaborate.'
        )
      : t(
          'imShell.demo.bannerBodyEmpty',
          'Connect local or cloud AI assistants, then bring them into one group chat.'
        )

  return (
    <div
      data-slot="im-demo-conversation-stage"
      data-demo-id={demo.id}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <div className="scrollbar-sleek overscroll-contain min-h-0 flex-1 overflow-y-auto px-4">
        <NativeChatMentionNamesContext.Provider value={mentionNames}>
          <NativeChatTranscriptColumn className="space-y-5 py-6">
            {demo.messages.map((message) => {
              const timestamp = todayTimestampFromHHMM(message.timeLabel)
              if (message.sender.kind === 'owner') {
                return (
                  <div key={message.id} className="space-y-1">
                    <ImMessageBubble
                      tone="owner"
                      timestamp={timestamp}
                      reactions={message.reactions}
                    >
                      <NativeChatMarkdown content={message.text} variant="document" />
                    </ImMessageBubble>
                    {message.mentionStages && message.mentionStages.stages.length >= 2 ? (
                      <ImMentionStagesStatusLine mentionStages={message.mentionStages} />
                    ) : message.smartRoutedNames && message.smartRoutedNames.length > 0 ? (
                      <div className="flex items-center justify-end gap-1.5 text-2xs text-muted-foreground">
                        <Sparkles className="size-3 shrink-0 text-primary/80" />
                        <span className="truncate">
                          {t('imShell.smartRouter.routedTo', 'Smart routed to {{names}}', {
                            names: message.smartRoutedNames.join(isZh ? '、' : ', ')
                          })}
                        </span>
                      </div>
                    ) : null}
                  </div>
                )
              }

              const member = membersById.get(message.sender.memberId)
              if (!member) {
                return null
              }

              return (
                <ImMessageBubble
                  key={message.id}
                  tone="assistant"
                  avatar={
                    <ExternalAgentAvatar
                      platform={member.platform}
                      iconSize={13}
                      className="size-6"
                    />
                  }
                  senderName={member.name}
                  senderBadge={formatMemberBadge(member)}
                  timestamp={timestamp}
                  reactions={message.reactions}
                >
                  {message.media && message.media.length > 0 ? (
                    <div className="space-y-2.5">
                      {message.media.map((item, idx) =>
                        item.kind === 'chart' ? (
                          <DemoMessageChart
                            key={`${message.id}:chart:${idx}`}
                            chartKind={item.chartKind}
                            isZh={isZh}
                          />
                        ) : (
                          <button
                            key={`${message.id}:img:${idx}`}
                            type="button"
                            onClick={() => setPreviewImage({ src: item.src, alt: item.alt })}
                            aria-label={item.alt}
                            className="group/img relative block w-[240px] max-w-full overflow-hidden rounded-xl border border-border/75 bg-muted/40 text-left shadow-2xs transition-[transform,border-color] duration-150 hover:border-foreground/30 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none"
                          >
                            <img
                              src={item.src}
                              alt={item.alt}
                              loading="lazy"
                              decoding="async"
                              className="aspect-square w-full object-cover"
                            />
                            <span className="pointer-events-none absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-full bg-background/85 text-foreground opacity-0 shadow-xs backdrop-blur-xs transition-opacity duration-150 group-hover/img:opacity-100 motion-reduce:transition-none">
                              <ZoomIn className="size-3.5" />
                            </span>
                          </button>
                        )
                      )}
                    </div>
                  ) : null}

                  {message.text.trim().length > 0 ? (
                    <NativeChatMarkdown content={message.text} variant="document" />
                  ) : null}

                  {message.fileRefs && message.fileRefs.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {message.fileRefs.map((filePath) => (
                        <button
                          key={filePath}
                          type="button"
                          onClick={onInspectFiles}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border/70 bg-muted/50 px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-foreground/25 hover:bg-muted/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <FileText aria-hidden="true" className="size-3.5 shrink-0" />
                          <span className="truncate font-mono text-2xs">{filePath}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </ImMessageBubble>
              )
            })}
          </NativeChatTranscriptColumn>
        </NativeChatMentionNamesContext.Provider>
      </div>

      <div className="shrink-0 px-4 pt-2 pb-4 select-none">
        <NativeChatTranscriptColumn>
          <div
            data-slot="im-demo-readonly-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/95 px-4 py-3 shadow-xs"
          >
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold leading-snug tracking-[-0.01em] text-foreground">
                {t('imShell.demo.bannerTitle', 'This is an example conversation.')}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {bannerSubtitle}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {primaryRealGroup ? (
                <Button
                  type="button"
                  size="pill"
                  onClick={() => onOpenRealGroup(primaryRealGroup.id)}
                >
                  <span className="max-w-[180px] truncate">
                    {t('imShell.demo.openMyGroup', 'Open "{{name}}"', {
                      name: primaryRealGroup.name
                    })}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Button>
              ) : (
                <>
                  {!hasRealAssistants ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="pill"
                      onClick={() => onOpenAssistantHub('local')}
                    >
                      <BotIcon aria-hidden="true" className="size-3.5" />
                      {t('imShell.demo.addAssistant', 'Add assistant')}
                    </Button>
                  ) : null}
                  <Button type="button" size="pill" onClick={onNewGroup}>
                    <Users aria-hidden="true" className="size-3.5" />
                    {t('imShell.demo.createMyGroup', 'Create my group')}
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </Button>
                </>
              )}
            </div>
          </div>
        </NativeChatTranscriptColumn>
      </div>

      <Dialog open={previewImage !== null} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-[600px] overflow-hidden">
          <DialogHeader>
            <DialogTitle>
              <span className="block truncate">
                {previewImage?.alt ?? t('imShell.demo.imagePreviewTitle', 'Image preview')}
              </span>
            </DialogTitle>
          </DialogHeader>
          {previewImage ? (
            <div className="overflow-hidden rounded-xl border border-border/75 bg-muted/30">
              <img
                src={previewImage.src}
                alt={previewImage.alt}
                className="max-h-[70vh] w-full object-contain"
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
