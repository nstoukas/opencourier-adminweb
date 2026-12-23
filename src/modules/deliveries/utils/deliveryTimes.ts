import { PICKED_UP_STATUSES } from './cancellationDisplay'
import { EnumDeliveryStatus } from '../../../shared-types'

// Row 242: what the delivery's time fields hold depends on how far the order has gone, because the
// backend reuses two of them (delivery-event.service.ts, the PICKED_UP and DROPPED_OFF cases):
// - `pickupReadyAt` is the ready time the restaurant asked for when it sent the order, until the
//   rider picks the food up; from then on it is the pickup moment.
// - `dropoffReadyAt` is a drop off time sent with the order (usually none), until the rider delivers;
//   from then on it is the delivered moment.
// - `dropoffEta` is the current estimated delivery time: the ready time plus the route minutes before
//   pickup, the pickup moment plus the route minutes after it (the backend keeps it current since row 242).
// So the page has to know whether each step happened before it can name the time.

// The two parts of an event this needs; the full DeliveryEventAdminDto fits.
type StepEvent = { newStatus: string | null; transitionSuccessful: boolean }

// Did the delivery ever reach `step` (PICKED_UP or DROPPED_OFF)? true or false, or null when it
// cannot be told yet (its events have not loaded).
// - Drop off: DROPPED_OFF has no way out in the state machine, so the status alone answers.
// - Pickup: a status can prove only "yes". A status before pickup proves nothing, because an admin
//   reassign after pickup sends the delivery back to ASSIGNING_COURIER (stateMachine.ts, REASSIGNED
//   from PICKED_UP, ON_THE_WAY and COURIER_ARRIVED_AT_DROPOFF_LOCATION), and from there it runs
//   ACCEPTED, DISPATCHED and so on again while `pickupReadyAt` already holds the first pickup moment.
//   Cancelled and failed deliveries are the same: they could have ended before or after a pickup.
//   For all of these the applied events decide.
export function stepReached(
  step: 'PICKED_UP' | 'DROPPED_OFF',
  status: string,
  events: StepEvent[] | undefined
): boolean | null {
  if (status === EnumDeliveryStatus.DROPPED_OFF) return true
  if (step === 'DROPPED_OFF') return false
  if (PICKED_UP_STATUSES.includes(status)) return true
  if (!events) return null
  // A refused event's row is not a step the delivery took: it keeps the status the delivery was in
  // as `oldStatus` and the status it tried for (or none, or the same one) as `newStatus`. So only an
  // applied one counts.
  return events.some((event) => event.transitionSuccessful && event.newStatus === step)
}

// The i18n keys under `deliveries.details` a time line can be named by. A union of the exact keys,
// so a misspelt one fails typecheck instead of showing the raw key on the page.
export type TimeLabelKey = 'readyAsked' | 'pickedUp' | 'pickupTime' | 'dropoffAsked' | 'delivered' | 'dropoffTime'

// Which line a time field is shown as.
export type TimeLine = { labelKey: TimeLabelKey; value: Date | null | undefined }

// The pickup card's time: "Picked up" once the rider has the food, else the ready time asked.
// While it cannot be told: left out during the events load (rather than named wrongly), and if the
// events read failed, shown under the neutral "Pickup time" so the time is not lost.
// `eventsFailed = false` is a default value: a caller that leaves the argument out gets false.
export function pickupTimeLine(
  pickupReadyAt: Date | null | undefined,
  pickedUp: boolean | null,
  eventsFailed = false
): TimeLine | null {
  if (pickedUp === null) return eventsFailed ? { labelKey: 'pickupTime', value: pickupReadyAt } : null
  return { labelKey: pickedUp ? 'pickedUp' : 'readyAsked', value: pickupReadyAt }
}

// The drop off card's time: "Delivered" once dropped off, else the drop off time asked. Same rule
// as the pickup line when it cannot be told ("Drop off time" if the events read failed).
export function dropoffTimeLine(
  dropoffReadyAt: Date | null | undefined,
  delivered: boolean | null,
  eventsFailed = false
): TimeLine | null {
  if (delivered === null) return eventsFailed ? { labelKey: 'dropoffTime', value: dropoffReadyAt } : null
  return { labelKey: delivered ? 'delivered' : 'dropoffAsked', value: dropoffReadyAt }
}

// Row 242 rulings: a delivery that is over (delivered, cancelled or failed) has nothing on its way, so there is no
// estimate to show. The same three statuses as request-web's order page (its `orderTimes.ts`, ENDED_STATUSES).
// `: string[]` lets `.includes` take the plain string the API sends rather than only the enum type.
const ENDED_STATUSES: string[] = [
  EnumDeliveryStatus.DROPPED_OFF,
  EnumDeliveryStatus.CANCELED,
  EnumDeliveryStatus.FAILED,
]

// Whether the delivery is over, however it ended.
export function isEnded(status: string): boolean {
  return ENDED_STATUSES.includes(status)
}

// Whether the drop off card shows the estimated delivery time: only while the delivery is still under way.
export function estimateShown(status: string): boolean {
  return !isEnded(status)
}
