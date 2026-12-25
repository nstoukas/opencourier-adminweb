import React from 'react'
import { useTranslation } from 'react-i18next'
import { ClockCounterClockwise, PencilSimple, Trash, type Icon } from '@phosphor-icons/react'
import { Button } from '@/admin-web-components'
import type { ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { cn } from '@/ui-shared-utils'
import { minutesToClock, ridersText } from './shiftSlotDisplay'

export type SlotAction = 'edit' | 'remove' | 'history'

// The three things to do with a slot, in order. A removed one keeps only its history.
const ACTIONS: { id: SlotAction; Icon: Icon }[] = [
  { id: 'edit', Icon: PencilSimple },
  { id: 'remove', Icon: Trash },
  { id: 'history', Icon: ClockCounterClockwise },
]

// One slot of the week (spec 0103, AC-2, AC-3): its times, how many riders it takes (and at least needs), and its buttons. `onAction` gets
// the button too, which takes the keyboard's place back when the dialog closes.
export function ShiftSlotCard({
  slot,
  day,
  canChange,
  onAction,
}: {
  slot: ShiftSlotAdminDto
  day: string
  // False for a dispatcher, who only reads a slot and its history (spec 0108).
  canChange: boolean
  onAction: (action: SlotAction, slot: ShiftSlotAdminDto, button: HTMLElement) => void
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const removed = slot.removedAt !== null
  const times = { start: minutesToClock(slot.startMinute), end: minutesToClock(slot.endMinute) }
  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm xl:px-2',
        removed && 'border-dashed text-muted-foreground',
      )}
    >
      <div className="min-w-0">
        <p className={cn('tabular-nums', !removed && 'font-semibold')}>{t('shiftSlots.times', times)}</p>
        <p>{ridersText(slot, t)}</p>
        {removed ? <p>{t('shiftSlots.page.removed')}</p> : null}
      </div>
      <div className="flex">
        {ACTIONS.filter(({ id }) => (canChange && !removed) || id === 'history').map(({ id, Icon }) => {
          // The day and the times too, so a screen reader's list of buttons tells the slots apart.
          const label = t(`shiftSlots.page.${id}Label`, { day, ...times })
          return (
            <Button
              key={id}
              type="button"
              variant="ghost"
              aria-label={label}
              title={label}
              className="size-8 p-0 max-md:size-12"
              onClick={(event) => onAction(id, slot, event.currentTarget)}
            >
              <Icon aria-hidden="true" className="size-4" />
            </Button>
          )
        })}
      </div>
    </li>
  )
}
