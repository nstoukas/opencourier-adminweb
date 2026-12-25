import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Badge, Button } from '@/admin-web-components'
import type { ComingShiftAdminDto } from '@/backend-admin-sdk'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useFormat } from '@/i18n/useFormat'
import { bookedText, describeDate } from './shiftSlotDisplay'

// The shift a date dialog is about.
export type ShiftDateTarget = { shiftSlotId: string; date: string; startTime: string; endTime: string }

export type ChangeDate = (target: ShiftDateTarget, button: HTMLElement) => void

// "Change this date": the date and the times are in its name, so a screen reader's list of buttons tells them apart.
export function ChangeDateButton({ shift, onChange }: { shift: ShiftDateTarget; onChange: ChangeDate }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const { shiftSlotId, date, startTime, endTime } = shift
  return (
    <Button
      type="button"
      variant="outline"
      className="max-md:min-h-12"
      aria-label={t('shiftSlots.date.changeThisLabel', {
        date: describeDate(date, language),
        start: startTime,
        end: endTime,
      })}
      onClick={(event) => onChange({ shiftSlotId, date, startTime, endTime }, event.currentTarget)}
    >
      {t('shiftSlots.date.changeThis')}
    </Button>
  )
}

// One coming shift (spec 0111, AC-2 to AC-5): its times, its state in words, how many places are taken and free, and who
// is booked. The names stand in the server's alphabetical order; nothing here counts or compares a rider (value 5).
export function ComingShiftRow({
  shift,
  onChange,
}: {
  shift: ComingShiftAdminDto
  // Left out for a dispatcher, who only reads (AC-12).
  onChange?: ChangeDate
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const times = { start: shift.startTime, end: shift.endTime }
  const canBeBooked = shift.onSchedule && !shift.closed
  const needs = shift.cover !== null && shift.minRiders !== null
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-4">
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold tabular-nums">{t('shiftSlots.times', times)}</h3>
          {shift.started ? <Badge variant="info">{t('shiftSlots.coming.now')}</Badge> : null}
          {shift.closed ? <Badge variant="secondary">{t('shiftSlots.coming.closed')}</Badge> : null}
          {!shift.onSchedule ? <Badge variant="outline">{t('shiftSlots.coming.offSchedule')}</Badge> : null}
          {shift.cover === 'EMPTY' ? <Badge variant="warning">{t('shiftSlots.coming.nobody')}</Badge> : null}
          {needs ? <Badge variant="warning">{t('shiftSlots.coming.needs', { count: shift.minRiders ?? 0 })}</Badge> : null}
        </div>
        <p className="text-muted-foreground">
          {bookedText(shift, t)}
          {canBeBooked ? ` · ${t('shiftSlots.coming.free', { count: shift.placesFree })}` : null}
        </p>
        {canBeBooked && shift.riderCap !== shift.usualRiderCap ? (
          <p>{t('shiftSlots.coming.changedLimit', { count: shift.riderCap, usual: shift.usualRiderCap })}</p>
        ) : null}
        {shift.note ? <p className="[overflow-wrap:anywhere]">{shift.note}</p> : null}
        {shift.riders.length > 0 ? (
          <ul aria-label={t('shiftSlots.coming.ridersLabel', times)} className="pt-1">
            {shift.riders.map((rider) => (
              <li key={rider.courierId} className="flex flex-wrap items-center gap-x-2 gap-y-1 max-md:min-h-12">
                <Link
                  href={{ pathname: EAdminRoutes.COURIER_DETAILS, query: { courierId: rider.courierId } }}
                  className="leading-6 underline underline-offset-2 max-md:py-3"
                >
                  {rider.name}
                </Link>
                {rider.ownTimes ? (
                  <span className="text-muted-foreground">
                    {t('shiftSlots.coming.ownTimes', { start: rider.ownTimes.startTime, end: rider.ownTimes.endTime })}
                  </span>
                ) : null}
                {rider.swapOffered ? <Badge variant="outline">{t('shiftSlots.coming.swapOffered')}</Badge> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {onChange && !shift.started && shift.onSchedule ? <ChangeDateButton shift={shift} onChange={onChange} /> : null}
    </li>
  )
}
