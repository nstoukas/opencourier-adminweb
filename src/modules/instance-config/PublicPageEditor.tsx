import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Label,
  Skeleton,
  Textarea,
} from '@/admin-web-components'
import { focusSection, useSection } from './openSection'
import { sectionInHash } from './settingSections'

// Loaded when a preview is first drawn, so the settings page opens without the markdown library (row 442).
const MarkdownPreview = dynamic(() => import('@/components/MarkdownPreview'), {
  loading: () => <Skeleton className="h-40 w-full" />,
})

type Props = {
  title: string
  value: string
  // Whether the text differs from the saved one: Cancel then asks first (spec 0102, AC-13).
  dirty: boolean
  placeholder: string
  isSaving: boolean
  onChange: (value: string) => void
  onSave: () => void
  onCancel: () => void
}

// The editor for one public page (courier rules, about the co-op, terms, privacy): markdown on
// the left, a live preview on the right, its own Save (spec 0010, AC-8). Same behaviour as the
// four copies it replaces on the old page.
// `title` and `placeholder` arrive already in the reader's language (the page translates them).
export function PublicPageEditor({ title, value, dirty, placeholder, isSaving, onChange, onSave, onCancel }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // The browser's Back can change the section under the open question: it closes, and the draft stays.
  const { isOpen } = useSection('public-pages')
  useEffect(() => {
    if (!isOpen) setAsking(false)
  }, [isOpen])
  return (
    <div>
      <h3 className="pb-2 text-lg font-semibold">{t('settings.publicPageEditor.editing', { title })}</h3>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor="public-page-content" className="mb-2 block">
            {t('settings.publicPageEditor.content')}
          </Label>
          <Textarea
            id="public-page-content"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-96 resize-none bg-background px-4 py-3 font-mono"
            placeholder={placeholder}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t('settings.publicPageEditor.hint')}
          </p>
        </div>
        <div className="min-w-0">
          <h4 className="mb-2 text-sm font-medium">{t('settings.publicPageEditor.preview')}</h4>
          <div className="prose prose-sm h-96 max-w-none overflow-y-auto rounded-md border border-border bg-background p-4">
            {value ? (
              <MarkdownPreview text={value} />
            ) : (
              <p className="text-muted-foreground">{t('settings.publicPageEditor.empty')}</p>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <Button type="button" onClick={onSave} disabled={isSaving}>
          {isSaving ? t('common.saving') : t('common.save')}
        </Button>
        <Button
          ref={cancelRef}
          type="button"
          variant="secondary"
          disabled={isSaving}
          onClick={() => (dirty ? setAsking(true) : onCancel())}
        >
          {t('common.cancel')}
        </Button>
      </div>

      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            // Radix does not return focus here (adminweb AGENTS.md).
            event.preventDefault()
            if (isOpen) cancelRef.current?.focus()
            else focusSection(sectionInHash(window.location.hash) ?? null, 'public-pages')
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.publicPageEditor.leaveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('settings.publicPageEditor.leaveText')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="max-md:min-h-12">{t('settings.publicPageEditor.keepEditing')}</AlertDialogCancel>
            <Button type="button" variant="destructive" className="max-md:min-h-12" onClick={onCancel}>
              {t('settings.publicPageEditor.leave')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
