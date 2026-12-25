import React from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/admin-web-components'
import type { ComingShiftsAdminDto } from '@/backend-admin-sdk'
import { useFormat } from '@/i18n/useFormat'
import { changedDatesOf, describeDate } from './shiftSlotDisplay'

// Spec 0111 (AC-24): before a slot is removed or moved to another weekday, the coming dates changed on it, which stop
// applying. Nothing when it has none; when the coming shifts could not be read, it says so rather than nothing.
export function ChangedDatesNotice({ coming, slotId }: { coming: ComingShiftsAdminDto | undefined; slotId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const dates = coming ? changedDatesOf(coming, slotId) : null
  if (dates?.length === 0) return null
  return (
    <Alert variant="info" role="note">
      <AlertDescription>
        {dates ? (
          <>
            <p>{t('shiftSlots.date.stopApplying')}</p>
            <ul className="mt-1 list-disc pl-5">
              {dates.map((date) => (
                <li key={date}>{describeDate(date, language)}</li>
              ))}
            </ul>
          </>
        ) : (
          t('shiftSlots.date.stopApplyingUnknown')
        )}
      </AlertDescription>
    </Alert>
  )
}
