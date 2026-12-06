import React from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import { NativeChatMarkdown } from '@/components/native-chat/markdown/NativeChatMarkdown'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { GroupWorkspaceFilePreview } from '../../../shared/external-agents/group-workspace-types'

export type ImFileDocument = GroupWorkspaceFilePreview & {
  canOpenInSystem?: boolean
  readOnly?: boolean
}

export function formatImFileBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ImFileViewerBody({
  loading,
  error,
  doc,
  draft,
  viewMode,
  editable,
  onDraftChange,
  onOpenExternal
}: {
  loading: boolean
  error: string | null
  doc: ImFileDocument | null
  draft: string
  viewMode: 'preview' | 'edit'
  editable: boolean
  onDraftChange: (next: string) => void
  onOpenExternal: () => void
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <div
      data-im-portal="true"
      className="scrollbar-sleek overscroll-contain flex min-h-[260px] flex-1 flex-col overflow-auto rounded-xl border border-border/70 bg-muted/20 p-4"
    >
      {loading ? (
        <div className="flex h-48 items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          <span>{t('imShell.groupWorkspace.loadingPreview', 'Loading preview…')}</span>
        </div>
      ) : error ? (
        <div className="flex h-48 items-center justify-center text-xs text-destructive">
          {error}
        </div>
      ) : !doc ? null : doc.kind === 'markdown' ? (
        viewMode === 'edit' && editable ? (
          <textarea
            aria-label={t('imShell.fileDialog.editorAria', 'File content editor')}
            data-slot="im-file-editor-textarea"
            spellCheck={false}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            className="min-h-[400px] w-full flex-1 resize-none rounded-md bg-transparent font-mono text-xs leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : (
          <div className="max-w-none text-foreground">
            <NativeChatMarkdown content={draft} variant="document" />
          </div>
        )
      ) : doc.kind === 'text' ? (
        viewMode === 'edit' && editable ? (
          <textarea
            aria-label={t('imShell.fileDialog.editorAria', 'File content editor')}
            data-slot="im-file-editor-textarea"
            spellCheck={false}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            className="min-h-[400px] w-full flex-1 resize-none rounded-md bg-transparent font-mono text-xs leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-foreground">
            {draft}
          </pre>
        )
      ) : doc.kind === 'image' ? (
        <div className="flex flex-1 items-center justify-center">
          <img
            src={doc.dataUrl}
            alt={doc.name}
            className="max-h-[60vh] max-w-full rounded-lg border border-border/60 object-contain"
          />
        </div>
      ) : doc.kind === 'tooLarge' ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
          <p className="text-xs font-medium text-foreground">
            {t(
              'imShell.groupWorkspace.tooLargeTitle',
              'This file is too large for inline preview ({{size}}).',
              { size: formatImFileBytes(doc.bytes) }
            )}
          </p>
          <p className="text-2xs text-muted-foreground">
            {t(
              'imShell.groupWorkspace.tooLargeHint',
              'Preview limit is {{limit}}. Open it in your system app instead.',
              { limit: formatImFileBytes(doc.limitBytes) }
            )}
          </p>
          {doc.canOpenInSystem !== false ? (
            <Button type="button" variant="outline" size="xs" onClick={onOpenExternal}>
              <ExternalLink className="size-3" />
              {t('imShell.groupWorkspace.openInSystem', 'Open in system app')}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
          <p className="text-xs font-medium text-foreground">
            {t(
              'imShell.groupWorkspace.unsupportedPreview',
              'Inline preview is not available for this file type.'
            )}
          </p>
          {doc.canOpenInSystem !== false ? (
            <Button type="button" variant="outline" size="xs" onClick={onOpenExternal}>
              <ExternalLink className="size-3" />
              {t('imShell.groupWorkspace.openInSystem', 'Open in system app')}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  )
}
