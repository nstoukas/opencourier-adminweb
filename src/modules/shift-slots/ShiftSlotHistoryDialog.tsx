import React, { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/admin-web-components'
import type { ShiftSlotAdminDto, ShiftSlotChangeAdminDto } from '@/backend-admin-sdk'
import { useGetShiftSlotChangesQuery } from '@/api/shiftSlotApi'
import { LoadNotice } from '@/components/LoadNotice'
import { Timeline } from '@/components/details/Timeline'
import { useFormat } from '@/i18n/useFormat'
import type { Language } from '@/i18n/language'
import { describeDateValues, describeSlot, isDateValues } from './shiftSlotDisplay'
import { useAdminLabels } from '@/hooks/useAdminLabels'

// What a change did, in words: the new slot, the old one, or both.
function changeText(change: ShiftSlotChangeAdminDto, t: TFunction, language: Language): string {
  // `NonNullable<...>` is the type without its null: a slot's fields, or one date's values (spec 0111).
  const describe = (value: NonNullable<ShiftSlotChangeAdminDto['after']>) =>
    isDateValues(value) ? describeDateValues(value, t, language) : describeSlot(value, t, language)
  // One date: null stands for "as usual", so the side that is there says which date it is.
  if (change.action === 'DATE_CHANGED' && change.after && !change.before) return describe(change.after)
  if (change.action === 'DATE_RESTORED' && change.before) {
    return `${describe(change.before)} → ${t('shiftSlots.date.state.asUsual')}`
  }
  if (change.action === 'CREATED' && change.after) return describe(change.after)
  if (change.action === 'REMOVED' && change.before) return describe(change.before)
  if (change.before && change.after) return `${describe(change.before)} → ${describe(change.after)}`
  return ''
}

// A slot's record, newest first (spec 0026, AC-3): what changed, when, and which admin. The admin shows
// as the end of their id, the full id in the tooltip, as dispatch stops do.
export function ShiftSlotHistoryDialog({
  slot,
  onClose,
  onCloseAutoFocus,
}: {
  slot: ShiftSlotAdminDto
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat formats the times.
  const { t } = useTranslation()
  const f = useFormat()
  const query = useGetShiftSlotChangesQuery({ id: slot.id })
  const changes = query.currentData
  // Try again goes away once it worked, so the keyboard's place moves to the dialog itself.
  const box = useRef<HTMLDivElement>(null)
  // Row 255: the admin who made each change, by email or username rather than the end of their id.
  const adminLabel = useAdminLabels((changes ?? []).map((change) => change.changedByUserId))
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent ref={box} className="max-h-[90svh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t('shiftSlots.history.title')}</DialogTitle>
          <DialogDescription>{describeSlot(slot, t, f.language)}</DialogDescription>
        </DialogHeader>
        <LoadNotice query={query} failed={t('shiftSlots.history.loadFailed')} onRetry={() => box.current?.focus()} />
        {!changes ? (
          query.error === undefined ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : null
        ) : changes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('shiftSlots.history.none')}</p>
        ) : (
          <div className="text-sm">
            <Timeline
              spread="days"
              items={changes.map((change) => ({
                id: change.id,
                at: change.createdAt,
                // A new action from the server shows as its code.
                title: t(`shiftSlots.history.${change.action}`, { defaultValue: change.action }),
                by: (
                  <>
                    {t('shiftSlots.history.by')}{' '}
                    <span className={adminLabel(change.changedByUserId) ? '' : 'font-mono'} title={change.changedByUserId}>
                      {adminLabel(change.changedByUserId) ?? change.changedByUserId.slice(-6)}
                    </span>
                  </>
                ),
                children: <p className="text-muted-foreground">{changeText(change, t, f.language)}</p>,
              }))}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
