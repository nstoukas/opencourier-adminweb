import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, Button, Skeleton } from '@/admin-web-components'
import type { ShiftOfflineEventAdminDto } from '@/backend-admin-sdk'
import { useFollowUpShiftOfflineEventMutation, useGetShiftOfflineEventsQuery } from '@/api/shiftOfflineEventApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat } from '@/i18n/useFormat'
import { LoadNotice } from '@/components/LoadNotice'
import { describeOfflineShift } from './shiftSlotDisplay'
import { adminLabel } from '@/utils/adminLabel'

// Spec 0049 (AC-6, cross check 3): who went Offline during a booked shift, so a representative can check in
// with them in person. Newest first by the Offline time, open and followed up together; a followed up one
// stays for 7 days. Never
// grouped, counted, searched or sorted by rider (value 5): the rider learns nothing here costs them.
// The shift is worded here from its start and end (row 124); the Offline time is the server's Athens
// clock text, and the cause is worded from its enum value, else the server's English.
export function ShiftOfflineEventsCard() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const visible = usePageVisible()
  const query = useGetShiftOfflineEventsQuery(undefined, { refetchOnFocus: true, pollingInterval: visible ? 60_000 : 0 })
  const [followUp] = useFollowUpShiftOfflineEventMutation()
  const [busyId, setBusyId] = useState<string | null>(null)
  // A translation key, not words, so a language switch reaches a message already on screen.
  const [problem, setProblem] = useState<string | null>(null)
  const section = useRef<HTMLElement>(null)

  const onFollowUp = async (event: ShiftOfflineEventAdminDto, row: HTMLElement | null) => {
    setBusyId(event.id)
    setProblem(null)
    try {
      await followUp({ id: event.id }).unwrap()
    } catch (error) {
      const status = (error as { statusCode?: number } | undefined)?.statusCode
      if (status !== 409) row = null
      setProblem(status === 409 ? 'shiftSlots.offline.conflict' : 'shiftSlots.offline.failed')
    } finally {
      setBusyId(null)
      // Done, here or by another admin: the button goes away, so the keyboard's place moves to its row (spec 0103, AC-9).
      row?.focus({ preventScroll: true })
    }
  }

  const events = query.currentData
  return (
    <section ref={section} tabIndex={-1} aria-labelledby="offline-events-title" className="mt-10 focus:outline-none">
      <h2 id="offline-events-title" className="text-lg font-semibold">
        {t('shiftSlots.offline.title')}
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t('shiftSlots.offline.description')}</p>
      <div className="mt-4 space-y-3">
        {problem ? (
          <Alert variant="destructive">
            <AlertDescription>{t(problem)}</AlertDescription>
          </Alert>
        ) : null}
        <LoadNotice
          query={query}
          failed={t('shiftSlots.offline.loadFailed')}
          onRetry={() => section.current?.focus({ preventScroll: true })}
        />
        {!events ? (
          query.error === undefined ? (
            <div role="status">
              <span className="sr-only">{t('common.loading')}</span>
              <Skeleton className="h-14 w-full" />
            </div>
          ) : null
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('shiftSlots.offline.none')}</p>
        ) : (
          <ul className="divide-y border-y">
            {events.map((event) => (
              <li
                key={event.id}
                tabIndex={-1}
                className="flex flex-wrap items-center justify-between gap-3 py-3 focus:outline-none"
              >
                <div className="text-sm">
                  <p className="font-medium">{event.courierName}</p>
                  <p className="text-muted-foreground">
                    {t('shiftSlots.offline.line', {
                      shift: describeOfflineShift(event, t, language),
                      time: event.offlineTime ?? t('shiftSlots.offline.unknownTime'),
                      // The cause in the reader's language from its enum value, else the server's English.
                      cause: t(`shiftSlots.offline.cause.${event.cause ?? 'NONE'}`, { defaultValue: event.causeText }),
                    })}
                  </p>
                </div>
                {event.followedUpAt ? (
                  <p className="text-sm text-muted-foreground">
                    {/* Row 268: "Name (login email)" when the admin set a name, else the login email alone. */}
                    {event.followedUpByName || event.followedUpByEmail
                      ? t('shiftSlots.offline.followedUpBy', {
                          who: adminLabel(event.followedUpByName, event.followedUpByEmail),
                        })
                      : t('shiftSlots.offline.followedUp')}
                  </p>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="max-md:min-h-12"
                    disabled={busyId !== null}
                    aria-label={t('shiftSlots.offline.markLabel', {
                      name: event.courierName,
                      time: event.offlineTime ?? t('shiftSlots.offline.unknownTime'),
                    })}
                    onClick={(click) => void onFollowUp(event, click.currentTarget.closest('li'))}
                  >
                    {busyId === event.id ? t('common.saving') : t('shiftSlots.offline.followedUp')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
