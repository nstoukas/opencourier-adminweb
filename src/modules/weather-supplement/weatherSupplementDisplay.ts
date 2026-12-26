import type { TFunction } from 'i18next'
import type { HarshWeather, WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import type { Language } from '@/i18n/language'
import { athensDateTime, athensEnd } from '@/modules/dispatch-stop/dispatchStopDisplay'

// The weathers in the order the dialog lists them. `Record<HarshWeather, string>` makes TypeScript refuse a missing one.
export const WEATHER_KEYS: Record<HarshWeather, string> = {
  RAIN: 'weatherSupplement.weather.RAIN',
  WIND: 'weatherSupplement.weather.WIND',
  COLD_SNOW: 'weatherSupplement.weather.COLD_SNOW',
  HEAT: 'weatherSupplement.weather.HEAT',
  OTHER: 'weatherSupplement.weather.OTHER',
}

// "Harsh weather supplement: on (rain), +20%, until 17:00". "Other" says nothing in brackets, so it is left out, and so is
// the end when there is none.
export function onSentence(
  t: TFunction,
  language: Language,
  period: Pick<WeatherSupplementPeriodAdminDto, 'weather' | 'percent' | 'endsAt'>,
): string {
  const { weather, percent, endsAt } = period
  const sentence =
    weather === 'OTHER'
      ? t('weatherSupplement.onOther', { percent })
      : t('weatherSupplement.on', { percent, weather: t(`server.enum.harshWeather.${weather}`, { defaultValue: weather }) })
  if (!endsAt) return sentence
  return t('weatherSupplement.withEnd', { sentence, time: athensEnd(new Date().toISOString(), endsAt, language) })
}

// How a period ended, or that it is on. One that reached its planned end has no `endedAt`.
export function periodEnd(t: TFunction, language: Language, period: WeatherSupplementPeriodAdminDto): string {
  if (period.endedAt) {
    const time = athensDateTime(period.endedAt, language)
    return period.endedBy ? t('weatherSupplement.periods.switchedOffBy', { time, user: period.endedBy }) : time
  }
  if (period.endsAt && new Date(period.endsAt).getTime() <= Date.now()) {
    return t('weatherSupplement.periods.endedBySelf', { time: athensDateTime(period.endsAt, language) })
  }
  return t('weatherSupplement.periods.onNow')
}

// AC-4: one kept change of the end time, "Sat 26 Dec, 15:10, Eleni: from 17:00 to no end time".
export function endChangeLine(
  t: TFunction,
  language: Language,
  change: WeatherSupplementPeriodAdminDto['endChanges'][number],
): string {
  const end = (iso: string | null) => (iso ? athensDateTime(iso, language) : t('weatherSupplement.periods.noEnd'))
  return t('weatherSupplement.periods.endChange', {
    time: athensDateTime(change.at, language),
    user: change.by,
    from: end(change.from),
    to: end(change.to),
  })
}
