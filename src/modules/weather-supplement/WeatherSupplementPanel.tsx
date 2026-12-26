import React, { useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { CloudRain } from '@phosphor-icons/react'
import { Button, Spinner, useToast } from '@/admin-web-components'
import { useSwitchOffWeatherSupplementMutation } from '@/api/weatherSupplementApi'
import type { WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { LoadNotice } from '@/components/LoadNotice'
import { showMessage, type ShownMessage } from '@/i18n/shownMessage'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { useIsAdmin } from '@/modules/auth/role'
import { cn } from '@/ui-shared-utils'
import { stateRefusal } from './stateRefusal'
import { useWeatherSupplement } from './useWeatherSupplement'
import { WeatherSupplementDialog } from './WeatherSupplementDialog'
import { WeatherSupplementPeriods } from './WeatherSupplementPeriods'
import { onSentence } from './weatherSupplementDisplay'

// A line under the state: the new percentage waits for the next period (AC-5), or, at 0, where to set one (AC-1).
function PercentNote({
  current,
  percentSetting,
}: {
  current: WeatherSupplementPeriodAdminDto | null
  percentSetting: number
}) {
  const { t } = useTranslation()
  const isAdmin = useIsAdmin()
  if (current) {
    if (percentSetting === current.percent) return null
    return <p className="text-muted-foreground">{t('weatherSupplement.nextTime', { percent: percentSetting })}</p>
  }
  // Only an admin can open the settings.
  if (!isAdmin || percentSetting > 0) return null
  return (
    <Link href="/instance-configuration#rider-pay" className="underline underline-offset-2 max-md:py-3">
      {t('weatherSupplement.setPercent')}
    </Link>
  )
}

// Spec 0112 (AC-20): whether the harsh weather supplement is on, on the Dispatch page under the dispatch stop. An admin
// switches it on and off and changes its end time; a dispatcher sees the same without the buttons (AC-7).
export function WeatherSupplementPanel() {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const { errorText } = useServerText()
  const isAdmin = useIsAdmin()
  const { query, current, percentSetting } = useWeatherSupplement()
  const [switchOff, { isLoading: switchingOff }] = useSwitchOffWeatherSupplementMutation()
  // Open and what it is about are kept apart, so the dialog keeps its words while it closes.
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogPeriod, setDialogPeriod] = useState<WeatherSupplementPeriodAdminDto | null>(null)
  // True while the dialog, just opened, waits for the newest answer: nothing can be saved over a change not seen yet.
  const [checking, setChecking] = useState(false)
  // What another admin did first, shown until the next press.
  const [refused, setRefused] = useState<ShownMessage | null>(null)
  // Where the keyboard goes when the dialog closes: the button that opened it, or the sentence when that button is about to
  // go. A ref (useRef) keeps an element between renders.
  const sentenceRef = useRef<HTMLParagraphElement>(null)
  const focusNext = useRef<HTMLElement | null>(null)

  const openDialog = (period: WeatherSupplementPeriodAdminDto | null, pressed: HTMLElement) => {
    setRefused(null)
    focusNext.current = pressed
    setDialogPeriod(period)
    setDialogOpen(true)
    // The percentage and the end time it opens on may be up to a minute old.
    setChecking(true)
    void query.refetch().finally(() => setChecking(false))
  }
  const toSentence = () => {
    focusNext.current = sentenceRef.current
  }

  const pressSwitchOff = async () => {
    if (!current || switchingOff) return
    setRefused(null)
    try {
      await switchOff({ id: current.id }).unwrap()
      toast({ title: t('weatherSupplement.switchedOff') })
    } catch (err: unknown) {
      const state = stateRefusal(err)
      if (!state) {
        toast({ title: errorText(err, t('weatherSupplement.saveFailed')), variant: 'destructive' })
        return
      }
      setRefused(state)
    }
    sentenceRef.current?.focus()
  }

  // Without a first answer nothing is known, so nothing can be pressed.
  const known = percentSetting !== undefined
  return (
    <section
      aria-label={t('weatherSupplement.name')}
      className={cn('mb-6 space-y-3', current && 'rounded-md border border-warning-foreground/20 bg-warning-soft p-4')}
    >
      <LoadNotice query={query} failed={t('weatherSupplement.loadFailed')} />
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3 text-sm">
          {current ? <CloudRain aria-hidden="true" className="size-5 shrink-0" /> : null}
          <div className="min-w-0" aria-live="polite">
            {/* tabIndex -1: code can put the keyboard here, Tab does not stop at it. */}
            <p ref={sentenceRef} tabIndex={-1} className="font-medium focus-visible:outline-none">
              {current
                ? onSentence(t, language, current)
                : known
                ? t('weatherSupplement.off', { percent: percentSetting })
                : query.error === undefined
                ? t('common.loading')
                : null}
            </p>
            {known ? <PercentNote current={current} percentSetting={percentSetting} /> : null}
            {refused ? <p className="font-medium text-destructive">{showMessage(refused, t)}</p> : null}
          </div>
        </div>
        {isAdmin && known ? (
          <div className="flex shrink-0 flex-wrap gap-2 max-md:[&_button]:min-h-12">
            {current ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={switchingOff}
                  onClick={(event) => openDialog(current, event.currentTarget)}
                >
                  {t('weatherSupplement.changeEnd')}
                </Button>
                <Button
                  type="button"
                  aria-disabled={switchingOff}
                  className="aria-disabled:cursor-default aria-disabled:opacity-50"
                  onClick={pressSwitchOff}
                >
                  {switchingOff ? <Spinner className="mr-2" /> : null}
                  {t('weatherSupplement.switchOff')}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={percentSetting === 0}
                onClick={(event) => openDialog(null, event.currentTarget)}
              >
                {t('weatherSupplement.switchOn')}
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <WeatherSupplementPeriods current={current} />
      <WeatherSupplementDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        // The newest answer about the same period: another admin may have moved its end since the press.
        period={current && dialogPeriod?.id === current.id ? current : dialogPeriod}
        percentSetting={percentSetting ?? 0}
        checking={checking}
        onDone={toSentence}
        onRefused={(message) => {
          setRefused(message)
          toSentence()
        }}
        onCloseAutoFocus={() => {
          // The pressed button may have gone meanwhile (the period reached its end).
          const target = focusNext.current?.isConnected ? focusNext.current : sentenceRef.current
          target?.focus()
        }}
      />
    </section>
  )
}
