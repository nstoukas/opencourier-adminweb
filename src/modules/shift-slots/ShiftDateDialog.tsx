import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  NativeSelect,
} from '@/admin-web-components'
import { useGetShiftSlotsQuery } from '@/api/shiftSlotApi'
import { LoadNotice } from '@/components/LoadNotice'
import { useFormat } from '@/i18n/useFormat'
import type { ShiftDateTarget } from './ComingShiftRow'
import { ShiftDateForm } from './ShiftDateForm'
import { addDays, describeDate, minutesToClock, weekdayOf } from './shiftSlotDisplay'

// The backend's SHIFT_DATE_DAYS_AHEAD; it refuses a date further ahead whatever this says.
const DAYS_AHEAD = 365

type Props = {
  open: boolean
  // The shift whose button was pressed, or null for "Change a date", which first asks which one.
  target: ShiftDateTarget | null
  // The server's today in Athens, YYYY-MM-DD.
  today: string
  onOpenChange: (open: boolean) => void
  // The date was put back to the weekly slot; it comes before the dialog closes.
  onUndone?: () => void
  onCloseAutoFocus: (event: Event) => void
}

// Spec 0111 (AC-10 to AC-18): close a shift on one date, change how many riders it takes, or add a note.
export function ShiftDateDialog({ open, target, today, onOpenChange, onUndone, onCloseAutoFocus }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const [picked, setPicked] = useState<ShiftDateTarget | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (open) setPicked(null)
  }, [open])
  const shift = target ?? picked
  const close = () => onOpenChange(false)

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md max-md:[&_:is(input,select)]:min-h-12 max-md:[&_[data-slot=foot]_button]:min-h-12"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{t(shift ? 'shiftSlots.date.changeThis' : 'shiftSlots.date.change')}</DialogTitle>
          <DialogDescription>
            {shift
              ? `${describeDate(shift.date, language)}, ${t('shiftSlots.times', {
                  start: shift.startTime,
                  end: shift.endTime,
                })}`
              : t('shiftSlots.date.pickDescription')}
          </DialogDescription>
        </DialogHeader>
        {shift ? (
          <ShiftDateForm shift={shift} onSaving={setSaving} onUndone={onUndone} onClose={close} />
        ) : (
          <PickShift today={today} onPick={setPicked} onClose={close} />
        )}
      </DialogContent>
    </Dialog>
  )
}

// "Change a date": the date, then which of that weekday's slots.
function PickShift({
  today,
  onPick,
  onClose,
}: {
  today: string
  onPick: (shift: ShiftDateTarget) => void
  onClose: () => void
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const query = useGetShiftSlotsQuery({ includeRemoved: false })
  const [date, setDate] = useState('')
  const [slotId, setSlotId] = useState('')
  const last = addDays(today, DAYS_AHEAD)
  // Dates written YYYY-MM-DD compare correctly as text. A date box can still be typed past its min and max.
  const inRange = date !== '' && date >= today && date <= last
  const slots = inRange ? (query.currentData ?? []).filter((slot) => slot.weekday === weekdayOf(date)) : []
  // The chosen slot, or the day's first until one is chosen.
  const slot = slots.find((candidate) => candidate.id === slotId) ?? slots[0]
  const problem =
    date === ''
      ? null
      : !inRange
        ? t('shiftSlots.date.dateProblem')
        : query.currentData && slots.length === 0
          ? t('shiftSlots.date.noSlots')
          : null

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (!slot) return
        onPick({
          shiftSlotId: slot.id,
          date,
          startTime: minutesToClock(slot.startMinute),
          endTime: minutesToClock(slot.endMinute),
        })
      }}
    >
      <LoadNotice query={query} failed={t('shiftSlots.date.slotsFailed')} />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="shift-date-date">{t('shiftSlots.date.date')}</FieldLabel>
          <Input
            id="shift-date-date"
            type="date"
            min={today}
            max={last}
            value={date}
            aria-invalid={problem !== null}
            aria-describedby={problem ? 'shift-date-date-problem' : undefined}
            onChange={(event) => setDate(event.target.value)}
          />
          {problem ? <FieldError id="shift-date-date-problem">{problem}</FieldError> : null}
        </Field>
        {slot ? (
          <Field>
            <FieldLabel htmlFor="shift-date-slot">{t('shiftSlots.date.shift')}</FieldLabel>
            <NativeSelect id="shift-date-slot" value={slot.id} onChange={(event) => setSlotId(event.target.value)}>
              {slots.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {t('shiftSlots.times', {
                    start: minutesToClock(candidate.startMinute),
                    end: minutesToClock(candidate.endMinute),
                  })}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
      </FieldGroup>
      <DialogFooter data-slot="foot">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!slot}>
          {t('shiftSlots.date.next')}
        </Button>
      </DialogFooter>
    </form>
  )
}
