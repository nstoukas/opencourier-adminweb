import React from 'react'
import { useTranslation } from 'react-i18next'
import { CaretRight, WarningCircle } from '@phosphor-icons/react'
import { cn } from '@/ui-shared-utils'
import { menuLinkId, type SectionMark } from './openSection'
import { FIRST_SECTION, SECTIONS, type SectionId } from './settingSections'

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
        // Never taller than the window less the SOS strip and the save bar; it then scrolls inside itself.
        '-m-1 p-1 lg:sticky lg:top-[calc(var(--alerts-height,0px)_+_1rem)] lg:max-h-[calc(100svh_-_var(--alerts-height,0px)_-_var(--save-bar-height,0px)_-_2rem)] lg:self-start lg:overflow-y-auto',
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
