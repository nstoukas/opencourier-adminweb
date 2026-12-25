import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  Button,
  DialogFooter,
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  Spinner,
} from '@/admin-web-components'
import type { ShiftOnDateAdminDto } from '@/backend-admin-sdk'
import {
  isShiftSlotConflict,
  refreshShiftSlots,
  useChangeShiftDateMutation,
  useGetShiftOnDateQuery,
  useUndoShiftDateMutation,
} from '@/api/shiftSlotApi'
import { ChoiceRows } from '@/components/ChoiceRows'
import { LoadNotice } from '@/components/LoadNotice'
import { useServerText } from '@/i18n/useServerText'
import { useAppDispatch } from '@/ui-shared-utils'
import type { ShiftDateTarget } from './ComingShiftRow'
import { dateStateText } from './shiftSlotDisplay'

// The backend's SHIFT_DATE_NOTE_MAX, so the box stops where the server would refuse.
const NOTE_MAX = 100

type Typed = { closed: boolean; riders: string; note: string }

function typedFrom(answer: ShiftOnDateAdminDto): Typed {
  return {
    closed: answer.change?.closed ?? false,
    riders: String(answer.change?.riderCap ?? answer.usualRiderCap),
    note: answer.change?.note ?? '',
  }
}

// After a 409: a box the admin changed keeps what they typed, and one they left alone takes the server's new value, so
// a second Save never undoes another admin's change unasked.
function keepTyped(typed: Typed, before: Typed, now: Typed): Typed {
  return {
    closed: typed.closed === before.closed ? now.closed : typed.closed,
    riders: typed.riders === before.riders ? now.riders : typed.riders,
    note: typed.note === before.note ? now.note : typed.note,
  }
}

// The number goes out only when it is this date's own. The usual number goes as null, "as the weekly slot", so a slot
// edited while the dialog is open still reaches this date.
function ownLimit(riders: number, answer: ShiftOnDateAdminDto): number | null {
  const isUsual = riders === answer.usualRiderCap && riders !== answer.change?.riderCap
  return isUsual ? null : riders
}

// What an admin sets on one date (spec 0111). The boxes start from the server's answer; after a 409 it is read again and
// what was typed stays (AC-18).
export function ShiftDateForm({
  shift,
  onSaving,
  onUndone,
  onClose,
}: {
  shift: ShiftDateTarget
  // The dialog does not close while a save is on its way.
  onSaving: (saving: boolean) => void
  // Back to normal was saved; it comes just before onClose.
  onUndone?: () => void
  onClose: () => void
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const dispatch = useAppDispatch()
  const args = { id: shift.shiftSlotId, date: shift.date }
  const query = useGetShiftOnDateQuery(args)
  const [changeDate, { isLoading: changing }] = useChangeShiftDateMutation()
  const [undoDate, { isLoading: undoing }] = useUndoShiftDateMutation()
  const [typed, setTyped] = useState<Typed | null>(null)
  // The boxes as the last answer filled them, to tell which ones the admin changed.
  const filled = useRef<Typed | null>(null)
  const [ridersWrong, setRidersWrong] = useState(false)
  // What the server threw, kept as it came: its words are worked out when drawn.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const ridersRef = useRef<HTMLInputElement>(null)
  // Try again goes away once pressed, so the keyboard's place moves to this box.
  const box = useRef<HTMLDivElement>(null)
  const saving = changing || undoing

  const answer = query.currentData
  useEffect(() => {
    if (!answer) return
    const now = typedFrom(answer)
    const before = filled.current
    filled.current = now
    setTyped((current) => (current && before ? keepTyped(current, before, now) : now))
  }, [answer])

  const send = async (save: () => Promise<unknown>) => {
    setFailure(null)
    onSaving(true)
    try {
      await save()
      onSaving(false)
      onClose()
    } catch (error) {
      onSaving(false)
      setFailure({ error })
      if (isShiftSlotConflict(error)) {
        dispatch(refreshShiftSlots())
        void query.refetch()
      }
    }
  }

  const change = answer?.change ?? null
  const backToNormal = (seen: string) =>
    void send(async () => {
      await undoDate({ ...args, seen }).unwrap()
      onUndone?.()
    })

  const save = () => {
    if (!answer || !typed) return
    const riders = Number(typed.riders.trim())
    const wrong = !typed.closed && !(Number.isInteger(riders) && riders >= 1 && riders <= 50)
    setRidersWrong(wrong)
    if (wrong) {
      ridersRef.current?.focus()
      return
    }
    const input = {
      closed: typed.closed,
      riderCap: typed.closed ? null : ownLimit(riders, answer),
      note: typed.note.trim() || null,
      seen: change?.updatedAt ?? null,
    }
    // Everything set back to usual by hand is the same as Back to normal.
    if (change && !input.closed && input.riderCap === null && input.note === null) {
      backToNormal(change.updatedAt)
      return
    }
    void send(() => changeDate({ ...args, input }).unwrap())
  }

  const blocked = answer?.reopenBlocked ?? false
  const started = answer?.started ?? false
  // While the date is read again after a 409, `seen` would still be the old one.
  const waiting = saving || query.isFetching || !typed

  return (
    <>
      <div ref={box} tabIndex={-1} className="space-y-6 focus:outline-none">
        <LoadNotice query={query} failed={t('shiftSlots.date.loadFailed')} onRetry={() => box.current?.focus()} />
        {!answer || !typed ? (
          query.error === undefined ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : null
        ) : (
          <ShiftDateFields
            answer={answer}
            typed={typed}
            onType={(next) => {
              setTyped(next)
              setRidersWrong(false)
            }}
            ridersWrong={ridersWrong}
            ridersRef={ridersRef}
            disabled={saving || started}
          />
        )}
        {failure ? (
          <Alert variant="destructive">
            <AlertDescription>{errorText(failure.error, t('shiftSlots.date.saveFailed'))}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      <DialogFooter data-slot="foot">
        {change && !blocked && !started ? (
          <Button
            type="button"
            variant="outline"
            className="sm:mr-auto"
            disabled={waiting}
            onClick={() => backToNormal(change.updatedAt)}
          >
            {t('shiftSlots.date.backToNormal')}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button type="button" onClick={save} disabled={waiting || started}>
          {saving ? <Spinner className="mr-2 h-4 w-4" /> : null}
          {t('common.save')}
        </Button>
      </DialogFooter>
    </>
  )
}

// What stands on record for the date, the boxes, and who is already booked.
function ShiftDateFields({
  answer,
  typed,
  onType,
  ridersWrong,
  ridersRef,
  disabled,
}: {
  answer: ShiftOnDateAdminDto
  typed: Typed
  onType: (typed: Typed) => void
  ridersWrong: boolean
  ridersRef: React.RefObject<HTMLInputElement>
  disabled: boolean
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <>
      {answer.change ? (
        <p className="text-sm [overflow-wrap:anywhere]">
          {t('shiftSlots.date.recordedNow', { state: dateStateText(answer.change, t) })}
        </p>
      ) : null}
      {answer.started ? (
        <Alert variant="info" role="note">
          <AlertDescription>{t('shiftSlots.date.started')}</AlertDescription>
        </Alert>
      ) : null}
      <FieldGroup>
        <ChoiceRows
          id="shift-date-state"
          label={t('shiftSlots.date.what')}
          value={typed.closed ? 'closed' : 'open'}
          onChange={(value) => onType({ ...typed, closed: value === 'closed' })}
          disabled={disabled}
          options={[
            {
              value: 'open',
              label: t('shiftSlots.date.runs'),
              disabled: answer.reopenBlocked,
              note: answer.reopenBlocked ? t('shiftSlots.date.reopenBlocked') : undefined,
            },
            { value: 'closed', label: t('shiftSlots.date.close') },
          ]}
        />
        {typed.closed ? null : (
          <Field>
            <FieldLabel htmlFor="shift-date-riders">{t('shiftSlots.date.riders')}</FieldLabel>
            <Input
              ref={ridersRef}
              id="shift-date-riders"
              inputMode="numeric"
              value={typed.riders}
              disabled={disabled}
              aria-invalid={ridersWrong}
              aria-describedby={ridersWrong ? 'shift-date-riders-problem' : 'shift-date-riders-hint'}
              onChange={(event) => onType({ ...typed, riders: event.target.value })}
            />
            {ridersWrong ? (
              <FieldError id="shift-date-riders-problem">{t('shiftSlots.date.ridersProblem')}</FieldError>
            ) : null}
            <FieldDescription id="shift-date-riders-hint">
              {t('shiftSlots.date.ridersHint', { usual: answer.usualRiderCap })}
            </FieldDescription>
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="shift-date-note">{t('shiftSlots.date.note')}</FieldLabel>
          <Input
            id="shift-date-note"
            value={typed.note}
            maxLength={NOTE_MAX}
            disabled={disabled}
            aria-describedby="shift-date-note-hint"
            onChange={(event) => onType({ ...typed, note: event.target.value })}
          />
          <FieldDescription id="shift-date-note-hint">{t('shiftSlots.date.noteHint')}</FieldDescription>
        </Field>
      </FieldGroup>
      {/* AC-15: closing or lowering ends no booking, and says whose. */}
      {answer.riders.length > 0 ? (
        <div className="text-sm">
          <p id="shift-date-booked">{t('shiftSlots.date.booked')}</p>
          <ul aria-labelledby="shift-date-booked" className="mt-1 list-disc pl-5">
            {answer.riders.map((rider) => (
              <li key={rider.courierId}>{rider.name}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}
