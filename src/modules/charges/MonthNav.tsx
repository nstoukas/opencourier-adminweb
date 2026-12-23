import React from 'react'
import { useTranslation } from 'react-i18next'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { Button } from '@/admin-web-components'
import { toLanguage } from '@/i18n/language'
import { FIRST_MONTH, currentAthensMonth, monthTitle, shiftMonth } from '@/utils/athensMonth'

// The month a charges page shows, between two arrows (spec 0103, AC-10). None leads past this month in Athens, where
// nothing has been charged yet. Months are YYYY-MM, so comparing them as text compares them in time.
export function MonthNav({ month, onMonth }: { month: string; onMonth: (month: string) => void }) {
  // useTranslation gives t, which looks a key up in the reader's language, and i18n, which says which language that is.
  const { t, i18n } = useTranslation()

  const arrow = (delta: -1 | 1, off: boolean, label: string, icon: React.ReactNode) => (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      title={label}
      // aria-disabled, not disabled: an arrow that reaches its end under the keyboard keeps the keyboard's place.
      aria-disabled={off}
      className="size-9 p-0 aria-disabled:cursor-default aria-disabled:opacity-50 max-md:size-12"
      onClick={() => {
        if (!off) onMonth(shiftMonth(month, delta))
      }}
    >
      {icon}
    </Button>
  )

  return (
    <nav aria-label={t('charges.overview.monthNav')} className="mb-6 flex items-center gap-2">
      {arrow(-1, month <= FIRST_MONTH, t('charges.previous'), <CaretLeft aria-hidden="true" className="size-4" />)}
      <h2 className="min-w-[10rem] text-center text-lg font-semibold" aria-live="polite">
        {monthTitle(month, toLanguage(i18n.language))}
      </h2>
      {arrow(1, month >= currentAthensMonth(), t('charges.next'), <CaretRight aria-hidden="true" className="size-4" />)}
    </nav>
  )
}
