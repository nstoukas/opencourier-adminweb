import { EnumDeliveryStatus } from '../../../shared-types'
import { createI18n } from '../../../i18n/createI18n'
import { dropoffTimeLine, estimateShown, pickupTimeLine, stepReached, type TimeLabelKey } from './deliveryTimes'

// Minimal event helper so each test only mentions the fields stepReached inspects.
const makeEvent = (newStatus: string | null, transitionSuccessful = true) => ({
  newStatus,
  transitionSuccessful,
})

describe('stepReached (row 242)', () => {
  describe('DROPPED_OFF status', () => {
    it('answers true for both PICKED_UP and DROPPED_OFF from status alone, even without events', () => {
      expect(stepReached('PICKED_UP', EnumDeliveryStatus.DROPPED_OFF, undefined)).toBe(true)
      expect(stepReached('DROPPED_OFF', EnumDeliveryStatus.DROPPED_OFF, undefined)).toBe(true)
      expect(stepReached('PICKED_UP', EnumDeliveryStatus.DROPPED_OFF, [])).toBe(true)
      expect(stepReached('DROPPED_OFF', EnumDeliveryStatus.DROPPED_OFF, [])).toBe(true)
    })
  })

  describe('picked-up in-progress statuses', () => {
    it.each([
      EnumDeliveryStatus.PICKED_UP,
      EnumDeliveryStatus.ON_THE_WAY,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
    ])('answers true for PICKED_UP and false for DROPPED_OFF on %s even while events are unloaded', (status) => {
      expect(stepReached('PICKED_UP', status, undefined)).toBe(true)
      expect(stepReached('DROPPED_OFF', status, undefined)).toBe(false)
      expect(stepReached('PICKED_UP', status, [])).toBe(true)
      expect(stepReached('DROPPED_OFF', status, [])).toBe(false)
    })
  })

  describe('statuses that do not prove pickup (before-pickup, reassigned, cancelled, failed)', () => {
    const nonProvingStatuses = [
      EnumDeliveryStatus.CREATED,
      EnumDeliveryStatus.ASSIGNING_COURIER,
      EnumDeliveryStatus.ACCEPTED,
      EnumDeliveryStatus.DISPATCHED,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
      EnumDeliveryStatus.CANCELED,
      EnumDeliveryStatus.FAILED,
    ]

    it.each(nonProvingStatuses)(
      'returns true for PICKED_UP on %s when an applied PICKED_UP event exists (covers reassign after pickup and post-pickup cancel/fail)',
      (status) => {
        const events = [
          makeEvent(EnumDeliveryStatus.CREATED, true),
          makeEvent(EnumDeliveryStatus.ACCEPTED, true),
          makeEvent(EnumDeliveryStatus.PICKED_UP, true),
          makeEvent(status, true),
        ]

        expect(stepReached('PICKED_UP', status, events)).toBe(true)
      }
    )

    it.each(nonProvingStatuses)(
      'returns false for PICKED_UP on %s when no applied PICKED_UP event exists',
      (status) => {
        const events = [
          makeEvent(EnumDeliveryStatus.CREATED, true),
          makeEvent(EnumDeliveryStatus.ASSIGNING_COURIER, true),
          makeEvent(EnumDeliveryStatus.ACCEPTED, true),
        ]

        expect(stepReached('PICKED_UP', status, events)).toBe(false)
        expect(stepReached('PICKED_UP', status, [])).toBe(false)
      }
    )

    it.each(nonProvingStatuses)(
      'ignores a refused PICKED_UP event (transitionSuccessful: false) on %s',
      (status) => {
        const events = [
          makeEvent(EnumDeliveryStatus.CREATED, true),
          makeEvent(EnumDeliveryStatus.PICKED_UP, false),
          makeEvent(null, true),
        ]

        expect(stepReached('PICKED_UP', status, events)).toBe(false)
      }
    )

    it('returns true when a refused PICKED_UP attempt is followed by an applied PICKED_UP event', () => {
      const events = [
        makeEvent(EnumDeliveryStatus.PICKED_UP, false),
        makeEvent(EnumDeliveryStatus.PICKED_UP, true),
      ]

      expect(stepReached('PICKED_UP', EnumDeliveryStatus.CANCELED, events)).toBe(true)
      expect(stepReached('PICKED_UP', EnumDeliveryStatus.ACCEPTED, events)).toBe(true)
    })

    it.each(nonProvingStatuses)(
      'returns null for PICKED_UP on %s while events are still loading (undefined)',
      (status) => {
        expect(stepReached('PICKED_UP', status, undefined)).toBeNull()
      }
    )

    it.each(nonProvingStatuses)(
      'always returns false for DROPPED_OFF on %s without needing events (cancelled/failed never read Delivered)',
      (status) => {
        expect(stepReached('DROPPED_OFF', status, undefined)).toBe(false)
        expect(stepReached('DROPPED_OFF', status, [makeEvent(EnumDeliveryStatus.PICKED_UP, true)])).toBe(false)
        // Even a stray or refused DROPPED_OFF event cannot make a non-DROPPED_OFF delivery read Delivered.
        expect(stepReached('DROPPED_OFF', status, [makeEvent(EnumDeliveryStatus.DROPPED_OFF, false)])).toBe(false)
      }
    )
  })
})

describe('pickupTimeLine (row 242)', () => {
  const sampleTime = new Date('2026-07-30T10:00:00Z')

  it('labels the time as pickedUp when pickedUp is true', () => {
    expect(pickupTimeLine(sampleTime, true)).toEqual({
      labelKey: 'pickedUp',
      value: sampleTime,
    })
  })

  it('labels the time as readyAsked when pickedUp is false', () => {
    expect(pickupTimeLine(sampleTime, false)).toEqual({
      labelKey: 'readyAsked',
      value: sampleTime,
    })
  })

  it('returns null when pickedUp is null and events have not failed (still loading)', () => {
    expect(pickupTimeLine(sampleTime, null)).toBeNull()
    expect(pickupTimeLine(sampleTime, null, false)).toBeNull()
  })

  it('uses the neutral pickupTime label when pickedUp is null and eventsFailed is true', () => {
    expect(pickupTimeLine(sampleTime, null, true)).toEqual({
      labelKey: 'pickupTime',
      value: sampleTime,
    })
  })

  it('keeps pickedUp or readyAsked even if eventsFailed is true when pickedUp is already known', () => {
    expect(pickupTimeLine(sampleTime, true, true)).toEqual({
      labelKey: 'pickedUp',
      value: sampleTime,
    })
    expect(pickupTimeLine(sampleTime, false, true)).toEqual({
      labelKey: 'readyAsked',
      value: sampleTime,
    })
  })

  it('preserves null and undefined time values', () => {
    expect(pickupTimeLine(null, false)).toEqual({ labelKey: 'readyAsked', value: null })
    expect(pickupTimeLine(undefined, true)).toEqual({ labelKey: 'pickedUp', value: undefined })
    expect(pickupTimeLine(null, null, true)).toEqual({ labelKey: 'pickupTime', value: null })
  })
})

describe('dropoffTimeLine (row 242)', () => {
  const sampleTime = new Date('2026-07-30T10:15:00Z')

  it('labels the time as delivered when delivered is true', () => {
    expect(dropoffTimeLine(sampleTime, true)).toEqual({
      labelKey: 'delivered',
      value: sampleTime,
    })
  })

  it('labels the time as dropoffAsked when delivered is false', () => {
    expect(dropoffTimeLine(sampleTime, false)).toEqual({
      labelKey: 'dropoffAsked',
      value: sampleTime,
    })
  })

  it('returns null when delivered is null and events have not failed', () => {
    expect(dropoffTimeLine(sampleTime, null)).toBeNull()
    expect(dropoffTimeLine(sampleTime, null, false)).toBeNull()
  })

  it('uses the neutral dropoffTime label when delivered is null and eventsFailed is true', () => {
    expect(dropoffTimeLine(sampleTime, null, true)).toEqual({
      labelKey: 'dropoffTime',
      value: sampleTime,
    })
  })

  it('keeps delivered or dropoffAsked even if eventsFailed is true when delivered is already known', () => {
    expect(dropoffTimeLine(sampleTime, true, true)).toEqual({
      labelKey: 'delivered',
      value: sampleTime,
    })
    expect(dropoffTimeLine(sampleTime, false, true)).toEqual({
      labelKey: 'dropoffAsked',
      value: sampleTime,
    })
  })

  it('preserves null and undefined time values', () => {
    expect(dropoffTimeLine(null, false)).toEqual({ labelKey: 'dropoffAsked', value: null })
    expect(dropoffTimeLine(undefined, true)).toEqual({ labelKey: 'delivered', value: undefined })
    expect(dropoffTimeLine(null, null, true)).toEqual({ labelKey: 'dropoffTime', value: null })
  })
})

// Row 242 rulings (run9.51): the estimated delivery time is shown only while the delivery is under way, and hidden
// on the three statuses where it has ended, the same three as request-web's order page.
describe('estimateShown (row 242 rulings)', () => {
  const ENDED = [EnumDeliveryStatus.DROPPED_OFF, EnumDeliveryStatus.CANCELED, EnumDeliveryStatus.FAILED]
  const LIVE = [
    EnumDeliveryStatus.CREATED,
    EnumDeliveryStatus.ASSIGNING_COURIER,
    EnumDeliveryStatus.ACCEPTED,
    EnumDeliveryStatus.DISPATCHED,
    EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
    EnumDeliveryStatus.PICKED_UP,
    EnumDeliveryStatus.ON_THE_WAY,
    EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
  ]

  it.each(ENDED)('hides the estimate on an ended delivery (%s)', (status) => {
    expect(estimateShown(status)).toBe(false)
  })

  it.each(LIVE)('shows the estimate while the delivery is under way (%s)', (status) => {
    expect(estimateShown(status)).toBe(true)
  })

  it('covers every delivery status: only the three ended ones hide it', () => {
    const hidden = Object.values(EnumDeliveryStatus).filter((status) => !estimateShown(status))
    expect(hidden.sort()).toEqual([...ENDED].sort())
  })

  it('reads the plain string the API sends', () => {
    expect(estimateShown('DROPPED_OFF')).toBe(false)
    expect(estimateShown('ON_THE_WAY')).toBe(true)
  })
})

describe('time label translations in English and Greek (row 242)', () => {
  const expectedLabels: Record<TimeLabelKey | 'etaAtOrder', { en: string; el: string }> = {
    readyAsked: { en: 'Ready time asked', el: 'Ζητούμενη ώρα ετοιμότητας' },
    pickedUp: { en: 'Picked up', el: 'Παραλήφθηκε' },
    pickupTime: { en: 'Pickup time', el: 'Ώρα παραλαβής' },
    dropoffAsked: { en: 'Drop off time asked', el: 'Ζητούμενη ώρα παράδοσης' },
    delivered: { en: 'Delivered', el: 'Παραδόθηκε' },
    dropoffTime: { en: 'Drop off time', el: 'Ώρα παράδοσης' },
    etaAtOrder: { en: 'Estimated delivery', el: 'Εκτιμώμενη ώρα παράδοσης' },
  }

  it('defines every time label key in both English and Greek', () => {
    const en = createI18n('en')
    const el = createI18n('el')

    for (const [key, expected] of Object.entries(expectedLabels)) {
      expect(en.t(`deliveries.details.${key}`)).toBe(expected.en)
      expect(el.t(`deliveries.details.${key}`)).toBe(expected.el)
    }
  })

  it('no longer calls the estimate the ETA when ordered, in either language (run9.50)', () => {
    expect(createI18n('en').t('deliveries.details.etaAtOrder')).not.toBe('ETA when ordered')
    expect(createI18n('el').t('deliveries.details.etaAtOrder')).not.toBe('Εκτιμώμενη άφιξη κατά την παραγγελία')
  })
})
