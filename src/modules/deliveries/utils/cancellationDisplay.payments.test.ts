// Row 253 (adminweb half): `paymentLines` and `chargeLines` word every payment and charge on a cancelled
// delivery, one line each, in the reader's language. A charge reads as the charges pages word it
// (`reasonText`), and every reason the backend can send has words in both languages: the lists are
// compared with the backend's Prisma enums, both ways (honours OPENCOURIER_BACKEND_DIR and REQUIRE_BACKEND=1).
import { chargeLines, paymentLines } from './cancellationDisplay'
import { createI18n } from '@/i18n/createI18n'
import { formatMoney } from '@/i18n/format'
import { deliveries as enDeliveries } from '@/i18n/resources/en/deliveries'
import { deliveries as elDeliveries } from '@/i18n/resources/el/deliveries'
import { compareSets, getBackendPaths, parsePrismaEnums, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import type { DeliveryChargeAdmin, DeliveryPaymentAdmin } from '@/backend-admin-sdk'

const tEn = createI18n('en').t
const tEl = createI18n('el').t
// A plain money formatter, so the lines' own wording is what is checked.
const f = { money: (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency}` }

const payment = (overrides: Partial<DeliveryPaymentAdmin>): DeliveryPaymentAdmin => ({
  reason: 'CANCELLATION',
  amount: 350,
  currencyCode: 'EUR',
  courierId: 'courier-abcdef123456',
  courierName: 'Nikos K.',
  settledAt: null,
  createdAt: '2026-12-13T10:00:00.000Z',
  ...overrides,
})

const charge = (reason: string, amount = 400): DeliveryChargeAdmin => ({
  reason,
  amount,
  currencyCode: 'EUR',
  createdAt: '2026-12-13T09:30:00.000Z',
})

describe('paymentLines (row 253)', () => {
  it('gives one line per payment, in the order sent: name, amount, reason', () => {
    const lines = paymentLines(
      [payment({ reason: 'REASSIGNMENT', amount: 150, courierName: 'Maria' }), payment({ reason: 'WAITING', amount: 80 })],
      tEn,
      f
    )
    expect(lines).toEqual(['Maria: 1.50 EUR (job given to another rider)', 'Nikos K.: 0.80 EUR (waiting at the restaurant)'])
  })

  it('says a settled payout was counted inside the delivery’s pay, in English and Greek', () => {
    const settled = payment({ reason: 'REASSIGNMENT', settledAt: '2026-12-13T10:30:00.000Z' })
    expect(paymentLines([settled], tEn, f)).toEqual([
      'Nikos K.: 3.50 EUR (job given to another rider), counted inside the delivery’s pay',
    ])
    expect(paymentLines([settled], tEl, f)).toEqual([
      'Nikos K.: 3.50 EUR (η παραγγελία δόθηκε σε άλλον διανομέα), μετρήθηκε μέσα στην αμοιβή της παραγγελίας',
    ])
  })

  it('an unsettled payout carries no settled words', () => {
    expect(paymentLines([payment({})], tEn, f)[0]).not.toContain('counted inside')
  })

  it('falls back to the last six characters of the rider id when there is no name', () => {
    expect(paymentLines([payment({ courierName: null })], tEn, f)).toEqual(['123456: 3.50 EUR (cancelled job)'])
    expect(paymentLines([payment({ courierName: '' })], tEn, f)).toEqual(['123456: 3.50 EUR (cancelled job)'])
  })

  it('shows a reason newer than this copy as itself rather than a missing key', () => {
    expect(paymentLines([payment({ reason: 'SOMETHING_NEW' })], tEn, f)).toEqual(['Nikos K.: 3.50 EUR (SOMETHING_NEW)'])
  })

  it('gives no lines for no payments', () => {
    expect(paymentLines([], tEn, f)).toEqual([])
  })
})

describe('paymentLines without harsh weather (row 419, spec 0112 AC-16)', () => {
  // Real money formatters matching what useFormat provides in English and Greek.
  const fEn = { money: (cents: number, currency: string) => formatMoney(cents, currency, 'en') }
  const fEl = { money: (cents: number, currency: string) => formatMoney(cents, currency, 'el') }

  it('adds "without harsh weather" inside the brackets in English and Greek when withoutWeather is true', () => {
    const marked = payment({ reason: 'CANCELLATION', amount: 500, withoutWeather: true })

    expect(paymentLines([marked], tEn, fEn)).toEqual(['Nikos K.: €5.00 (cancelled job, without harsh weather)'])
    expect(paymentLines([marked], tEl, fEl)).toEqual([
      `Nikos K.: ${formatMoney(500, 'EUR', 'el')} (ακυρωμένη παραγγελία, χωρίς κακοκαιρία)`,
    ])
  })

  it('reads as before when withoutWeather is false (e.g. paid with the supplement)', () => {
    const withSupplement = payment({ reason: 'CANCELLATION', amount: 600, withoutWeather: false })

    expect(paymentLines([withSupplement], tEn, fEn)).toEqual(['Nikos K.: €6.00 (cancelled job)'])
    expect(paymentLines([withSupplement], tEl, fEl)).toEqual([
      `Nikos K.: ${formatMoney(600, 'EUR', 'el')} (ακυρωμένη παραγγελία)`,
    ])
  })

  it('reads as before when withoutWeather is missing (an older server)', () => {
    // payment() omits withoutWeather by default, matching an older server response.
    const older = payment({ reason: 'CANCELLATION', amount: 500 })

    expect(paymentLines([older], tEn, fEn)).toEqual(['Nikos K.: €5.00 (cancelled job)'])
    expect(paymentLines([older], tEl, fEl)).toEqual([
      `Nikos K.: ${formatMoney(500, 'EUR', 'el')} (ακυρωμένη παραγγελία)`,
    ])
  })

  it('adds the wording only to the marked line on a list with a cancelled job and a return trip', () => {
    const list = [
      payment({ reason: 'CANCELLATION', amount: 500, withoutWeather: true }),
      payment({ reason: 'RETURN_TRIP', amount: 300, withoutWeather: false }),
      payment({ reason: 'REASSIGNMENT', amount: 200 }),
    ]

    expect(paymentLines(list, tEn, fEn)).toEqual([
      'Nikos K.: €5.00 (cancelled job, without harsh weather)',
      'Nikos K.: €3.00 (trip back to the restaurant)',
      'Nikos K.: €2.00 (job given to another rider)',
    ])
    expect(paymentLines(list, tEl, fEl)).toEqual([
      `Nikos K.: ${formatMoney(500, 'EUR', 'el')} (ακυρωμένη παραγγελία, χωρίς κακοκαιρία)`,
      `Nikos K.: ${formatMoney(300, 'EUR', 'el')} (διαδρομή επιστροφής στο κατάστημα)`,
      `Nikos K.: ${formatMoney(200, 'EUR', 'el')} (η παραγγελία δόθηκε σε άλλον διανομέα)`,
    ])
  })

  it('keeps the settled words after the closing bracket when settledAt is also set', () => {
    const settled = payment({
      reason: 'CANCELLATION',
      amount: 500,
      withoutWeather: true,
      settledAt: '2026-12-26T10:05:00.000Z',
    })

    expect(paymentLines([settled], tEn, fEn)).toEqual([
      'Nikos K.: €5.00 (cancelled job, without harsh weather), counted inside the delivery’s pay',
    ])
    expect(paymentLines([settled], tEl, fEl)).toEqual([
      `Nikos K.: ${formatMoney(500, 'EUR', 'el')} (ακυρωμένη παραγγελία, χωρίς κακοκαιρία), μετρήθηκε μέσα στην αμοιβή της παραγγελίας`,
    ])
  })

  it('still falls back to the last six characters of the rider id and handles an unknown reason when withoutWeather is true', () => {
    const nameless = payment({ courierName: null, amount: 500, withoutWeather: true })
    const unknownReason = payment({ reason: 'FUTURE_REASON', amount: 500, withoutWeather: true })

    expect(paymentLines([nameless, unknownReason], tEn, fEn)).toEqual([
      '123456: €5.00 (cancelled job, without harsh weather)',
      'Nikos K.: €5.00 (FUTURE_REASON, without harsh weather)',
    ])
  })
})

describe('chargeLines (row 253)', () => {
  it('words each charge reason as the charges pages do, in English', () => {
    expect(chargeLines([charge('SPLIT_LEG'), charge('CANCELLATION', 500), charge('WAITING', 120)], tEn, f)).toEqual([
      "4.00 EUR (Extra rider: the order didn't fit the size it was sent as)",
      '5.00 EUR (Cancelled after a rider accepted)',
      '1.20 EUR (Rider kept waiting past the agreed ready time)',
    ])
  })

  it('words each charge reason in Greek', () => {
    expect(chargeLines([charge('SPLIT_LEG'), charge('CANCELLATION', 500)], tEl, f)).toEqual([
      '4.00 EUR (Επιπλέον διανομέας: η παραγγελία δεν χωρούσε στο μέγεθος που δηλώθηκε)',
      '5.00 EUR (Ακύρωση αφού την αποδέχτηκε διανομέας)',
    ])
  })

  it('gives no lines for no charges', () => {
    expect(chargeLines([], tEn, f)).toEqual([])
  })
})

describe('every reason the backend can send has words (row 253, compared with the backend schema)', () => {
  const backendPaths = getBackendPaths()
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'row 253 payment and charge reason checks')
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it

  itBackend('deliveries.cancellation.paymentReason in en and el holds exactly EnumCourierCompensationReason', () => {
    const enums = parsePrismaEnums(backendPaths.backendSchemaPath)
    const backendReasons = Object.keys(enums.EnumCourierCompensationReason ?? {})
    expect(backendReasons.length).toBeGreaterThan(0)

    expect(compareSets(Object.keys(enDeliveries.cancellation.paymentReason), backendReasons)).toEqual({
      missingInApp: [],
      extraInApp: [],
    })
    expect(compareSets(Object.keys(elDeliveries.cancellation.paymentReason), backendReasons)).toEqual({
      missingInApp: [],
      extraInApp: [],
    })
  })

  itBackend('every EnumPartnerChargeReason is worded by chargeLines in both languages, never as the raw code', () => {
    const enums = parsePrismaEnums(backendPaths.backendSchemaPath)
    const backendReasons = Object.keys(enums.EnumPartnerChargeReason ?? {})
    expect(backendReasons.length).toBeGreaterThan(0)

    for (const t of [tEn, tEl]) {
      const lines = chargeLines(backendReasons.map((reason) => charge(reason)), t, f)
      lines.forEach((line, index) => {
        expect(line).not.toContain(`(${backendReasons[index]})`)
      })
    }
  })
})
