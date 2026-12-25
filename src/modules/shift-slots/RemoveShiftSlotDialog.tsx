import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Spinner,
} from '@/admin-web-components'
import type { ComingShiftsAdminDto, ShiftSlotAdminDto } from '@/backend-admin-sdk'
import { isShiftSlotConflict, refreshShiftSlots, useRemoveShiftSlotMutation } from '@/api/shiftSlotApi'
import { useAppDispatch } from '@/ui-shared-utils'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { ChangedDatesNotice } from './ChangedDatesNotice'
import { describeSlot } from './shiftSlotDisplay'

// Asks first, naming the slot (spec 0026, AC-6). The slot leaves the list; it and its record stay.
export function RemoveShiftSlotDialog({
  slot,
  coming,
  onRemoved,
  onClose,
  onCloseAutoFocus,
}: {
  slot: ShiftSlotAdminDto
  // The coming shifts, for the slot's changed dates; undefined while they could not be read.
  coming?: ComingShiftsAdminDto
  // Called when the removal went through, before the dialog closes.
  onRemoved?: () => void
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const { errorText } = useServerText()
  const [removeSlot, { isLoading }] = useRemoveShiftSlotMutation()
  const dispatch = useAppDispatch()
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  const confirm = async () => {
    setFailure(null)
    try {
      await removeSlot({ id: slot.id }).unwrap()
      onRemoved?.()
      onClose()
    } catch (err) {
      if (isShiftSlotConflict(err)) dispatch(refreshShiftSlots())
      setFailure({ error: err })
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      <AlertDialogContent className="max-md:[&_button]:min-h-12" onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('shiftSlots.remove.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('shiftSlots.remove.description', { slot: describeSlot(slot, t, language) })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ChangedDatesNotice coming={coming} slotId={slot.id} />
        {failure ? (
          <Alert variant="destructive">
            <AlertDescription>{errorText(failure.error, t('shiftSlots.remove.failed'))}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>{t('common.cancel')}</AlertDialogCancel>
          {/* A plain Button, so the dialog stays open until the removal is done. */}
          <Button variant="destructive" onClick={confirm} disabled={isLoading}>
            {isLoading ? <Spinner className="mr-2 h-4 w-4" /> : null}
            {t('common.remove')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
