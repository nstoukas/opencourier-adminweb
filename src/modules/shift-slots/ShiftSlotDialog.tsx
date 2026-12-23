import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  NativeSelect,
  Spinner,
} from '@/admin-web-components'
import type { ShiftSlotAdminDto, ShiftSlotFieldsAdmin } from '@/backend-admin-sdk'
import { isShiftSlotConflict, refreshShiftSlots, useCreateShiftSlotMutation, useUpdateShiftSlotMutation } from '@/api/shiftSlotApi'
import { useAppDispatch } from '@/ui-shared-utils'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { WEEKDAYS, clockToMinutes, minutesToClock, weekdayLabel } from './shiftSlotDisplay'

// The boxes that can be wrong, in the order they stand, each with its id on the page.
const BOXES = { start: 'shift-slot-start', end: 'shift-slot-end', cap: 'shift-slot-cap' } as const
// `keyof typeof BOXES` is the type 'start' | 'end' | 'cap', read off the object above.
type Box = keyof typeof BOXES
// What is wrong in each box, as a translation key: the words are worked out when drawn, in the reader's language.
type Problems = Partial<Record<Box, string>>

// AC-6: everything that is wrong with what was typed, all at once.
function problemsOf(start: string, end: string, cap: string): Problems {
  const startMinute = clockToMinutes(start, false)
  const endMinute = clockToMinutes(end, true)
  const riders = Number(cap.trim())
  const problems: Problems = {}
  if (startMinute === null) problems.start = 'shiftSlots.dialog.startProblem'
  if (endMinute === null) problems.end = 'shiftSlots.dialog.endProblem'
  else if (startMinute !== null && endMinute <= startMinute) problems.end = 'shiftSlots.dialog.orderProblem'
  if (cap.trim() === '' || !Number.isInteger(riders) || riders < 1 || riders > 50) {
    problems.cap = 'shiftSlots.dialog.capProblem'
  }
  return problems
}

type Props = {
  open: boolean
  // Add when null, Edit when a slot. Kept apart from `open` by the page, so the title does not change
  // while the dialog animates closed (adminweb AGENTS.md).
  slot: ShiftSlotAdminDto | null
  onOpenChange: (open: boolean) => void
  // Radix does not give focus back here: the page passes the button that opened the dialog, and a
  // fallback for when that button has left the page (an Edit that moved the slot to another day).
  returnFocusTo: React.RefObject<HTMLElement>
  fallbackFocus?: React.RefObject<HTMLElement>
}

// Add a slot or edit one (spec 0026, AC-6): the day, the start and end on the 24 hour clock, the cap.
export function ShiftSlotDialog({ open, slot, onOpenChange, returnFocusTo, fallbackFocus }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const { errorText } = useServerText()
  const dispatch = useAppDispatch()
  const [createSlot, { isLoading: creating }] = useCreateShiftSlotMutation()
  const [updateSlot, { isLoading: updating }] = useUpdateShiftSlotMutation()
  const [weekday, setWeekday] = useState('5')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [cap, setCap] = useState('')
  const [problems, setProblems] = useState<Problems>({})
  // What the server threw, kept as it came: its words are worked out when drawn.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const saving = creating || updating

  // Each open starts from the slot being edited, or empty for a new one.
  useEffect(() => {
    if (!open) return
    setWeekday(String(slot?.weekday ?? 5))
    setStart(slot ? minutesToClock(slot.startMinute) : '')
    setEnd(slot ? minutesToClock(slot.endMinute) : '')
    setCap(slot ? String(slot.riderCap) : '')
    setProblems({})
    setFailure(null)
  }, [open, slot])

  const save = async () => {
    setFailure(null)
    const found = problemsOf(start, end, cap)
    setProblems(found)
    const first = (Object.keys(BOXES) as Box[]).find((box) => found[box])
    const startMinute = clockToMinutes(start, false)
    const endMinute = clockToMinutes(end, true)
    if (first || startMinute === null || endMinute === null) {
      if (first) document.getElementById(BOXES[first])?.focus()
      return
    }
    const fields: ShiftSlotFieldsAdmin = { weekday: Number(weekday), startMinute, endMinute, riderCap: Number(cap.trim()) }
    try {
      if (slot) await updateSlot({ id: slot.id, input: fields }).unwrap()
      else await createSlot(fields).unwrap()
      onOpenChange(false)
    } catch (err) {
      if (isShiftSlotConflict(err)) dispatch(refreshShiftSlots())
      setFailure({ error: err })
    }
  }

  // What a box needs to say it is wrong, and to stop saying it once typed in. A wrong order of the times is said
  // under End, but either time can put it right.
  const box = (name: Box, set: (value: string) => void) => ({
    id: BOXES[name],
    'aria-invalid': problems[name] !== undefined,
    'aria-describedby': problems[name] ? `${BOXES[name]}-problem` : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      set(event.target.value)
      setProblems((current) => ({
        ...current,
        [name]: undefined,
        ...(name === 'start' && current.end === 'shiftSlots.dialog.orderProblem' ? { end: undefined } : {}),
      }))
    },
  })
  const problemText = (name: Box) => {
    const key = problems[name]
    return key ? (
      <p id={`${BOXES[name]}-problem`} className="text-sm text-destructive">
        {t(key)}
      </p>
    ) : null
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md max-md:[&_:is(input,select)]:min-h-12 max-md:[&_[data-slot=foot]_button]:min-h-12"
        onCloseAutoFocus={(event) => {
          const target = returnFocusTo.current?.isConnected ? returnFocusTo.current : fallbackFocus?.current
          if (target) {
            event.preventDefault()
            target.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{slot ? t('shiftSlots.dialog.editTitle') : t('shiftSlots.dialog.addTitle')}</DialogTitle>
          <DialogDescription>{t('shiftSlots.dialog.description')}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="shift-slot-day">{t('shiftSlots.dialog.day')}</FieldLabel>
            <NativeSelect id="shift-slot-day" value={weekday} onChange={(event) => setWeekday(event.target.value)}>
              {WEEKDAYS.map((day) => (
                <option key={day} value={String(day)}>
                  {weekdayLabel(day, t, language)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="shift-slot-start">{t('shiftSlots.dialog.start')}</FieldLabel>
              <Input inputMode="numeric" placeholder="19:00" value={start} {...box('start', setStart)} />
              {problemText('start')}
            </Field>
            <Field>
              <FieldLabel htmlFor="shift-slot-end">{t('shiftSlots.dialog.end')}</FieldLabel>
              <Input inputMode="numeric" placeholder="23:00" value={end} {...box('end', setEnd)} />
              {problemText('end')}
            </Field>
          </div>
          <FieldDescription>{t('shiftSlots.dialog.clockHint')}</FieldDescription>
          <Field>
            <FieldLabel htmlFor="shift-slot-cap">{t('shiftSlots.dialog.cap')}</FieldLabel>
            <Input inputMode="numeric" placeholder="6" value={cap} {...box('cap', setCap)} />
            {problemText('cap')}
            <FieldDescription>{t('shiftSlots.dialog.capHint')}</FieldDescription>
          </Field>
        </FieldGroup>
        {failure ? (
          <Alert variant="destructive">
            <AlertDescription>{errorText(failure.error, t('shiftSlots.dialog.saveFailed'))}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter data-slot="foot">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={save} disabled={saving}>
            {saving ? <Spinner className="mr-2 h-4 w-4" /> : null}
            {slot ? t('shiftSlots.dialog.save') : t('shiftSlots.dialog.addTitle')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
