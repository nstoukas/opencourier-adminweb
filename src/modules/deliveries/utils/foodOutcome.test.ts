import type { DeliveryAdminDto, DeliveryEventAdminDto, DeliveryPaymentAdmin } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import type { Formats } from '@/i18n/useFormat'
import { formatDateTime } from '@/i18n/format'
import { foodRecordLines, isLongAfterCancel, riderCanStillAnswer, riderNameOf } from './foodOutcome'

const tEn = createI18n('en').t
const tEl = createI18n('el').t

const fEn: Pick<Formats, 'dateTime'> = { dateTime: (value) => formatDateTime(value, 'en') }
const fEl: Pick<Formats, 'dateTime'> = { dateTime: (value) => formatDateTime(value, 'el') }

const recordedAt = new Date('2026-12-22T12:15:00.000Z')

function makeDelivery(overrides: Partial<DeliveryAdminDto> = {}): DeliveryAdminDto {
  return {
    id: 'del-81',
    status: 'CANCELED',
    currencyCode: 'EUR',
    courierId: 'courier-1',
    cancelledAt: new Date('2026-12-22T10:00:00.000Z'),
    cancelledFromStatus: 'PICKED_UP',
    ...overrides,
  } as DeliveryAdminDto
}

function makeFoodEvent(
  type: 'FOOD_RETURNED' | 'FOOD_NOT_RETURNED',
  actor: string,
  overrides: Partial<DeliveryEventAdminDto> = {}
): DeliveryEventAdminDto {
  return {
    id: `ev-${type}-${actor}`,
    type,
    actor,
    eventSource: 'OPENCOURIER',
    oldStatus: 'CANCELED',
    newStatus: 'CANCELED',
    transitionSuccessful: true,
    message: null,
    createdAt: recordedAt,
    ...overrides,
  }
}

describe('foodOutcome utilities (spec 0081, AC-11, AC-12)', () => {
  describe('foodRecordLines', () => {
    it('returns no lines when nothing is recorded yet', () => {
      const delivery = makeDelivery({ foodOutcome: null, foodOutcomeAt: null, payments: [] })
      expect(foodRecordLines(delivery, [], tEn, fEn)).toEqual([])
    })

    it('names the rider when the newest successful matching food event has actor COURIER (English and Greek)', () => {
      const delivery = makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt })
      const events = [makeFoodEvent('FOOD_RETURNED', 'COURIER')]

      expect(foodRecordLines(delivery, events, tEn, fEn)).toEqual([
        `Recorded by the rider, ${fEn.dateTime(recordedAt)}`,
      ])
      expect(foodRecordLines(delivery, events, tEl, fEl)).toEqual([
        `Κατέγραψε ο διανομέας, ${fEl.dateTime(recordedAt)}`,
      ])
    })

    it('names dispatch when the newest successful matching food event has actor ADMIN (English and Greek)', () => {
      const delivery = makeDelivery({ foodOutcome: 'NOT_RETURNED', foodOutcomeAt: recordedAt })
      const events = [makeFoodEvent('FOOD_NOT_RETURNED', 'ADMIN')]

      expect(foodRecordLines(delivery, events, tEn, fEn)).toEqual([
        `Recorded by dispatch, ${fEn.dateTime(recordedAt)}`,
      ])
      expect(foodRecordLines(delivery, events, tEl, fEl)).toEqual([
        `Κατέγραψε ο συντονισμός, ${fEl.dateTime(recordedAt)}`,
      ])
    })

    it('uses the newest successful food event when a rider answer was later corrected by dispatch', () => {
      const delivery = makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt })
      // Events are ordered oldest first; the correction by ADMIN is last.
      const events = [
        makeFoodEvent('FOOD_NOT_RETURNED', 'COURIER', { id: 'ev-1' }),
        makeFoodEvent('FOOD_RETURNED', 'ADMIN', { id: 'ev-2' }),
      ]

      expect(foodRecordLines(delivery, events, tEn, fEn)).toEqual([
        `Recorded by dispatch, ${fEn.dateTime(recordedAt)}`,
      ])
    })

    it('gives only the time when events could not be loaded (undefined), hold no food event, or only a failed one', () => {
      const delivery = makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt })
      const onlyTimeEn = `Recorded ${fEn.dateTime(recordedAt)}`
      const onlyTimeEl = `Καταγράφηκε ${fEl.dateTime(recordedAt)}`

      // Events failed to load -> undefined
      expect(foodRecordLines(delivery, undefined, tEn, fEn)).toEqual([onlyTimeEn])
      expect(foodRecordLines(delivery, undefined, tEl, fEl)).toEqual([onlyTimeEl])

      // Events loaded, but no food event
      expect(foodRecordLines(delivery, [], tEn, fEn)).toEqual([onlyTimeEn])

      // Failed food event must be ignored
      const failedEvent = makeFoodEvent('FOOD_RETURNED', 'ADMIN', { transitionSuccessful: false })
      expect(foodRecordLines(delivery, [failedEvent], tEn, fEn)).toEqual([onlyTimeEn])
    })

    it('gives only the time when the newest food event is about a different answer than the card shows', () => {
      // Delivery already reflects dispatch's correction to RETURNED, while the events fetch still holds only
      // the rider's earlier FOOD_NOT_RETURNED event: never credit the rider for dispatch's correction.
      const delivery = makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt })
      const staleEvents = [makeFoodEvent('FOOD_NOT_RETURNED', 'COURIER')]

      expect(foodRecordLines(delivery, staleEvents, tEn, fEn)).toEqual([
        `Recorded ${fEn.dateTime(recordedAt)}`,
      ])
      expect(foodRecordLines(delivery, staleEvents, tEl, fEl)).toEqual([
        `Καταγράφηκε ${fEl.dateTime(recordedAt)}`,
      ])
    })

    it('omits the recorded time line when foodOutcomeAt is empty', () => {
      const delivery = makeDelivery({ foodOutcome: 'NOT_RETURNED', foodOutcomeAt: null })
      const events = [makeFoodEvent('FOOD_NOT_RETURNED', 'ADMIN')]

      expect(foodRecordLines(delivery, events, tEn, fEn)).toEqual([])
    })

    it('adds "No pay recorded for the trip back" only for RETURNED when payments is sent without RETURN_TRIP', () => {
      const cancelPay: DeliveryPaymentAdmin = {
        reason: 'CANCELLATION',
        amount: 300,
        currencyCode: 'EUR',
        courierId: 'courier-1',
        courierName: 'Nikos K.',
        settledAt: null,
        createdAt: '2026-12-22T10:00:00.000Z',
      }
      const returnTripPay: DeliveryPaymentAdmin = {
        reason: 'RETURN_TRIP',
        amount: 200,
        currencyCode: 'EUR',
        courierId: 'courier-1',
        courierName: 'Nikos K.',
        settledAt: null,
        createdAt: '2026-12-22T12:15:00.000Z',
      }
      const events = [makeFoodEvent('FOOD_RETURNED', 'ADMIN')]

      // RETURNED with empty payments list -> shows noTripPay (English and Greek)
      expect(
        foodRecordLines(makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: [] }), events, tEn, fEn)
      ).toEqual([
        `Recorded by dispatch, ${fEn.dateTime(recordedAt)}`,
        'No pay recorded for the trip back',
      ])
      expect(
        foodRecordLines(makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: [] }), events, tEl, fEl)
      ).toEqual([
        `Κατέγραψε ο συντονισμός, ${fEl.dateTime(recordedAt)}`,
        'Δεν έχει καταγραφεί αμοιβή επιστροφής',
      ])

      // RETURNED with only CANCELLATION payment -> shows noTripPay
      expect(
        foodRecordLines(
          makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: [cancelPay] }),
          events,
          tEn,
          fEn
        )
      ).toContain('No pay recorded for the trip back')

      // RETURNED with RETURN_TRIP payment -> does NOT show noTripPay
      expect(
        foodRecordLines(
          makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: [cancelPay, returnTripPay] }),
          events,
          tEn,
          fEn
        )
      ).toEqual([`Recorded by dispatch, ${fEn.dateTime(recordedAt)}`])

      // RETURNED when payments was not sent (undefined) -> does NOT show noTripPay
      expect(
        foodRecordLines(
          makeDelivery({ foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt, payments: undefined }),
          events,
          tEn,
          fEn
        )
      ).toEqual([`Recorded by dispatch, ${fEn.dateTime(recordedAt)}`])

      // NOT_RETURNED with empty payments list -> does NOT show noTripPay
      expect(
        foodRecordLines(
          makeDelivery({ foodOutcome: 'NOT_RETURNED', foodOutcomeAt: recordedAt, payments: [] }),
          [makeFoodEvent('FOOD_NOT_RETURNED', 'ADMIN')],
          tEn,
          fEn
        )
      ).toEqual([`Recorded by dispatch, ${fEn.dateTime(recordedAt)}`])
    })
  })

  describe('riderNameOf', () => {
    const payments: DeliveryPaymentAdmin[] = [
      {
        reason: 'REASSIGNMENT',
        amount: 150,
        currencyCode: 'EUR',
        courierId: 'other-rider',
        courierName: 'Other Rider',
        settledAt: null,
        createdAt: '2026-12-22T09:50:00.000Z',
      },
      {
        reason: 'CANCELLATION',
        amount: 300,
        currencyCode: 'EUR',
        courierId: 'courier-1',
        courierName: 'Maria P.',
        settledAt: null,
        createdAt: '2026-12-22T10:00:00.000Z',
      },
    ]

    it('prefers the name from the page courierNameById map', () => {
      const map = new Map([['courier-1', 'Maria Papadopoulou']])
      expect(riderNameOf(makeDelivery({ courierId: 'courier-1', payments }), map)).toBe('Maria Papadopoulou')
    })

    it('falls back to the matching rider payment courierName when absent or blank in courierNameById', () => {
      expect(riderNameOf(makeDelivery({ courierId: 'courier-1', payments }), new Map())).toBe('Maria P.')
      expect(riderNameOf(makeDelivery({ courierId: 'courier-1', payments }), new Map([['courier-1', '']]))).toBe(
        'Maria P.'
      )
      expect(riderNameOf(makeDelivery({ courierId: 'courier-1', payments }))).toBe('Maria P.')
    })

    it('falls back to courierId when neither courierNameById nor that rider payments have a name', () => {
      const onlyOtherRiderPayment = [payments[0] as DeliveryPaymentAdmin]
      expect(riderNameOf(makeDelivery({ courierId: 'courier-1', payments: onlyOtherRiderPayment }), new Map())).toBe(
        'courier-1'
      )
      expect(riderNameOf(makeDelivery({ courierId: 'courier-1', payments: [] }))).toBe('courier-1')
    })

    it('returns em dash when the delivery has no courierId', () => {
      expect(riderNameOf(makeDelivery({ courierId: null }), new Map())).toBe('—')
      expect(riderNameOf(makeDelivery({ courierId: undefined }), new Map())).toBe('—')
    })
  })

  describe('riderCanStillAnswer', () => {
    const cancelledAt = new Date('2026-12-22T10:00:00.000Z')

    it('returns true strictly within 24 hours of the cancellation', () => {
      expect(riderCanStillAnswer(cancelledAt, new Date('2026-12-22T10:00:00.000Z'))).toBe(true)
      expect(riderCanStillAnswer(cancelledAt, new Date('2026-12-23T09:59:59.999Z'))).toBe(true)
    })

    it('returns false at exactly 24 hours and after', () => {
      expect(riderCanStillAnswer(cancelledAt, new Date('2026-12-23T10:00:00.000Z'))).toBe(false)
      expect(riderCanStillAnswer(cancelledAt, new Date('2026-12-25T10:00:00.000Z'))).toBe(false)
    })
  })

  describe('isLongAfterCancel', () => {
    const cancelledAt = new Date('2026-12-22T10:00:00.000Z')

    it('returns false up to and including exactly 3 hours after the cancellation', () => {
      expect(isLongAfterCancel(cancelledAt, new Date('2026-12-22T10:20:00.000Z'))).toBe(false)
      expect(isLongAfterCancel(cancelledAt, new Date('2026-12-22T13:00:00.000Z'))).toBe(false)
    })

    it('returns true strictly more than 3 hours after the cancellation', () => {
      expect(isLongAfterCancel(cancelledAt, new Date('2026-12-22T13:00:00.001Z'))).toBe(true)
      expect(isLongAfterCancel(cancelledAt, new Date('2026-12-22T13:01:00.000Z'))).toBe(true)
    })
  })
})
