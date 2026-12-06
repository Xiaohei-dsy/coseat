import React, { useRef, useState } from 'react'
import { ArrowUp, AtSign, FileText, Loader2, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import type {
  CoseatSocialAttachmentRef,
  CoseatSocialConversation,
  CoseatSocialGroupAssistant,
  CoseatSocialMessage
} from '../../../../shared/external-agents/coseat-social-types'
import { CloudAssistantAvatar } from './CloudAssistantAvatar'
import { formatAttachmentBytes, isPreviewImageMime } from './CloudAttachmentCard'

export function CloudMessageComposer({
  conversation,
  bots,
  activeTopicTitle,
  draft,
  isFrozen,
  sending,
  uploading,
  replyTo,
  pendingAttachments,
  mentionPickerOpen,
  onChangeDraft,
  onToggleMentionPicker,
  onInsertMention,
  onClearReplyTo,
  onPickImage,
  onRemoveAttachment,
  onSend
}: {
  conversation: CoseatSocialConversation
  bots: readonly Bot[]
  activeTopicTitle?: string | null
  draft: string
  isFrozen: boolean
  sending: boolean
  uploading: boolean
  replyTo: CoseatSocialMessage | null
  pendingAttachments: readonly { ref: CoseatSocialAttachmentRef; previewUrl: string }[]
  mentionPickerOpen: boolean
  onChangeDraft: (next: string) => void
  onToggleMentionPicker: () => void
  onInsertMention: (assistant: CoseatSocialGroupAssistant) => void
  onClearReplyTo: () => void
  onPickImage: (file: File) => void
  onRemoveAttachment: (attachmentId: string) => void
  onSend: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const canSend =
    !isFrozen && !sending && (draft.trim().length > 0 || pendingAttachments.length > 0)

  return (
    <footer
      data-composer-field=""
      onDragOver={(e) => {
        if (!isFrozen) {
          e.preventDefault()
          setDragOver(true)
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        if (isFrozen) {
          return
        }
        const file = e.dataTransfer.files?.[0]
        if (file) {
          onPickImage(file)
        }
      }}
      className="@container/composer-field shrink-0 bg-chat-pane"
    >
      {replyTo ? (
        <div className="mx-auto flex w-full max-w-(--chat-content-max-width) items-center justify-between gap-2 px-4 pt-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border/75 bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
            <span className="h-3.5 w-0.5 shrink-0 rounded-full bg-primary/70" aria-hidden="true" />
            <span className="min-w-0 truncate">
              <span className="font-medium text-foreground">
                {t('imShell.social.replyingTo', 'Replying to')}:
              </span>{' '}
              {replyTo.contentMd || t('imShell.social.attachmentLabel', '[Attachment]')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearReplyTo}
            aria-label={t('imShell.reply.clearQuote', 'Cancel reply quote')}
            className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      <div className="native-chat-composer-gutter pt-2 pb-4">
        <div className="relative mx-auto w-full max-w-(--chat-content-max-width)">
          {mentionPickerOpen && conversation.kind === 'collab_group' ? (
            <div className="scrollbar-sleek mb-2 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-md">
              {conversation.assistants.length === 0 ? (
                <div className="px-2 py-2 text-2xs text-muted-foreground">
                  {t('imShell.social.noAssistantsInGroup', 'No assistants in this group yet.')}
                </div>
              ) : (
                conversation.assistants.map((asst) => (
                  <button
                    key={asst.id}
                    type="button"
                    onClick={() => onInsertMention(asst)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent"
                  >
                    <span className="flex min-w-0 items-center gap-2 truncate font-medium text-foreground">
                      <CloudAssistantAvatar
                        sourceKind={asst.sourceKind}
                        localSourceId={asst.localSourceId}
                        displayName={asst.displayName}
                        avatarUrl={asst.avatarUrl}
                        agentType={asst.agentType}
                        bots={bots}
                        className="size-5"
                      />
                      <span className="truncate">
                        @{asst.displayName}{' '}
                        <span className="font-normal text-muted-foreground">
                          ·{' '}
                          {t('imShell.social.ownedBy', 'Owned by {{owner}}', {
                            owner: asst.ownerDisplayName
                          })}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {asst.accessLabel === 'owner_only'
                        ? t('imShell.social.policyOwnerOnlyShort', 'Owner only')
                        : asst.accessLabel === 'confirm_each_ask'
                          ? t('imShell.social.policyConfirmShort', 'Approval')
                          : t('imShell.social.policyDirectShort', 'Sandbox')}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : null}

          <div
            className={cn(
              'native-chat-composer-card group/composer rounded-xl border p-1.5 shadow-xs transition-colors',
              dragOver
                ? 'border-primary bg-chat-composer-surface ring-2 ring-primary/20'
                : 'border-chat-composer-border bg-chat-composer-surface'
            )}
          >
            {pendingAttachments.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-2 px-1 pt-1.5">
                {pendingAttachments.map((item) => {
                  const isImg = isPreviewImageMime(item.ref.mimeType)
                  return (
                    <div key={item.ref.attachmentId} className="relative">
                      {isImg ? (
                        <img
                          src={item.previewUrl}
                          alt={item.ref.fileName || 'upload'}
                          className="size-14 rounded-xl border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-14 max-w-[200px] items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 text-xs">
                          <FileText className="size-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-foreground">
                              {item.ref.fileName || 'file'}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatAttachmentBytes(item.ref.sizeBytes)}
                            </div>
                          </div>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveAttachment(item.ref.attachmentId)}
                        className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-foreground text-background"
                      >
                        <X className="size-2.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : null}

            <textarea
              value={draft}
              disabled={isFrozen}
              onChange={(e) => onChangeDraft(e.target.value)}
              onPaste={(e) => {
                if (isFrozen) {
                  return
                }
                const file = e.clipboardData.files?.[0]
                if (file) {
                  e.preventDefault()
                  onPickImage(file)
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  onSend()
                }
              }}
              rows={2}
              placeholder={
                isFrozen
                  ? t('imShell.social.composerFrozen', 'Read-only conversation')
                  : conversation.kind === 'collab_group'
                    ? activeTopicTitle
                      ? t(
                          'imShell.social.topicComposerPlaceholder',
                          'Message in "{{topic}}", drag a file (≤5MB), or @ an assistant…',
                          { topic: activeTopicTitle }
                        )
                      : t(
                          'imShell.social.groupComposerPlaceholder',
                          'Type a message, drag a file (≤5MB), or @ an assistant…'
                        )
                    : t(
                        'imShell.social.dmComposerPlaceholder',
                        'Write a message or drag a file (≤5MB)…'
                      )
              }
              className="scrollbar-sleek min-h-12 max-h-[calc(8lh+0.5rem)] w-full resize-none overflow-y-auto bg-transparent px-2 py-1 text-sm leading-relaxed text-chat-foreground-strong placeholder:text-chat-foreground-faint outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) {
                      onPickImage(file)
                    }
                  }}
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isFrozen || uploading}
                      aria-label={t(
                        'imShell.social.attachFile',
                        'Attach file or image (up to 5MB)'
                      )}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploading ? (
                        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Plus className="size-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={4}>
                    {t('imShell.social.attachFile', 'Attach file or image (up to 5MB)')}
                  </TooltipContent>
                </Tooltip>
                {conversation.kind === 'collab_group' ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant={mentionPickerOpen ? 'secondary' : 'ghost'}
                        size="icon-sm"
                        disabled={isFrozen}
                        aria-label={t('imShell.social.mentionAssistant', 'Mention assistant')}
                        onClick={onToggleMentionPicker}
                      >
                        <AtSign className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={4}>
                      {t('imShell.social.mentionAssistant', 'Mention assistant')}
                    </TooltipContent>
                  </Tooltip>
                ) : null}
              </div>

              <Button
                type="button"
                variant="default"
                size="icon-round"
                disabled={!canSend}
                aria-label={t('imShell.social.send', 'Send')}
                onClick={onSend}
              >
                <ArrowUp className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
