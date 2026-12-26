import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  NativeSelect,
  Spinner,
  useToast,
} from '@/admin-web-components'
import { useChangeWeatherSupplementEndMutation, useSwitchOnWeatherSupplementMutation } from '@/api/weatherSupplementApi'
import type { HarshWeather, WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '@/i18n/shownMessage'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { athensWallTime, athensWallTimeToIso } from '@/modules/deliveries/utils/finishForRider'
import { athensDateTime, athensToday } from '@/modules/dispatch-stop/dispatchStopDisplay'
import { EndTimeFields, type TypedEnd } from './EndTimeFields'
import { stateRefusal } from './stateRefusal'
import { WEATHER_KEYS } from './weatherSupplementDisplay'

const DAY_MS = 24 * 60 * 60 * 1000
// The second press of a double click comes sooner than this, so it can't answer a question nobody has read.
const READ_FIRST_MS = 700

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  // The period whose end time is changed, or null to switch the supplement on.
  period: WeatherSupplementPeriodAdminDto | null
  // What a new period would start with.
  percentSetting: number
  // The newest answer is still on its way; saving waits for it.
  checking: boolean
  // The change went in.
  onDone: () => void
  // Someone else changed the state first: the dialog closes and the panel says so.
  onRefused: (message: ShownMessage) => void
  // Where the keyboard goes when the dialog has closed.
  onCloseAutoFocus: () => void
}

// Spec 0112 (AC-2, AC-4): switch the supplement on, or set, move or remove its end time. All times are Athens time.
export function WeatherSupplementDialog(props: Props) {
  const { open, onOpenChange, period, percentSetting, checking, onDone, onRefused, onCloseAutoFocus } = props
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const { errorText } = useServerText()
  const [switchOn, switchingOn] = useSwitchOnWeatherSupplementMutation()
  const [changeEnd, changingEnd] = useChangeWeatherSupplementEndMutation()
  const busy = switchingOn.isLoading || changingEnd.isLoading
  const [weather, setWeather] = useState<HarshWeather>('RAIN')
  const [end, setEnd] = useState<TypedEnd>({ has: false, date: '', time: '' })
  // The far end the admin was asked about, as an ISO time. Another end asks again.
  const [askedAbout, setAskedAbout] = useState<string | null>(null)
  const askedAt = useRef(0)
  // Whether the admin has changed the end time boxes since the dialog opened.
  const typed = useRef(false)
  const [error, setError] = useState<ShownMessage | null>(null)

  // Starts clean at each opening.
  useEffect(() => {
    if (!open) return
    typed.current = false
    setWeather('RAIN')
    setAskedAbout(null)
    setError(null)
  }, [open])

  // The end time in force. When another admin moves it meanwhile, untouched boxes follow, so Save can't put the old one
  // back; boxes the admin has typed in stay as typed.
  const endsAt = period?.endsAt ?? null
  const isChange = period !== null
  useEffect(() => {
    if (!open || typed.current) return
    const [date, time] = endsAt ? athensWallTime(new Date(endsAt)).split('T') : []
    setEnd({ has: isChange, date: date ?? athensToday(), time: time ?? '' })
  }, [open, endsAt, isChange])

  const isValid = !end.has || (end.date !== '' && end.time !== '')
  const endIso = end.has && isValid ? athensWallTimeToIso(`${end.date}T${end.time}`) : null
  // An end more than a day away is most often a wrong date, so it is asked about once.
  const asking = askedAbout !== null && askedAbout === endIso

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!isValid || busy || checking) return
    setError(null)
    if (endIso && !asking && new Date(endIso).getTime() - Date.now() > DAY_MS) {
      setAskedAbout(endIso)
      askedAt.current = Date.now()
      return
    }
    if (asking && Date.now() - askedAt.current < READ_FIRST_MS) return
    const endsOn = end.has ? { date: end.date, time: end.time } : null
    try {
      if (period) await changeEnd({ id: period.id, endsOn }).unwrap()
      else await switchOn({ weather, endsOn }).unwrap()
    } catch (err: unknown) {
      const refused = stateRefusal(err)
      if (refused) {
        onRefused(refused)
        onOpenChange(false)
        return
      }
      // The server's own words when it sent some, else our sentence, kept as its key so it is translated when drawn.
      const fallback = 'weatherSupplement.saveFailed'
      const words = errorText(err, fallback)
      setAskedAbout(null)
      setError(words === fallback ? keyMessage(fallback) : textMessage(words))
      return
    }
    toast({ title: t(period ? 'weatherSupplement.dialog.endChanged' : 'weatherSupplement.dialog.switchedOn') })
    onDone()
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || !busy) onOpenChange(next)
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          // Radix does not return focus here (adminweb AGENTS.md).
          event.preventDefault()
          onCloseAutoFocus()
        }}
      >
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{t(period ? 'weatherSupplement.changeEnd' : 'weatherSupplement.dialog.titleOn')}</DialogTitle>
            <DialogDescription>
              {period
                ? t('weatherSupplement.dialog.descriptionEnd')
                : t('weatherSupplement.dialog.descriptionOn', { percent: percentSetting })}
            </DialogDescription>
          </DialogHeader>

          {error ? (
            <p role="alert" className="mt-3 text-sm font-medium text-destructive">
              {showMessage(error, t)}
            </p>
          ) : null}

          <div className="space-y-3 py-4">
            {period ? null : (
              <div className="space-y-1">
                <Label htmlFor="weather">{t('weatherSupplement.dialog.weather')}</Label>
                <NativeSelect
                  id="weather"
                  value={weather}
                  onChange={(event) => setWeather(event.target.value as HarshWeather)}
                >
                  {(Object.keys(WEATHER_KEYS) as HarshWeather[]).map((value) => (
                    <option key={value} value={value}>
                      {t(WEATHER_KEYS[value])}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            <EndTimeFields
              end={end}
              onChange={(next) => {
                typed.current = true
                setEnd(next)
              }}
            />
            {asking && endIso ? (
              <p role="alert" className="rounded-md border border-warning-foreground/20 bg-warning-soft p-3 text-sm">
                {t('weatherSupplement.dialog.farEnd', { time: athensDateTime(endIso, language) })}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!isValid || busy || checking}>
              {busy ? <Spinner className="mr-2" /> : null}
              {asking
                ? t('weatherSupplement.dialog.farEndYes')
                : t(period ? 'weatherSupplement.dialog.save' : 'weatherSupplement.switchOn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
