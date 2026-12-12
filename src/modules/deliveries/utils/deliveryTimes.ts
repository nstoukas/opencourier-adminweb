import { PICKED_UP_STATUSES } from './cancellationDisplay'
import { EnumDeliveryStatus } from '../../../shared-types'

// Row 242: what the delivery's time fields hold depends on how far the order has gone, because the
// backend reuses two of them (delivery-event.service.ts, the PICKED_UP and DROPPED_OFF cases):
// - `pickupReadyAt` is the ready time the restaurant asked for when it sent the order, until the
//   rider picks the food up; from then on it is the pickup moment.
// - `dropoffReadyAt` is a drop off time sent with the order (usually none), until the rider delivers;
//   from then on it is the delivered moment.
// - `dropoffEta` is worked out once, when the order is priced, and never moves after.
// So the page has to know whether each step happened before it can name the time.

// Statuses before any pickup. A delivery never goes back to one of these once picked up
// (the state machine has no such move; a reassign after pickup keeps the status).
// Written with the enum copy's names, so a misspelt status fails typecheck instead of never matching.
const BEFORE_PICKUP_STATUSES: string[] = [
  EnumDeliveryStatus.CREATED,
  EnumDeliveryStatus.ASSIGNING_COURIER,
  EnumDeliveryStatus.ACCEPTED,
  EnumDeliveryStatus.DISPATCHED,
  EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
]

// The two parts of an event this needs; the full DeliveryEventAdminDto fits.
type StepEvent = { newStatus: string | null; transitionSuccessful: boolean }

// Did the delivery ever reach `step` (PICKED_UP or DROPPED_OFF)? true or false, or null when it
// cannot be told yet: a cancelled or failed delivery could have ended before or after the step,
// and only its events say which, so it stays null until they have loaded.
export function stepReached(
  step: 'PICKED_UP' | 'DROPPED_OFF',
  status: string,
  events: StepEvent[] | undefined
): boolean | null {
  if (status === EnumDeliveryStatus.DROPPED_OFF) return true
  if (PICKED_UP_STATUSES.includes(status)) return step === 'PICKED_UP'
  if (BEFORE_PICKUP_STATUSES.includes(status)) return false
  if (!events) return null
  // A refused event's statuses are not the delivery's (the backend swaps them on that path), so
  // only an applied one counts.
  return events.some((event) => event.transitionSuccessful && event.newStatus === step)
}

// Which line a time field is shown as, by the i18n key under `deliveries.details` that names it.
export type TimeLine = { labelKey: string; value: Date | null | undefined }

// The pickup card's time: "Picked up" once the rider has the food, else the ready time asked.
// null while it cannot be told (the line is left out rather than named wrongly).
export function pickupTimeLine(
  pickupReadyAt: Date | null | undefined,
  pickedUp: boolean | null
): TimeLine | null {
  if (pickedUp === null) return null
  return { labelKey: pickedUp ? 'pickedUp' : 'readyAsked', value: pickupReadyAt }
}

// The drop off card's time: "Delivered" once dropped off, else the drop off time asked.
export function dropoffTimeLine(
  dropoffReadyAt: Date | null | undefined,
  delivered: boolean | null
): TimeLine | null {
  if (delivered === null) return null
  return { labelKey: delivered ? 'delivered' : 'dropoffAsked', value: dropoffReadyAt }
}
