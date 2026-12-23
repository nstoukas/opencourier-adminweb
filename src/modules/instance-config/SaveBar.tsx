import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/admin-web-components'
import { sectionOf } from './settingSections'
import type { Blocker, PendingChange, SettingKey } from './settingsDiff'

type Props = {
  changes: PendingChange[]
  blockers: Blocker[]
  isSaving: boolean
  // Why the last save was refused, until the next try, Discard or edit.
  saveError?: string | null
  // Leads to a setting's own control, wherever it stands.
  onGoTo: (key: SettingKey) => void
  onDiscard: () => void
  onSave: () => void
}

// The bar at the bottom of the co-op settings page (spec 0010, AC-3, AC-4, AC-14; spec 0102, AC-7, AC-8): what stops Save,
// and every change of every section not saved yet as "Label old → new", each a link to its box. Hidden while nothing
// changed. It sticks to the bottom of the window so it stays in sight while you scroll.
export function SaveBar({ changes, blockers, isSaving, saveError, onGoTo, onDiscard, onSave }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // `count` picks the plural form ("1 unsaved change", "2 unsaved changes").
  const count = t('settings.bar.count', { count: changes.length })
  const shown = changes.length > 0
  const showBlockers = shown && blockers.length > 0
  const bar = useRef<HTMLDivElement>(null)

  // Its height, for the menu, and as the document's scroll padding: a box reached with Tab then stops above the bar.
  useEffect(() => {
    const element = bar.current
    const { style } = document.documentElement
    if (!shown || !element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const height = `${element.getBoundingClientRect().height}px`
      style.setProperty('--save-bar-height', height)
      style.scrollPaddingBottom = height
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      style.removeProperty('--save-bar-height')
      style.scrollPaddingBottom = ''
    }
  }, [shown])

  const link = (key: SettingKey, words: ReactNode) => (
    <a
      href={`#${sectionOf[key]}`}
      onClick={(event) => {
        // A click that opens a new tab leaves this page where it is.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        onGoTo(key)
      }}
      className="rounded-sm underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:py-1"
    >
      {words}
    </a>
  )

  return (
    <>
      {/* role="status" makes a screen reader announce the reasons when they appear. It is always
          on the page: a live region that appears together with its text is often not announced,
          and the disabled Save cannot take focus to have its aria-describedby read. */}
      <div role="status" className="sr-only">
        {showBlockers
          ? t('settings.bar.blockedSr', { reasons: blockers.map((blocker) => blocker.text).join('; ') })
          : ''}
      </div>
      {shown && (
        // The negative margins cancel the page's padding (DefaultLayout) so the bar spans the content and ends at its foot;
        // `mt-auto` pushes it down to the window's foot under a short section.
        <div
          ref={bar}
          data-testid="save-bar"
          className="sticky bottom-0 z-10 -mx-4 -mb-12 mt-auto border-t border-border bg-background px-4 py-3 shadow-sm lg:-mx-8 lg:px-8"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="max-h-[30svh] min-w-0 space-y-2 overflow-y-auto p-1 text-sm">
              {saveError ? (
                <p role="alert" className="font-medium text-destructive">
                  {saveError}
                </p>
              ) : null}
              {showBlockers && (
                <div id="save-all-blockers" className="text-destructive">
                  <p>{t('settings.bar.blockedTitle')}</p>
                  <ul className="list-disc pl-5 max-md:leading-7">
                    {blockers.map((blocker) => (
                      <li key={blocker.text}>{blocker.keys[0] ? link(blocker.keys[0], blocker.text) : blocker.text}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <p className="font-semibold text-foreground">
                  {count}
                  {':'}
                </p>
                <ul className="mt-1 flex flex-col gap-0.5 text-muted-foreground max-md:leading-7">
                  {changes.map((change) => (
                    <li key={change.key} className="break-words">
                      <span className="text-foreground">{link(change.key, change.label)}</span>{' '}
                      {change.key === 'region' ? (
                        t('settings.bar.redrawn')
                      ) : (
                        <>
                          {change.from} <span aria-hidden="true">{'→'}</span>
                          <span className="sr-only">{t('settings.bar.changesTo')}</span> {change.to}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 max-md:[&_button]:min-h-12">
              <Button type="button" variant="secondary" onClick={onDiscard} disabled={isSaving}>
                {t('settings.bar.discard')}
              </Button>
              <Button
                type="button"
                onClick={onSave}
                disabled={isSaving || blockers.length > 0}
                aria-describedby={showBlockers ? 'save-all-blockers' : undefined}
              >
                {isSaving ? t('common.saving') : t('common.saveChanges')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
