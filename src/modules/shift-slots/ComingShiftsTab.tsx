import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDots } from '@phosphor-icons/react'
import { Button } from '@/admin-web-components'
import type { ComingShiftAdminDto, ComingShiftsAdminDto, LaterDateChangeAdminDto } from '@/backend-admin-sdk'
import type { LoadQuery } from '@/components/LoadNotice'
import { ListBody } from '@/components/lists/ListBody'
import { useFormat } from '@/i18n/useFormat'
import { ChangeDateButton, ComingShiftRow, type ChangeDate, type ShiftDateTarget } from './ComingShiftRow'
import { ShiftDateDialog } from './ShiftDateDialog'
import { ShiftOfflineEventsCard } from './ShiftOfflineEventsCard'
import { athensDay, dateStateText, describeDate } from './shiftSlotDisplay'

// The server's list, already earliest first, cut where the date changes.
function byDate(shifts: ComingShiftAdminDto[]): { date: string; shifts: ComingShiftAdminDto[] }[] {
  const days: { date: string; shifts: ComingShiftAdminDto[] }[] = []
  for (const shift of shifts) {
    const last = days[days.length - 1]
    if (last?.date === shift.date) last.shifts.push(shift)
    else days.push({ date: shift.date, shifts: [shift] })
  }
  return days
}

// Spec 0111 (AC-1 to AC-6, AC-14): the shift running now and those of the next 14 days with who is booked, the dates
// changed after them, and who went Offline during a shift. No search, filter or sort by rider (AC-3).
export function ComingShiftsTab({
  query,
  isAdmin,
}: {
  // The page asks for the list, since the weekly tab's dialogs read it too.
  query: LoadQuery & { currentData?: ComingShiftsAdminDto }
  isAdmin: boolean
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  // Open and the shift are separate state, so the title does not change while the dialog animates closed.
  const [dialogOpen, setDialogOpen] = useState(false)
  const [target, setTarget] = useState<ShiftDateTarget | null>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  const openDialog = (next: ShiftDateTarget | null, button: HTMLElement | null) => {
    openerRef.current = button
    setTarget(next)
    setDialogOpen(true)
  }
  const onChange: ChangeDate | undefined = isAdmin ? openDialog : undefined

  const coming = query.currentData
  const today = coming ? athensDay(new Date(coming.serverNow)) : null
  const days = byDate(coming?.shifts ?? [])

  return (
    <>
      {isAdmin ? (
        <div className="mb-4 flex justify-end">
          <Button
            ref={changeRef}
            type="button"
            className="max-md:min-h-12"
            // Until the list answers, the server's today is not known.
            disabled={today === null}
            onClick={(event) => openDialog(null, event.currentTarget)}
          >
            <CalendarDots aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('shiftSlots.date.change')}
          </Button>
        </div>
      ) : null}

      <ListBody
        query={query}
        label={t('shiftSlots.page.tabs.coming')}
        isEmpty={days.length === 0}
        empty={t('shiftSlots.coming.none')}
        failed={t('shiftSlots.coming.loadFailed')}
      >
        <ol aria-label={t('shiftSlots.page.tabs.coming')} className="space-y-6">
          {days.map((day) => {
            const date = describeDate(day.date, language)
            return (
              <li key={day.date}>
                <h2 className="border-b pb-2 font-semibold">
                  {day.date === today ? t('shiftSlots.coming.today', { date }) : date}
                </h2>
                <ul className="divide-y">
                  {day.shifts.map((shift) => (
                    <ComingShiftRow key={shift.shiftSlotId} shift={shift} onChange={onChange} />
                  ))}
                </ul>
              </li>
            )
          })}
        </ol>
      </ListBody>

      {coming && coming.laterChanges.length > 0 ? (
        <LaterChanges changes={coming.laterChanges} onChange={onChange} />
      ) : null}

      {/* Spec 0049 (AC-6): Offline during a booked shift, to follow up in person. */}
      <ShiftOfflineEventsCard />

      {today !== null ? (
        <ShiftDateDialog
          open={dialogOpen}
          target={target}
          today={today}
          onOpenChange={setDialogOpen}
          // A later date put back is still listed now and leaves with the next read, so its button must not get the
          // focus: Change a date does. A shift of the coming 14 days stays listed, so its button may.
          onUndone={() => {
            const leaves = coming?.laterChanges.some(
              (change) => change.shiftSlotId === target?.shiftSlotId && change.date === target.date,
            )
            if (leaves) openerRef.current = null
          }}
          onCloseAutoFocus={(event) => {
            // Back to the button that opened it, or to Change a date when that one left the page (a date put back).
            const button = openerRef.current?.isConnected ? openerRef.current : changeRef.current
            if (button) {
              event.preventDefault()
              button.focus()
            }
          }}
        />
      ) : null}
    </>
  )
}

// AC-14: a holiday set in advance can be found, and undone, before it comes within the 14 days.
function LaterChanges({ changes, onChange }: { changes: LaterDateChangeAdminDto[]; onChange?: ChangeDate }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  return (
    <section aria-labelledby="later-changes-title" className="mt-10">
      <h2 id="later-changes-title" className="text-lg font-semibold">
        {t('shiftSlots.coming.laterTitle')}
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t('shiftSlots.coming.laterDescription')}</p>
      <ul className="mt-4 divide-y border-y">
        {changes.map((change) => (
          <li
            key={`${change.shiftSlotId}-${change.date}`}
            className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
          >
            <p className="min-w-0 [overflow-wrap:anywhere]">
              {t('shiftSlots.date.line', {
                date: describeDate(change.date, language),
                start: change.startTime,
                end: change.endTime,
                // The limit is said only when it is the date's own.
                state: dateStateText(
                  { ...change, riderCap: change.riderCap === change.usualRiderCap ? null : change.riderCap },
                  t,
                ),
              })}
            </p>
            {onChange ? <ChangeDateButton shift={change} onChange={onChange} /> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
