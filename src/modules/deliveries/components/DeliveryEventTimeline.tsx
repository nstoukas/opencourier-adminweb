import React, { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Badge } from '@/admin-web-components'
import { LoadNotice } from '@/components/LoadNotice'
import { DetailCard } from '@/components/details/DetailCard'
import { EventSentence } from '@/components/details/EventSentence'
import { Timeline, type TimelineItem } from '@/components/details/Timeline'
import type { DeliveryEventAdminDto } from '@/backend-admin-sdk'
import { useGetDispatchSettingsQuery } from '@/api/configApi'
import { useGetDeliveryEventsQuery } from '@/api/deliveriesApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { eventTypeLabel, describeTransition, lateStepOf, leftOutNoRecentPositionOf } from '@/utils/deliveryEventDisplay'
import { enumLabel } from '@/i18n/enumLabel'
import { useFormat } from '@/i18n/useFormat'
import { useServerText } from '@/i18n/useServerText'
import { useAdminLabels } from '@/hooks/useAdminLabels'
import { adminIdsIn, namedEventParams, type EventNames } from '@/utils/eventPeople'
import { payoutPolicyName } from '@/utils/payoutPolicyName'

interface DeliveryEventTimelineProps {
  deliveryId: string
  // Rider names by id, to name the rider an OFFERED or OFFER_EXPIRED event is about. Optional:
  // without it (or for a rider not in it) the timeline shows the rider's id instead.
  courierNameById?: Map<string, string>
  // Row 255: the delivery's restaurant, so a line naming it by id ("from partner cmx…") names it instead.
  restaurant?: { id: string | null; name: string | null }
}

// Spec 0107: who did it, with the admin's label when the record holds one ("Admin · Maria (login) · OpenCourier"). On a
// SYSTEM event the admin did not do it, their act set it off, and the line says so. Older events name no one.
function whoDid(event: DeliveryEventAdminDto, t: TFunction): string {
  const named = event.adminLabel
    ? event.actor === 'SYSTEM'
      ? t('deliveries.timeline.setOffBy', { name: event.adminLabel })
      : event.adminLabel
    : null
  return [enumLabel(t, 'eventActor', event.actor), named, enumLabel(t, 'eventSource', event.eventSource)]
    .filter(Boolean)
    .join(' · ')
}

// Renders the recorded DeliveryEvent history of a delivery, oldest first.
export function DeliveryEventTimeline({ deliveryId, courierNameById, restaurant }: DeliveryEventTimelineProps) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // Dates and times on Athens time, in the reader's language (spec 0054, AC-3).
  const f = useFormat()
  // eventText words each record line in the reader's language from its code (AC-4).
  const { eventText } = useServerText()
  // Polled every 30 s like the delivery above it, so a new OFFERED, OFFER_EXPIRED or
  // NO_COURIER_AVAILABLE row appears without a reload.
  // Not while the tab is in the background (0 means no polling), like the list.
  const pageVisible = usePageVisible()
  const eventsQuery = useGetDeliveryEventsQuery(
    { deliveryId },
    { skip: !deliveryId, refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 },
  )
  // `currentData`: never another delivery's events. A failed refresh keeps them, with LoadNotice's line above.
  const events = eventsQuery.currentData
  const box = useRef<HTMLDivElement>(null)
  // Row 255: the admins the lines name by id (a split), by email or username.
  const adminLabel = useAdminLabels((events ?? []).flatMap((event) => adminIdsIn(event.messageParams)))
  // Row 390: the policies' names as saved now, so a renamed policy shows its new name on past lines too.
  const policyNames = useGetDispatchSettingsQuery().data?.reassignmentPayoutPolicyNames
  // Row 255: each line names people, not ids: riders from the courier list, the restaurant by its name, admins by
  // label, and a pay policy in words. An id nobody can name stays as it was.
  const names: EventNames = {
    rider: (id) => courierNameById?.get(id) || null,
    restaurant: (id) => (restaurant && restaurant.id === id && restaurant.name ? restaurant.name : null),
    admin: adminLabel,
    policy: (name) => payoutPolicyName(t, name, policyNames, f.language),
  }

  // One event as a line of the timeline, with everything the record holds about it.
  const toItem = (event: DeliveryEventAdminDto): TimelineItem => {
    const isFailed = event.transitionSuccessful === false
    // A step a rider sent late from a dead spot (spec 0011, AC-4): shown at the time it
    // happened, with when it arrived under it.
    const late = lateStepOf(event)
    // Spec 0081 (AC-15): an admin writes down an earlier moment (cancelled food, a finish for the rider), so
    // the gap is when they recorded it, not a step that arrived late.
    const recordedByAdmin = event.actor === 'ADMIN'
    // The same day on Athens time, where the times are shown.
    const sameDay = late !== null && f.date(late.occurredAt) === f.date(late.arrivedAt)
    // "Not applied" only for the backend's no transition path (decision 20.13), which is
    // the one failed row stored without a new status; a late step that failed for another
    // reason keeps "Did not take effect" and its message (row 88 review).
    const notApplied = isFailed && late !== null && !event.newStatus
    // The line in the reader's language, or the stored English of an older row (AC-4).
    const message = eventText(
      event.messageParams ? { ...event, messageParams: namedEventParams(event.messageParams, names) } : event,
    )
    const leftOut = leftOutNoRecentPositionOf(event)
    return {
      id: event.id,
      at: late ? late.occurredAt : event.createdAt,
      testId: 'delivery-event-row',
      tone: isFailed ? 'failed' : event.type === 'DROPPED_OFF' ? 'done' : undefined,
      title: (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {eventTypeLabel(t, event.type)}
          {isFailed ? (
            <Badge variant="destructive">
              {notApplied ? t('deliveries.timeline.notApplied') : t('deliveries.timeline.didNotTakeEffect')}
            </Badge>
          ) : null}
        </span>
      ),
      by: (
        <>
          {whoDid(event, t)}
          {/* Only OFFERED and OFFER_EXPIRED name a rider: the one this offer went to, on
              this delivery's own timeline. Never a count per rider (value 5). */}
          {event.courierId ? (
            <span className="block">
              {t('deliveries.timeline.rider')}{' '}
              {courierNameById?.get(event.courierId) ? (
                <span>{courierNameById.get(event.courierId)}</span>
              ) : (
                <span className="break-all font-mono">{event.courierId}</span>
              )}
            </span>
          ) : null}
        </>
      ),
      children: (
        <>
          <p className="text-xs text-muted-foreground">{describeTransition(event, t)}</p>
          {late ? (
            <p
              data-testid="late-step"
              className={recordedByAdmin ? 'text-xs text-muted-foreground' : 'text-xs text-warning-foreground'}
            >
              {t(recordedByAdmin ? 'deliveries.timeline.recorded' : 'deliveries.timeline.arrived', {
                time: sameDay ? f.time(late.arrivedAt) : f.dateTime(late.arrivedAt),
                count: late.minutesLater,
              })}
            </p>
          ) : null}
          {message.text || leftOut !== null ? (
            <div className="rounded-md bg-muted px-3 py-2">
              <EventSentence message={message} />
              {leftOut !== null ? (
                <p className="text-xs text-muted-foreground">
                  {t('deliveries.offerReasons.leftOutNoRecentPosition', { count: leftOut })}
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      ),
    }
  }

  return (
    <DetailCard title={t('deliveries.timeline.title')}>
      <div ref={box} tabIndex={-1} className="space-y-4 focus:outline-none">
        <LoadNotice
          query={eventsQuery}
          failed={t('deliveries.timeline.loadFailed')}
          onRetry={() => box.current?.focus({ preventScroll: true })}
        />
        {events === undefined ? (
          eventsQuery.error === undefined ? (
            <p className="text-muted-foreground">{t('deliveries.timeline.loading')}</p>
          ) : null
        ) : events.length === 0 ? (
          <p className="text-muted-foreground">{t('deliveries.timeline.empty')}</p>
        ) : (
          <>
            <Timeline spread="hours" items={events.map(toItem)} />
            {/* Only beside a list: next to a load error it would claim we retrieved something we did not. */}
            <p className="text-xs text-muted-foreground">{t('deliveries.timeline.footnote')}</p>
          </>
        )}
      </div>
    </DetailCard>
  )
}
