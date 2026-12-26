import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetWeatherSupplementPeriodsQuery } from '@/api/weatherSupplementApi'
import { LoadNotice } from '@/components/LoadNotice'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat } from '@/i18n/useFormat'
import { athensDateTime } from '@/modules/dispatch-stop/dispatchStopDisplay'
import type { WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { WEATHER_KEYS, endChangeLine, periodEnd } from './weatherSupplementDisplay'

// The record (spec 0112, AC-4 and AC-20): the latest 50 periods, who switched each, and every change of an end time. Folded
// away under the panel, and read only when opened. `current` is the period the panel above shows as on, or null.
export function WeatherSupplementPeriods({ current }: { current: WeatherSupplementPeriodAdminDto | null }) {
  const { t } = useTranslation()
  const { language } = useFormat()
  const [open, setOpen] = useState(false)
  const pageVisible = usePageVisible()
  // Asked again each minute while open, like the panel above it, so the two never disagree for long.
  const query = useGetWeatherSupplementPeriodsQuery(undefined, {
    skip: !open,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    pollingInterval: open && pageVisible ? 60_000 : 0,
  })
  // When the panel changes (switched off, a new end time, the end reached), ask at once, so the list never says "on now"
  // under a panel that says "off".
  const { refetch, isUninitialized } = query
  const shown = current ? `${current.id} ${current.endsAt}` : 'off'
  const lastShown = useRef(shown)
  useEffect(() => {
    if (lastShown.current === shown) return
    lastShown.current = shown
    if (!isUninitialized) void refetch()
  }, [shown, isUninitialized, refetch])
  const periods = query.data
  return (
    // <details> is the browser's own fold: <summary> is always shown, the rest when it is open.
    <details className="text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer underline underline-offset-2 max-md:py-3">
        {t('weatherSupplement.periods.title')}
      </summary>
      <div className="mt-2 space-y-2">
        <LoadNotice query={query} failed={t('weatherSupplement.periods.loadFailed')} />
        {periods === undefined ? (
          query.error === undefined ? (
            <p className="text-muted-foreground">{t('common.loading')}</p>
          ) : null
        ) : periods.length === 0 ? (
          <p className="text-muted-foreground">{t('weatherSupplement.periods.none')}</p>
        ) : (
          <div className="max-h-96 overflow-auto" tabIndex={0} role="region" aria-label={t('weatherSupplement.periods.title')}>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 pr-3 font-medium">{t('weatherSupplement.periods.columnFrom')}</th>
                  <th className="py-2 pr-3 font-medium">{t('weatherSupplement.periods.columnBy')}</th>
                  <th className="py-2 pr-3 font-medium">{t('weatherSupplement.periods.columnWeather')}</th>
                  <th className="py-2 pr-3 font-medium">{t('weatherSupplement.periods.columnPercent')}</th>
                  <th className="py-2 font-medium">{t('weatherSupplement.periods.columnEnd')}</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((period) => (
                  <tr key={period.id} className="border-b border-border align-top last:border-b-0">
                    <td className="py-2 pr-3 sm:whitespace-nowrap">{athensDateTime(period.startsAt, language)}</td>
                    <td className="py-2 pr-3">{period.startedBy}</td>
                    <td className="py-2 pr-3">{t(WEATHER_KEYS[period.weather], { defaultValue: period.weather })}</td>
                    <td className="py-2 pr-3 tabular-nums">+{period.percent}%</td>
                    <td className="py-2">
                      {periodEnd(t, language, period)}
                      {period.endChanges.length > 0 ? (
                        <ul className="text-muted-foreground">
                          {period.endChanges.map((change) => (
                            <li key={change.at}>{endChangeLine(t, language, change)}</li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  )
}
