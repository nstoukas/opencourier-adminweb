import fs from 'fs'
import { EnumDeliveryEventType, EnumDeliveryStatus } from '../../../shared-types'
import { STATE_MACHINE } from '../../../shared-types/state-machine'
import { adminEventsForStatus, courierIdForAdminEvent, ADMIN_PATH_EVENTS } from './adminEvents'
// The skip rules are shared by every copy check (row 181) and tested once, in backendCopies.test.ts.
import { assertBackendFilesExist, getBackendPaths, warnBackendAbsentOnce } from '@/test-utils/backendCopies'

describe('adminEvents utility functions', () => {
  describe('adminEventsForStatus', () => {
    it('returns available transitions for a status and strictly filters out FAILED', () => {
      // In STATE_MACHINE, CREATED transitions are ACCEPTED, CANCELED, and FAILED.
      // Admin menus must never offer FAILED.
      const createdEvents = adminEventsForStatus(EnumDeliveryStatus.CREATED)
      expect(createdEvents).toContain(EnumDeliveryEventType.ACCEPTED)
      expect(createdEvents).toContain(EnumDeliveryEventType.CANCELED)
      expect(createdEvents).not.toContain(EnumDeliveryEventType.FAILED)
      expect(createdEvents).toEqual([EnumDeliveryEventType.ACCEPTED, EnumDeliveryEventType.CANCELED])
    })

    it('omits ACCEPTED when riders object is passed with no rider ids', () => {
      // With riders defined and neither matchedCourierId nor courierId present, ACCEPTED must be omitted
      const eventsWithUndefinedRiders = adminEventsForStatus(EnumDeliveryStatus.CREATED, {
        matchedCourierId: undefined,
        courierId: undefined,
      })
      expect(eventsWithUndefinedRiders).toEqual([EnumDeliveryEventType.CANCELED])
      expect(eventsWithUndefinedRiders).not.toContain(EnumDeliveryEventType.ACCEPTED)

      const eventsWithNullRiders = adminEventsForStatus(EnumDeliveryStatus.CREATED, {
        matchedCourierId: null,
        courierId: null,
      })
      expect(eventsWithNullRiders).toEqual([EnumDeliveryEventType.CANCELED])

      const eventsWithEmptyStringRiders = adminEventsForStatus(EnumDeliveryStatus.CREATED, {
        matchedCourierId: '',
        courierId: '',
      })
      expect(eventsWithEmptyStringRiders).toEqual([EnumDeliveryEventType.CANCELED])

      const eventsWithEmptyObject = adminEventsForStatus(EnumDeliveryStatus.CREATED, {})
      expect(eventsWithEmptyObject).toEqual([EnumDeliveryEventType.CANCELED])
    })

    it('includes ACCEPTED when riders has matchedCourierId', () => {
      const events = adminEventsForStatus(EnumDeliveryStatus.CREATED, {
        matchedCourierId: 'courier-matched-42',
        courierId: undefined,
      })
      expect(events).toContain(EnumDeliveryEventType.ACCEPTED)
      expect(events).toEqual([EnumDeliveryEventType.ACCEPTED, EnumDeliveryEventType.CANCELED])
    })

    it('includes ACCEPTED when riders has courierId fallback', () => {
      const events = adminEventsForStatus(EnumDeliveryStatus.CREATED, {
        matchedCourierId: undefined,
        courierId: 'courier-assigned-99',
      })
      expect(events).toContain(EnumDeliveryEventType.ACCEPTED)
      expect(events).toEqual([EnumDeliveryEventType.ACCEPTED, EnumDeliveryEventType.CANCELED])
    })

    it('behaves exactly as before when riders argument is omitted (includes ACCEPTED for CREATED)', () => {
      const eventsWithoutRiders = adminEventsForStatus(EnumDeliveryStatus.CREATED)
      expect(eventsWithoutRiders).toContain(EnumDeliveryEventType.ACCEPTED)
      expect(eventsWithoutRiders).toEqual([EnumDeliveryEventType.ACCEPTED, EnumDeliveryEventType.CANCELED])
    })

    it('filters out FAILED from DISPATCHED transitions', () => {
      // DISPATCHED transitions in STATE_MACHINE: ARRIVED_AT_PICKUP_LOCATION, PICKED_UP, CANCELED, FAILED.
      // ARRIVED_AT_PICKUP_LOCATION is filtered out by ADMIN_PATH_EVENTS; FAILED is filtered out by DISALLOWED_EVENTS.
      const dispatchedEvents = adminEventsForStatus(EnumDeliveryStatus.DISPATCHED)
      expect(dispatchedEvents).toEqual([
        EnumDeliveryEventType.PICKED_UP,
        EnumDeliveryEventType.CANCELED,
      ])
      expect(dispatchedEvents).not.toContain(EnumDeliveryEventType.FAILED)
    })

    it('returns empty array when status only has FAILED transition (CANCELED status)', () => {
      // CANCELED transitions only to FAILED in STATE_MACHINE
      const canceledEvents = adminEventsForStatus(EnumDeliveryStatus.CANCELED)
      expect(canceledEvents).toEqual([])
    })

    it('returns empty array for terminal statuses with no transitions (DROPPED_OFF and FAILED)', () => {
      expect(adminEventsForStatus(EnumDeliveryStatus.DROPPED_OFF)).toEqual([])
      expect(adminEventsForStatus(EnumDeliveryStatus.FAILED)).toEqual([])
    })

    it('returns empty array safely for unknown or unexpected status strings', () => {
      expect(adminEventsForStatus('UNKNOWN_STATUS')).toEqual([])
      expect(adminEventsForStatus('')).toEqual([])
    })

    it('never offers OFFERED, OFFER_EXPIRED, or NO_COURIER_AVAILABLE in admin trigger menus for any status (spec 0002, AC-11, decision 61.46)', () => {
      // These three events are recorded exclusively by the platform; admins must never submit them.
      const allStatuses = Object.values(EnumDeliveryStatus)

      allStatuses.forEach((status) => {
        const events = adminEventsForStatus(status)
        expect(events).not.toContain(EnumDeliveryEventType.OFFERED)
        expect(events).not.toContain(EnumDeliveryEventType.OFFER_EXPIRED)
        expect(events).not.toContain(EnumDeliveryEventType.NO_COURIER_AVAILABLE)
      })
    })

    it('never offers ADD_ON_JOINED in admin trigger menus for any status (row 146)', () => {
      // ADD_ON_JOINED is recorded exclusively by the backend; admins must never submit it.
      const allStatuses = Object.values(EnumDeliveryStatus)

      allStatuses.forEach((status) => {
        const events = adminEventsForStatus(status)
        expect(events).not.toContain(EnumDeliveryEventType.ADD_ON_JOINED)
      })
    })

    it('never includes OFFER_WITHDRAWN in STATE_MACHINE, ADMIN_PATH_EVENTS, or adminEventsForStatus for any status (spec 0058, AC-10)', () => {
      // OFFER_WITHDRAWN is a platform event recorded only by POST :id/withdraw-offer, never by the Trigger event menu.
      expect(ADMIN_PATH_EVENTS).not.toContain(EnumDeliveryEventType.OFFER_WITHDRAWN)

      const allStatuses = Object.values(EnumDeliveryStatus)
      for (const status of allStatuses) {
        const transitions = STATE_MACHINE[status].on
        expect(transitions).not.toHaveProperty(EnumDeliveryEventType.OFFER_WITHDRAWN)
        expect(adminEventsForStatus(status)).not.toContain(EnumDeliveryEventType.OFFER_WITHDRAWN)
        expect(adminEventsForStatus(status, {})).not.toContain(EnumDeliveryEventType.OFFER_WITHDRAWN)
        expect(
          adminEventsForStatus(status, { matchedCourierId: 'c-matched', courierId: null })
        ).not.toContain(EnumDeliveryEventType.OFFER_WITHDRAWN)
        expect(
          adminEventsForStatus(status, { matchedCourierId: null, courierId: 'c-assigned' })
        ).not.toContain(EnumDeliveryEventType.OFFER_WITHDRAWN)
      }
    })

    it('never offers any of the four unhandled steps (ARRIVED_AT_PICKUP_LOCATION, ON_THE_WAY, ARRIVED_AT_DROPOFF_LOCATION, FULFILLED) for any status in STATE_MACHINE (Pin 1, row 176)', () => {
      const removedSteps = [
        EnumDeliveryEventType.ARRIVED_AT_PICKUP_LOCATION,
        EnumDeliveryEventType.ON_THE_WAY,
        EnumDeliveryEventType.ARRIVED_AT_DROPOFF_LOCATION,
        EnumDeliveryEventType.FULFILLED,
      ]
      const statuses = Object.keys(STATE_MACHINE) as EnumDeliveryStatus[]

      statuses.forEach((status) => {
        const eventsWithoutRiders = adminEventsForStatus(status)
        const eventsWithRider = adminEventsForStatus(status, { courierId: 'c1' })
        removedSteps.forEach((removedStep) => {
          expect(eventsWithoutRiders).not.toContain(removedStep)
          expect(eventsWithRider).not.toContain(removedStep)
        })
      })
    })

    it('ensures every event returned by adminEventsForStatus is in ADMIN_PATH_EVENTS for every status in STATE_MACHINE (Pin 2, row 176)', () => {
      const statuses = Object.keys(STATE_MACHINE) as EnumDeliveryStatus[]

      statuses.forEach((status) => {
        const eventsWithoutRiders = adminEventsForStatus(status)
        eventsWithoutRiders.forEach((event) => {
          expect(ADMIN_PATH_EVENTS).toContain(event)
        })

        const eventsWithRider = adminEventsForStatus(status, { courierId: 'c1' })
        eventsWithRider.forEach((event) => {
          expect(ADMIN_PATH_EVENTS).toContain(event)
        })
      })
    })

    it('never offers REJECTED for any status in STATE_MACHINE, with or without riders (spec 0056, AC-1, AC-4)', () => {
      // Spec 0056: REJECTED is a rider decline only, never an admin action.
      // It stays in STATE_MACHINE[ASSIGNING_COURIER] for riders, so ADMIN_PATH_EVENTS must exclude it.
      expect(STATE_MACHINE[EnumDeliveryStatus.ASSIGNING_COURIER].on).toHaveProperty(
        EnumDeliveryEventType.REJECTED
      )
      expect(ADMIN_PATH_EVENTS).not.toContain(EnumDeliveryEventType.REJECTED)

      const statuses = Object.keys(STATE_MACHINE) as EnumDeliveryStatus[]
      for (const status of statuses) {
        expect(adminEventsForStatus(status)).not.toContain(EnumDeliveryEventType.REJECTED)
        expect(adminEventsForStatus(status, {})).not.toContain(EnumDeliveryEventType.REJECTED)
        expect(
          adminEventsForStatus(status, { matchedCourierId: 'c-matched', courierId: null })
        ).not.toContain(EnumDeliveryEventType.REJECTED)
        expect(
          adminEventsForStatus(status, { matchedCourierId: null, courierId: 'c-assigned' })
        ).not.toContain(EnumDeliveryEventType.REJECTED)
      }
    })

    it('offers ACCEPTED (when a rider is present), CANCELED, and DISPATCHED only while a rider holds it, for ASSIGNING_COURIER, never REJECTED (spec 0056, AC-1; row 254)', () => {
      // Without riders argument: ACCEPTED stays included, REJECTED and FAILED are excluded.
      expect(adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER)).toEqual([
        EnumDeliveryEventType.DISPATCHED,
        EnumDeliveryEventType.ACCEPTED,
        EnumDeliveryEventType.CANCELED,
      ])

      // With no rider on the delivery: ACCEPTED is omitted too, DISPATCHED (row 254) as well, and REJECTED is never offered.
      expect(
        adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER, {
          matchedCourierId: null,
          courierId: null,
        })
      ).toEqual([EnumDeliveryEventType.CANCELED])

      // With an open offer (matchedCourierId only): ACCEPTED is offered, but nobody holds it yet, so no DISPATCHED (row 254).
      expect(
        adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER, {
          matchedCourierId: 'courier-matched-42',
          courierId: null,
        })
      ).toEqual([EnumDeliveryEventType.ACCEPTED, EnumDeliveryEventType.CANCELED])
      // With an assigned rider (courierId): DISPATCHED and ACCEPTED are offered, REJECTED is not.
      expect(
        adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER, {
          matchedCourierId: null,
          courierId: 'courier-assigned-99',
        })
      ).toEqual([
        EnumDeliveryEventType.DISPATCHED,
        EnumDeliveryEventType.ACCEPTED,
        EnumDeliveryEventType.CANCELED,
      ])
    })

    it('never offers DROPPED_OFF in any status, with or without riders, while STATE_MACHINE allows PICKED_UP -> DROPPED_OFF (spec 0055, AC-6, AC-9)', () => {
      // Spec 0055: STATE_MACHINE gains PICKED_UP -> DROPPED_OFF, and an admin finishes a delivery
      // through Mark delivered for the rider (finish-for-rider), never through the Trigger event menu.
      expect(STATE_MACHINE[EnumDeliveryStatus.PICKED_UP].on[EnumDeliveryEventType.DROPPED_OFF]).toBe(
        EnumDeliveryStatus.DROPPED_OFF
      )
      expect(ADMIN_PATH_EVENTS).not.toContain(EnumDeliveryEventType.DROPPED_OFF)

      const statuses = Object.keys(STATE_MACHINE) as EnumDeliveryStatus[]
      for (const status of statuses) {
        expect(adminEventsForStatus(status)).not.toContain(EnumDeliveryEventType.DROPPED_OFF)
        expect(adminEventsForStatus(status, {})).not.toContain(EnumDeliveryEventType.DROPPED_OFF)
        expect(
          adminEventsForStatus(status, { matchedCourierId: 'c-matched', courierId: null })
        ).not.toContain(EnumDeliveryEventType.DROPPED_OFF)
        expect(
          adminEventsForStatus(status, { matchedCourierId: null, courierId: 'c-assigned' })
        ).not.toContain(EnumDeliveryEventType.DROPPED_OFF)
      }

      // In all three picked up statuses, only CANCELED remains in the Trigger event menu.
      expect(adminEventsForStatus(EnumDeliveryStatus.PICKED_UP, { courierId: 'c1' })).toEqual([
        EnumDeliveryEventType.CANCELED,
      ])
      expect(adminEventsForStatus(EnumDeliveryStatus.ON_THE_WAY, { courierId: 'c1' })).toEqual([
        EnumDeliveryEventType.CANCELED,
      ])
      expect(
        adminEventsForStatus(EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION, { courierId: 'c1' })
      ).toEqual([EnumDeliveryEventType.CANCELED])
    })
  })

  // Row 254: a step only a rider takes (DISPATCHED, PICKED_UP) is never offered while no rider holds the delivery.
  describe('rider steps need a rider (row 254)', () => {
    const RIDER_STEPS = [EnumDeliveryEventType.DISPATCHED, EnumDeliveryEventType.PICKED_UP]
    const statuses = Object.keys(STATE_MACHINE) as EnumDeliveryStatus[]

    it('leaves DISPATCHED out of a waiting delivery with an open offer but nobody holding it (the row\'s case)', () => {
      const events = adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER, {
        matchedCourierId: 'courier-offered-1',
        courierId: null,
      })
      expect(events).not.toContain(EnumDeliveryEventType.DISPATCHED)
      expect(events).toEqual([EnumDeliveryEventType.ACCEPTED, EnumDeliveryEventType.CANCELED])
    })

    it('treats courierId null, undefined, empty text and a missing key alike: no rider step in any status', () => {
      const noRider = [
        { matchedCourierId: null, courierId: null },
        { matchedCourierId: undefined, courierId: undefined },
        { matchedCourierId: '', courierId: '' },
        { matchedCourierId: 'courier-offered-1', courierId: '' },
        { matchedCourierId: 'courier-offered-1' },
        {},
      ]
      for (const status of statuses) {
        for (const riders of noRider) {
          const events = adminEventsForStatus(status, riders)
          for (const step of RIDER_STEPS) {
            expect({ status, riders, offered: events.includes(step), step }).toEqual({
              status,
              riders,
              offered: false,
              step,
            })
          }
        }
      }
    })

    it('still offers DISPATCHED and PICKED_UP while a rider holds the delivery', () => {
      const withRider = { matchedCourierId: null, courierId: 'c1' }
      expect(adminEventsForStatus(EnumDeliveryStatus.ACCEPTED, withRider)).toEqual([
        EnumDeliveryEventType.DISPATCHED,
        EnumDeliveryEventType.PICKED_UP,
        EnumDeliveryEventType.CANCELED,
      ])
      expect(adminEventsForStatus(EnumDeliveryStatus.DISPATCHED, withRider)).toEqual([
        EnumDeliveryEventType.PICKED_UP,
        EnumDeliveryEventType.CANCELED,
      ])
      expect(adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER, withRider)).toContain(
        EnumDeliveryEventType.DISPATCHED
      )
    })

    it('keeps the old list when no riders object is passed (the rider check needs the delivery)', () => {
      expect(adminEventsForStatus(EnumDeliveryStatus.ACCEPTED)).toEqual([
        EnumDeliveryEventType.DISPATCHED,
        EnumDeliveryEventType.PICKED_UP,
        EnumDeliveryEventType.CANCELED,
      ])
      expect(adminEventsForStatus(EnumDeliveryStatus.DISPATCHED)).toEqual([
        EnumDeliveryEventType.PICKED_UP,
        EnumDeliveryEventType.CANCELED,
      ])
    })

    it('still offers CANCELED on a delivery nobody holds, so a waiting order can be cancelled', () => {
      expect(
        adminEventsForStatus(EnumDeliveryStatus.ASSIGNING_COURIER, { matchedCourierId: null, courierId: null })
      ).toEqual([EnumDeliveryEventType.CANCELED])
      expect(adminEventsForStatus(EnumDeliveryStatus.ACCEPTED, { courierId: null })).toEqual([
        EnumDeliveryEventType.CANCELED,
      ])
    })
  })

  describe('courierIdForAdminEvent', () => {
    const fullDelivery = {
      matchedCourierId: 'courier-matched-42',
      courierId: 'courier-assigned-99',
    }

    it('returns undefined for any event type other than ACCEPTED', () => {
      const nonAcceptedEvents = [
        EnumDeliveryEventType.DISPATCHED,
        EnumDeliveryEventType.ARRIVED_AT_PICKUP_LOCATION,
        EnumDeliveryEventType.PICKED_UP,
        EnumDeliveryEventType.ON_THE_WAY,
        EnumDeliveryEventType.ARRIVED_AT_DROPOFF_LOCATION,
        EnumDeliveryEventType.DROPPED_OFF,
        EnumDeliveryEventType.CANCELED,
      ]

      nonAcceptedEvents.forEach((eventType) => {
        expect(courierIdForAdminEvent(eventType, fullDelivery)).toBeUndefined()
      })
    })

    it('prefers matchedCourierId for ACCEPTED event when both matchedCourierId and courierId are present', () => {
      const result = courierIdForAdminEvent(EnumDeliveryEventType.ACCEPTED, fullDelivery)
      expect(result).toBe('courier-matched-42')
    })

    it('falls back to courierId for ACCEPTED event when matchedCourierId is missing or empty', () => {
      const deliveryWithoutMatched = {
        matchedCourierId: undefined,
        courierId: 'courier-assigned-99',
      }
      expect(courierIdForAdminEvent(EnumDeliveryEventType.ACCEPTED, deliveryWithoutMatched)).toBe(
        'courier-assigned-99'
      )

      const deliveryWithEmptyMatched = {
        matchedCourierId: '',
        courierId: 'courier-assigned-99',
      }
      expect(courierIdForAdminEvent(EnumDeliveryEventType.ACCEPTED, deliveryWithEmptyMatched)).toBe(
        'courier-assigned-99'
      )
    })

    it('returns undefined for ACCEPTED event when neither matchedCourierId nor courierId is present', () => {
      const deliveryWithNoCouriers = {
        matchedCourierId: undefined,
        courierId: undefined,
      }
      expect(courierIdForAdminEvent(EnumDeliveryEventType.ACCEPTED, deliveryWithNoCouriers)).toBeUndefined()

      const deliveryWithEmptyStrings = {
        matchedCourierId: '',
        courierId: '',
      }
      expect(courierIdForAdminEvent(EnumDeliveryEventType.ACCEPTED, deliveryWithEmptyStrings)).toBeUndefined()
    })
  })

  describe('ADMIN_PATH_EVENTS backend parity (Pin 3, row 176)', () => {
    const backendPaths = getBackendPaths()
    if (backendPaths.shouldSkip) {
      warnBackendAbsentOnce(backendPaths.backendDir, 'ADMIN_PATH_EVENTS backend parity check')
    }

    const itBackend = backendPaths.shouldSkip ? it.skip : it

    itBackend('matches submitDeliveryEvent switch cases in delivery.domain.service.ts both ways', () => {
      assertBackendFilesExist(backendPaths, {
        'delivery service file': backendPaths.backendDeliveryServicePath,
      })

      const content = fs.readFileSync(backendPaths.backendDeliveryServicePath, 'utf8')

      const submitIndex = content.indexOf('async submitDeliveryEvent')
      expect(submitIndex).toBeGreaterThan(-1)
      const afterSubmit = content.slice(submitIndex)

      const switchIndex = afterSubmit.indexOf('switch (event.eventType)')
      expect(switchIndex).toBeGreaterThan(-1)

      const defaultIndex = afterSubmit.indexOf('default:', switchIndex)
      expect(defaultIndex).toBeGreaterThan(-1)

      const switchBody = afterSubmit.slice(switchIndex, defaultIndex)

      // Strip block comments /* ... */ and single-line comments // ...
      const sanitizedSwitchBody = switchBody
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')

      const caseRegex = /case\s+EnumDeliveryEventType\.(\w+):/g
      const cases: string[] = []
      let match: RegExpExecArray | null
      while ((match = caseRegex.exec(sanitizedSwitchBody)) !== null) {
        if (match[1]) {
          cases.push(match[1])
        }
      }

      // Exclude the cases that only refuse: REASSIGNED (it has its own endpoint), REJECTED (spec 0056: a decline
      // is the rider's answer, so the admin path answers 400 ADMIN_REJECTED_REFUSED), DROPPED_OFF (spec 0055: an
      // admin finishes a delivery through finish-for-rider), FOOD_RETURNED / FOOD_NOT_RETURNED (spec 0081,
      // AC-10: cancelled food is recorded through POST /api/admin/v1/deliveries/:id/food-outcome), and
      // CANCELLATION_CORRECTED / PARTNER_CHARGE_WAIVED / PARTNER_CHARGE_PUT_BACK (spec 0110, AC-9: recorded only
      // through the cancellation correction and partner charge routes).
      const REFUSED_BY_ADMIN_PATH = [
        'REASSIGNED',
        'REJECTED',
        'DROPPED_OFF',
        'FOOD_RETURNED',
        'FOOD_NOT_RETURNED',
        'CANCELLATION_CORRECTED',
        'PARTNER_CHARGE_WAIVED',
        'PARTNER_CHARGE_PUT_BACK',
      ]
      const backendHandledEvents = cases.filter((c) => !REFUSED_BY_ADMIN_PATH.includes(c))

      const adminPathEventNames = ADMIN_PATH_EVENTS.map(String)

      expect([...adminPathEventNames].sort()).toEqual([...backendHandledEvents].sort())
      expect(adminPathEventNames).not.toContain('FOOD_RETURNED')
      expect(adminPathEventNames).not.toContain('FOOD_NOT_RETURNED')
      expect(adminPathEventNames).not.toContain('CANCELLATION_CORRECTED')
      expect(adminPathEventNames).not.toContain('PARTNER_CHARGE_WAIVED')
      expect(adminPathEventNames).not.toContain('PARTNER_CHARGE_PUT_BACK')
    })
  })
})
