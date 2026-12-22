import type { TFunction } from 'i18next'
import type { DeliveryAdminDto, DeliveryEventAdminDto } from '@/backend-admin-sdk'
import type { Formats } from '@/i18n/useFormat'

// Spec 0081: what the cancellation card and the Record what happened dialog need, kept apart from the components so
// each piece can be tested on its own.

const HOUR_MS = 60 * 60 * 1000

// AC-12: who gave the answer the card shows: the actor of the newest successful food event. Null when the events were
// not read or hold none. An event for another answer than the one shown (the page read the delivery a moment before
// its events) names nobody, so the rider is never shown as the author of dispatch's correction.
function foodRecordedBy(foodOutcome: string, events: DeliveryEventAdminDto[] | undefined): string | null {
  const foodEvents = (events ?? []).filter(
    (event) => event.transitionSuccessful && (event.type === 'FOOD_RETURNED' || event.type === 'FOOD_NOT_RETURNED')
  )
  // The events come oldest first, so the newest is the last one.
  const newest = foodEvents[foodEvents.length - 1]
  return newest && newest.type === `FOOD_${foodOutcome}` ? newest.actor : null
}

// The line that says who recorded it, by the event's actor.
const RECORDED_BY_KEYS: Record<string, string> = { COURIER: 'recordedByRider', ADMIN: 'recordedByDispatch' }

// AC-12: the lines under the food's outcome: who recorded it and when, and a return with no pay for the trip back (the
// percent is 0, or the payout failed and the backend will try again). None while nothing is recorded.
export function foodRecordLines(
  delivery: DeliveryAdminDto,
  events: DeliveryEventAdminDto[] | undefined,
  t: TFunction,
  f: Pick<Formats, 'dateTime'>
): string[] {
  const { foodOutcome, foodOutcomeAt, payments } = delivery
  if (!foodOutcome) return []
  const lines: string[] = []
  if (foodOutcomeAt) {
    const key = RECORDED_BY_KEYS[foodRecordedBy(foodOutcome, events) ?? ''] ?? 'recordedAt'
    lines.push(t(`deliveries.cancellation.food.${key}`, { time: f.dateTime(foodOutcomeAt) }))
  }
  // An older backend sends no payments list: then nothing is said about the pay.
  if (foodOutcome === 'RETURNED' && payments && !payments.some((payment) => payment.reason === 'RETURN_TRIP')) {
    lines.push(t('deliveries.cancellation.food.noTripPay'))
  }
  return lines
}

// AC-11: the rider's name: from the page's list of every rider, else from one of their payments, else their id.
export function riderNameOf(delivery: DeliveryAdminDto, courierNameById?: Map<string, string>): string {
  const { courierId, payments } = delivery
  if (!courierId) return '—'
  const paid = payments?.find((payment) => payment.courierId === courierId && payment.courierName)
  return courierNameById?.get(courierId) || paid?.courierName || courierId
}

// AC-11: the rider's own card stays on their phone for 24 hours after the cancellation.
export function riderCanStillAnswer(cancelledAt: Date, now: Date): boolean {
  return now.getTime() - cancelledAt.getTime() < 24 * HOUR_MS
}

// AC-11: a return this long after the cancellation is asked about once more, in case the day or hour was mistyped.
export function isLongAfterCancel(cancelledAt: Date, returnedAt: Date): boolean {
  return returnedAt.getTime() - cancelledAt.getTime() > 3 * HOUR_MS
}
