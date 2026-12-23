import React from 'react'
import { useTranslation } from 'react-i18next'
import { CaretRight, WarningCircle } from '@phosphor-icons/react'
import { cn } from '@/ui-shared-utils'
import { Skeleton } from '@/admin-web-components'
import { menuLinkId, sectionTitleId } from './openSection'
import type { Blocker, PendingChange } from './settingsDiff'
import { FIRST_SECTION, SECTIONS, sectionOf, type SectionId } from './settingSections'

// Why the menu marks a section (AC-6).
type SectionMark = 'changed' | 'blocked'

// Which sections the menu marks. What stops Save wins over "changed", so it is written last.
export function sectionMarks({
  changes,
  blockers,
  policiesDirty,
  pageDirty,
}: {
  changes: PendingChange[]
  blockers: Blocker[]
  policiesDirty: boolean
  pageDirty: boolean
}): Partial<Record<SectionId, SectionMark>> {
  const marks: Partial<Record<SectionId, SectionMark>> = {}
  if (policiesDirty) marks['rider-pay'] = 'changed'
  if (pageDirty) marks['public-pages'] = 'changed'
  for (const change of changes) marks[sectionOf[change.key]] = 'changed'
  for (const key of blockers.flatMap((blocker) => blocker.keys)) marks[sectionOf[key]] = 'blocked'
  return marks
}

type Props = {
  open: SectionId | null
  // `Partial<Record<…>>` = an object with a value for some of the sections: those with something to say.
  marks: Partial<Record<SectionId, SectionMark>>
}

// The menu of the settings page (spec 0102, AC-1 to AC-3 and AC-6): beside the section on a wide window, a page of its
// own on a phone. Plain links to an address, so Back, Forward and a reload work without any code here.
export function SectionMenu({ open, marks }: Props) {
  const { t } = useTranslation()
  return (
    <nav
      aria-label={t('settings.page.sectionsNav')}
      className={cn(
        // Never taller than the window less the SOS strip, the page's title and the save bar; it then scrolls inside itself.
        '-m-1 p-1 lg:sticky lg:top-[calc(var(--alerts-height,0px)_+_1rem)] lg:max-h-[calc(100svh_-_var(--alerts-height,0px)_-_var(--save-bar-height,0px)_-_6rem)] lg:self-start lg:overflow-y-auto',
        open !== null && 'max-lg:hidden',
      )}
    >
      <ul className="max-lg:divide-y max-lg:border-y">
        {SECTIONS.map((section) => {
          const mark = marks[section.id]
          return (
            <li key={section.id}>
              <a
                id={menuLinkId(section.id)}
                href={`#${section.id}`}
                aria-current={open === section.id ? 'true' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-md text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-lg:min-h-12 max-lg:font-semibold lg:px-3 lg:py-1.5',
                  open === section.id && 'bg-accent font-semibold',
                  // With no section in the address the first one shows on a wide window: marked by sight only.
                  open === null && section.id === FIRST_SECTION && 'lg:bg-accent lg:font-semibold',
                )}
              >
                <span className="min-w-0 flex-1">{t(section.titleKey)}</span>
                {mark === 'blocked' ? (
                  <WarningCircle aria-hidden="true" className="size-4 shrink-0 text-destructive" />
                ) : mark === 'changed' ? (
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-foreground" />
                ) : null}
                {mark ? <span className="sr-only">{t(`settings.page.mark.${mark}`)}</span> : null}
                <CaretRight aria-hidden="true" className="size-4 shrink-0 lg:hidden" />
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

// Grey boxes under the section's own title while the settings load for the first time (AC-15).
export function SectionSkeleton({ open }: { open: SectionId | null }) {
  const { t } = useTranslation()
  const id = open ?? FIRST_SECTION
  const section = SECTIONS.find((candidate) => candidate.id === id)
  return (
    <div className={open === null ? 'max-lg:hidden' : undefined}>
      <h2 id={sectionTitleId(id)} tabIndex={-1} className="mb-6 text-2xl font-semibold focus:outline-none">
        {section ? t(section.titleKey) : null}
      </h2>
      <div role="status" className="max-w-[45rem] space-y-4">
        <span className="sr-only">{t('settings.page.loading')}</span>
        {[1, 2, 3, 4].map((box) => (
          <Skeleton key={box} className="h-16 w-full" />
        ))}
      </div>
    </div>
  )
}
