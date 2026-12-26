import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { CloudRain } from '@phosphor-icons/react'
import { useFormat } from '@/i18n/useFormat'
import { onSentence } from './weatherSupplementDisplay'
import { useWeatherSupplement } from './useWeatherSupplement'

// Spec 0112 (AC-20): one line on every page while the harsh weather supplement is on, so nobody forgets it. For admins and
// dispatchers. A failed refresh keeps the last line; the Dispatch panel is where a failure is said.
export function WeatherSupplementLine() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const { current } = useWeatherSupplement()
  // `role="status"` reads out what is put in it, so the box itself is always there.
  return (
    <div role="status" className="shrink-0" data-testid="weather-supplement-line">
      {current ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning-foreground/20 bg-warning-soft px-4 py-2 text-sm lg:px-8">
          <CloudRain aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 font-medium">{onSentence(t, language, current)}</span>
          <Link href="/" className="underline underline-offset-2 max-md:py-3">
            {t('dispatchStop.line.open')}
          </Link>
        </p>
      ) : null}
    </div>
  )
}
