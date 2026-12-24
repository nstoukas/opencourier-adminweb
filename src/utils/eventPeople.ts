import type { EventMessageParams, EventParamValue, EventPart } from '@/shared-types/event-messages'
import { shortId } from './shortId'

// Row 255: who a timeline line names, as people. The record keeps ids (and a pay policy by its code), which the
// line showed as they were ("Offered to courier cmreq8l1q…"); a page that knows the names passes these lookups
// and the line reads the name instead. A lookup answers null when it does not know the id, and the id stays.
export interface EventNames {
  rider: (id: string) => string | null
  restaurant: (id: string) => string | null
  admin: (id: string) => string | null
  policy: (name: string) => string
}

// The params that hold a rider's id, across the backend's templates (src/localization/en.ts).
const RIDER_PARAMS = ['courierId', 'droppedCourierId', 'newCourierId']

// The params that hold an order's id: shown as the short code every other screen uses (row 397).
const ORDER_PARAMS = ['deliveryId', 'otherDeliveryId', 'addOnId', 'jobId']

// A type predicate: inside `if (isPart(value))` TypeScript knows the value is an EventPart.
function isPart(value: EventParamValue): value is EventPart {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function named(name: string, value: EventParamValue, names: EventNames): EventParamValue {
  if (Array.isArray(value)) return value.map((part) => ({ part: part.part, params: namedEventParams(part.params, names) }))
  if (isPart(value)) return { part: value.part, params: namedEventParams(value.params, names) }
  if (typeof value !== 'string') return value
  if (ORDER_PARAMS.includes(name)) return shortId(value)
  // A split's new legs, stored as one text with commas (SPLIT_CONFIRMED).
  if (name === 'newLegIds') return value.split(', ').map(shortId).join(', ')
  if (RIDER_PARAMS.includes(name)) return names.rider(value) ?? value
  if (name === 'partnerId') return names.restaurant(value) ?? value
  if (name === 'adminId') return names.admin(value) ?? value
  if (name === 'policy') return names.policy(value)
  return value
}

/**
 * The same params with every person's id (inside parts too) replaced by their name where it is known, and every order's
 * id by its short code.
 */
export function namedEventParams(params: EventMessageParams, names: EventNames): EventMessageParams {
  const result: EventMessageParams = {}
  for (const [name, value] of Object.entries(params)) result[name] = named(name, value, names)
  return result
}

/** Every admin id the params name (`adminId`, inside parts too), so a page can ask for their labels. */
export function adminIdsIn(params: EventMessageParams | null | undefined): string[] {
  if (!params) return []
  return Object.entries(params).flatMap(([name, value]) => {
    if (Array.isArray(value)) return value.flatMap((part) => adminIdsIn(part.params))
    if (isPart(value)) return adminIdsIn(value.params)
    return name === 'adminId' && typeof value === 'string' ? [value] : []
  })
}
