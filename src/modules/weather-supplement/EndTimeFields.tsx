import React from 'react'
import { useTranslation } from 'react-i18next'
import { Input, Label } from '@/admin-web-components'

// An end time as it is typed: whether there is one, its date (YYYY-MM-DD) and its time (HH:mm), in Athens time.
export type TypedEnd = { has: boolean; date: string; time: string }

// The end time's tick and its two boxes (spec 0112, AC-2 and AC-4).
export function EndTimeFields({ end, onChange }: { end: TypedEnd; onChange: (end: TypedEnd) => void }) {
  const { t } = useTranslation()
  return (
    <>
      <div className="flex items-center gap-2">
        <input
          id="weather-has-end"
          type="checkbox"
          className="h-4 w-4"
          checked={end.has}
          onChange={(event) => onChange({ ...end, has: event.target.checked })}
        />
        <Label htmlFor="weather-has-end">{t('weatherSupplement.dialog.hasEnd')}</Label>
      </div>
      {end.has ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="weather-end-date">{t('weatherSupplement.dialog.endsOn')}</Label>
            {/* Without a last day, Chrome takes a year of six digits. */}
            <Input
              id="weather-end-date"
              type="date"
              max="9999-12-31"
              value={end.date}
              onChange={(e) => onChange({ ...end, date: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="weather-end-time">{t('weatherSupplement.dialog.at')}</Label>
            <Input id="weather-end-time" type="time" value={end.time} onChange={(e) => onChange({ ...end, time: e.target.value })} />
          </div>
        </div>
      ) : null}
    </>
  )
}
