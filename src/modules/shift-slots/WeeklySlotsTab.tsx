import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarPlus } from '@phosphor-icons/react'
import { Button, Checkbox } from '@/admin-web-components'
import type { ComingShiftsAdminDto, ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { useGetShiftSlotsQuery } from '@/api/shiftSlotApi'
import { ListBody } from '@/components/lists/ListBody'
import { useFormat } from '@/i18n/useFormat'
import { cn } from '@/ui-shared-utils'
import { RemoveShiftSlotDialog } from './RemoveShiftSlotDialog'
import { ShiftSlotCard, type SlotAction } from './ShiftSlotCard'
import { ShiftSlotDialog } from './ShiftSlotDialog'
import { ShiftSlotHistoryDialog } from './ShiftSlotHistoryDialog'
import { WEEKDAYS, weekdayLabel } from './shiftSlotDisplay'

// Which dialog over a slot is open, besides Add and Edit.
type SlotDialog = { kind: 'remove' | 'history'; slot: ShiftSlotAdminDto } | null

// The co-op's weekly shift slots (specs 0026, 0103): the week, each slot with its times and cap, and Add, Edit, Remove
// and History.
export function WeeklySlotsTab({
  isAdmin,
  coming,
}: {
  // Spec 0108: a dispatcher reads the slots; adding, editing and removing them is an admin's.
  isAdmin: boolean
  // The coming shifts, for the changed dates an edit or a removal ends (spec 0111, AC-24).
  coming: ComingShiftsAdminDto | undefined
}) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat knows which one.
  const { t } = useTranslation()
  const { language } = useFormat()
  const [showRemoved, setShowRemoved] = useState(false)
  const slotsQuery = useGetShiftSlotsQuery({ includeRemoved: showRemoved })
  // The Add and Edit dialog: open and the slot being edited are separate state, so the title does not
  // change while the dialog animates closed (adminweb AGENTS.md).
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<ShiftSlotAdminDto | null>(null)
  const [slotDialog, setSlotDialog] = useState<SlotDialog>(null)
  // The button that opened a dialog, which gets focus back when it closes.
  const addRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const editorReturn = useRef<HTMLElement | null>(null)

  // Back to the button that opened the dialog, or to Add slot when that button has left the page
  // (after a Remove) (row 77 review).
  const returnFocus = (event: Event) => {
    const target = openerRef.current?.isConnected ? openerRef.current : addRef.current
    if (target) {
      event.preventDefault()
      target.focus()
    }
  }

  const onAction = (action: SlotAction, slot: ShiftSlotAdminDto, button: HTMLElement) => {
    if (action === 'edit') {
      editorReturn.current = button
      setEditing(slot)
      setEditorOpen(true)
      return
    }
    openerRef.current = button
    setSlotDialog({ kind: action, slot })
  }

  // currentData: ticking "Show removed" never leaves the other list under the new tick.
  const slots = slotsQuery.currentData ?? []

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 max-md:min-h-12">
          <Checkbox
            id="show-removed-slots"
            checked={showRemoved}
            onCheckedChange={(checked) => setShowRemoved(checked === true)}
          />
          <label htmlFor="show-removed-slots" className="text-sm max-md:py-3">
            {t('shiftSlots.page.showRemoved')}
          </label>
        </div>
        {isAdmin ? (
          <Button
            ref={addRef}
            type="button"
            className="max-md:min-h-12"
            onClick={() => {
              editorReturn.current = addRef.current
              setEditing(null)
              setEditorOpen(true)
            }}
          >
            <CalendarPlus aria-hidden="true" className="mr-2 h-4 w-4" />
            {t('shiftSlots.page.add')}
          </Button>
        ) : null}
      </div>

      <ListBody
        query={slotsQuery}
        label={t('shiftSlots.page.title')}
        isEmpty={slots.length === 0}
        empty={t('shiftSlots.page.none')}
        failed={t('shiftSlots.page.loadFailed')}
      >
        {/* AC-1: seven columns where they fit; below that the days that have slots, one under the other. */}
        <ol
          aria-label={t('shiftSlots.page.title')}
          // gap, not space-y: a hidden day leaves no gap behind.
          className="flex flex-col gap-6 xl:grid xl:grid-cols-7 xl:gap-0 xl:divide-x xl:rounded-lg xl:border"
        >
          {WEEKDAYS.map((weekday) => {
            const day = weekdayLabel(weekday, t, language)
            const daySlots = slots.filter((slot) => slot.weekday === weekday)
            return (
              <li key={weekday} className={cn('min-w-0 xl:p-2', daySlots.length === 0 && 'max-xl:hidden')}>
                <h2 className="mb-2 font-semibold xl:px-1">{day}</h2>
                {daySlots.length === 0 ? (
                  <p className="sr-only">{t('shiftSlots.page.noneOnDay')}</p>
                ) : (
                  <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-1">
                    {daySlots.map((slot) => (
                      <ShiftSlotCard key={slot.id} slot={slot} day={day} canChange={isAdmin} onAction={onAction} />
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      </ListBody>

      <ShiftSlotDialog
        open={editorOpen}
        slot={editing}
        coming={coming}
        onOpenChange={setEditorOpen}
        returnFocusTo={editorReturn as React.RefObject<HTMLElement>}
        fallbackFocus={addRef}
      />
      {slotDialog?.kind === 'remove' ? (
        <RemoveShiftSlotDialog
          slot={slotDialog.slot}
          coming={coming}
          // The slot is still on the page now and leaves with the next read, so its button must not get the focus: Add
          // slot does.
          onRemoved={() => {
            openerRef.current = null
          }}
          onClose={() => setSlotDialog(null)}
          onCloseAutoFocus={returnFocus}
        />
      ) : null}
      {slotDialog?.kind === 'history' ? (
        <ShiftSlotHistoryDialog
          slot={slotDialog.slot}
          onClose={() => setSlotDialog(null)}
          onCloseAutoFocus={returnFocus}
        />
      ) : null}
    </>
  )
}
