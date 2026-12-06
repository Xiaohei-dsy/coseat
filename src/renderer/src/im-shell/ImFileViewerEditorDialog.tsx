import React, { useCallback, useState } from 'react'
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RotateCcw
} from 'lucide-react'
import { toast } from 'sonner'
import { isMac } from '@/app-shell/chrome/app-window-chrome'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { formatImFileBytes, type ImFileDocument, ImFileViewerBody } from './ImFileViewerBody'

export type { ImFileDocument } from './ImFileViewerBody'

function isEditableDocument(
  doc: ImFileDocument | null
): doc is Extract<ImFileDocument, { kind: 'markdown' | 'text' }> {
  return doc !== null && (doc.kind === 'markdown' || doc.kind === 'text') && doc.readOnly !== true
}

function ImFileViewerEditorSession({
  open,
  loading,
  doc,
  error,
  onSave,
  onOpenChange
}: {
  open: boolean
  loading: boolean
  doc: ImFileDocument | null
  error: string | null
  onSave?: (content: string) => Promise<ImFileDocument | void>
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const editable = isEditableDocument(doc) && Boolean(onSave)
  const docContent = doc && (doc.kind === 'markdown' || doc.kind === 'text') ? doc.content : ''

  const [draft, setDraft] = useState(docContent)
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>(() =>
    doc?.kind === 'text' && editable ? 'edit' : 'preview'
  )
  const [saving, setSaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const isDirty = editable && draft !== docContent

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!editable || !onSave || !isDirty || saving) {
      return true
    }
    setSaving(true)
    let succeeded = false
    try {
      await onSave(draft)
      succeeded = true
      setConfirmDiscard(false)
      toast.success(t('imShell.fileDialog.saved', 'File saved'))
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : String(saveError))
    }
    setSaving(false)
    return succeeded
  }, [draft, editable, isDirty, onSave, saving, t])

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        onOpenChange(true)
        return
      }
      if (isDirty) {
        setConfirmDiscard(true)
        return
      }
      setConfirmDiscard(false)
      onOpenChange(false)
    },
    [isDirty, onOpenChange]
  )

  const handleDiscardAndClose = useCallback(() => {
    setDraft(docContent)
    setConfirmDiscard(false)
    onOpenChange(false)
  }, [docContent, onOpenChange])

  const handleSaveAndClose = useCallback(async () => {
    const ok = await handleSave()
    if (ok) {
      onOpenChange(false)
    }
  }, [handleSave, onOpenChange])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (!editable || !isDirty || saving) {
        return
      }
      const primary = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      if (primary && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void handleSave()
      }
    },
    [editable, handleSave, isDirty, saving]
  )

  const handleCopyPath = async () => {
    if (!doc) {
      return
    }
    try {
      await window.api.ui.writeClipboardText(doc.fullPath)
      toast.success(t('imShell.groupWorkspace.pathCopied', 'Path copied'))
    } catch {
      toast.error(t('imShell.groupWorkspace.copyFailed', 'Could not copy path'))
    }
  }

  const handleOpenExternal = () => {
    if (!doc || doc.canOpenInSystem === false) {
      return
    }
    void window.api.shell.openPath(doc.fullPath, LOCAL_EXECUTION_HOST_ID)
  }

  const saveShortcut = isMac ? '⌘S' : 'Ctrl+S'

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent
        size="default"
        scrollable
        showCloseButton
        data-slot="im-file-viewer-editor-dialog"
        onKeyDown={handleKeyDown}
        className="max-h-[84vh] sm:max-w-[780px]"
      >
        <DialogHeader>
          <div className="flex items-start justify-between gap-3 pr-7">
            <div className="min-w-0 flex-1">
              <DialogTitle>
                <span className="flex items-center gap-2">
                  {doc?.kind === 'image' ? (
                    <ImageIcon className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="truncate">
                    {doc?.name ?? t('imShell.groupWorkspace.previewTitle', 'File preview')}
                  </span>
                  {isDirty ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-warning/15 px-2 py-0.5 text-2xs font-medium text-foreground">
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-status-warning"
                      />
                      {t('imShell.fileDialog.unsaved', 'Unsaved')}
                    </span>
                  ) : null}
                </span>
              </DialogTitle>
              {doc ? (
                <DialogDescription>
                  <span className="mt-0.5 block truncate font-mono text-2xs">
                    {doc.relativePath} · {formatImFileBytes(doc.bytes)}
                  </span>
                </DialogDescription>
              ) : null}
            </div>

            {editable ? (
              <div
                role="tablist"
                aria-label={t('imShell.fileDialog.modeAria', 'File view mode')}
                className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border/75 bg-muted/45 p-0.5 select-none"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'preview'}
                  data-im-file-mode="preview"
                  onClick={() => setViewMode('preview')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                    viewMode === 'preview'
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Eye className="size-3" />
                  {t('imShell.fileDialog.previewTab', 'Preview')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'edit'}
                  data-im-file-mode="edit"
                  onClick={() => setViewMode('edit')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                    viewMode === 'edit'
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Pencil className="size-3" />
                  {t('imShell.fileDialog.editTab', 'Edit')}
                </button>
              </div>
            ) : null}
          </div>
        </DialogHeader>

        {confirmDiscard ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-status-warning/40 bg-status-warning/10 px-3 py-2 text-xs">
            <span className="font-medium text-foreground">
              {t(
                'imShell.fileDialog.unsavedConfirm',
                'You have unsaved changes. Save before closing?'
              )}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setConfirmDiscard(false)}
              >
                {t('imShell.fileDialog.keepEditing', 'Keep editing')}
              </Button>
              <Button type="button" variant="outline" size="xs" onClick={handleDiscardAndClose}>
                {t('imShell.fileDialog.discardChanges', 'Discard')}
              </Button>
              <Button
                type="button"
                size="xs"
                disabled={saving}
                onClick={() => void handleSaveAndClose()}
              >
                {t('imShell.fileDialog.saveAndClose', 'Save & close')}
              </Button>
            </div>
          </div>
        ) : null}

        <ImFileViewerBody
          loading={loading}
          error={error}
          doc={doc}
          draft={draft}
          viewMode={viewMode}
          editable={editable}
          onDraftChange={setDraft}
          onOpenExternal={handleOpenExternal}
        />

        <DialogFooter>
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {doc ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopyPath()}
                  >
                    <Copy className="size-3.5" />
                    {t('imShell.groupWorkspace.copyPath', 'Copy path')}
                  </Button>
                  {doc.canOpenInSystem !== false ? (
                    <Button type="button" variant="outline" size="sm" onClick={handleOpenExternal}>
                      <ExternalLink className="size-3.5" />
                      {t('imShell.groupWorkspace.openInSystem', 'Open in system app')}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              {isDirty ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => {
                      setDraft(docContent)
                      setConfirmDiscard(false)
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    {t('imShell.fileDialog.discardChanges', 'Discard')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    data-slot="im-file-editor-save"
                    disabled={saving}
                    onClick={() => void handleSave()}
                  >
                    {saving ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <Check className="size-3.5" />
                    )}
                    {t('imShell.fileDialog.saveButton', 'Save ({{shortcut}})', {
                      shortcut: saveShortcut
                    })}
                  </Button>
                </>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDialogOpenChange(false)}
              >
                {t('imShell.fileDialog.close', 'Close')}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ImFileViewerEditorDialog({
  open,
  loading,
  document: doc,
  error,
  onSave,
  onOpenChange
}: {
  open: boolean
  loading: boolean
  document: ImFileDocument | null
  error: string | null
  onSave?: (content: string) => Promise<ImFileDocument | void>
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const sessionKey = open && doc ? `${doc.fullPath}\0${doc.kind}` : 'closed'
  return (
    <ImFileViewerEditorSession
      key={sessionKey}
      open={open}
      loading={loading}
      doc={doc}
      error={error}
      onSave={onSave}
      onOpenChange={onOpenChange}
    />
  )
}
