// Row 253 (adminweb half): the Cancellation card lists every payment to a rider and every charge to the
// restaurant on the delivery, one line each, so money that moved before the cancel (a reassign's award, a
// split leg's charge) never reads as "None". The review's ruling: "none" (empty lists) and "not sent"
// (an older backend, lists undefined) stay apart.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CancellationCard } from './CancellationCard'
import { createI18n } from '@/i18n/createI18n'
import { formatMoney } from '@/i18n/format'
import type { DeliveryAdminDto, DeliveryChargeAdmin, DeliveryPaymentAdmin } from '@/backend-admin-sdk'

const cancelled = {
  id: 'del-253',
  status: 'CANCELED',
  currencyCode: 'EUR',
  cancelledAt: new Date('2026-12-13T10:00:00.000Z'),
  cancelledBy: 'COOP',
  cancelledFromStatus: 'DISPATCHED',
  partnerCharge: null,
} as DeliveryAdminDto

// A reassign's award to the first rider, the cancelled job pay to the second (counted inside the
// delivery's pay later, spec 0068), and a split leg's charge to the restaurant.
const reassignAward: DeliveryPaymentAdmin = {
  reason: 'REASSIGNMENT',
  amount: 150,
  currencyCode: 'EUR',
  courierId: 'courier-aaaaaa111111',
  courierName: 'Maria P.',
  settledAt: null,
  createdAt: '2026-12-13T09:40:00.000Z',
}
const payments: DeliveryPaymentAdmin[] = [
  reassignAward,
  {
    reason: 'CANCELLATION',
    amount: 350,
    currencyCode: 'EUR',
    courierId: 'courier-bbbbbb222222',
    courierName: 'Nikos K.',
    settledAt: '2026-12-13T10:05:00.000Z',
    createdAt: '2026-12-13T10:00:00.000Z',
  },
]
const charges: DeliveryChargeAdmin[] = [
  { reason: 'SPLIT_LEG', amount: 400, currencyCode: 'EUR', createdAt: '2026-12-13T09:30:00.000Z' },
]

function renderCard(delivery: DeliveryAdminDto, language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CancellationCard delivery={delivery} />
    </I18nextProvider>
  )
}

// The lines drawn under a row's label (each line is its own element inside the <dd>).
function linesOf(label: string): string[] {
  const dd = screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement
  return Array.from(dd.children).map((line) => line.textContent ?? '')
}

const money = (cents: number, language: 'en' | 'el') => formatMoney(cents, 'EUR', language)

describe('CancellationCard: every payment and charge (row 253)', () => {
  it('lists two payments and one charge as three lines, each with who, how much and why (English)', () => {
    renderCard({ ...cancelled, payments, charges })

    expect(linesOf('Paid to riders')).toEqual([
      `Maria P.: ${money(150, 'en')} (job given to another rider)`,
      `Nikos K.: ${money(350, 'en')} (cancelled job), counted inside the delivery’s pay`,
    ])
    expect(linesOf('Charged to the restaurant')).toEqual([
      `${money(400, 'en')} (Extra rider: the order didn't fit the size it was sent as)`,
    ])
    // The old rows are replaced, not shown beside the lists.
    expect(screen.queryByText('Rider’s pay')).toBeNull()
    expect(screen.queryByText('Restaurant charge')).toBeNull()
    expect(screen.queryByText('None')).toBeNull()
  })

  it('lists the same three lines in Greek', () => {
    renderCard({ ...cancelled, payments, charges }, 'el')

    expect(linesOf('Πληρωμές σε διανομείς')).toEqual([
      `Maria P.: ${money(150, 'el')} (η παραγγελία δόθηκε σε άλλον διανομέα)`,
      `Nikos K.: ${money(350, 'el')} (ακυρωμένη παραγγελία), μετρήθηκε μέσα στην αμοιβή της παραγγελίας`,
    ])
    expect(linesOf('Χρεώσεις καταστήματος')).toEqual([
      `${money(400, 'el')} (Επιπλέον διανομέας: η παραγγελία δεν χωρούσε στο μέγεθος που δηλώθηκε)`,
    ])
    expect(screen.queryByText('Αμοιβή διανομέα')).toBeNull()
    expect(screen.queryByText('Χρέωση καταστήματος')).toBeNull()
  })

  it('words every payment reason the backend sends, in both languages, never as the raw code', () => {
    const reasons: Record<string, { en: string; el: string }> = {
      CANCELLATION: { en: 'cancelled job', el: 'ακυρωμένη παραγγελία' },
      REASSIGNMENT: { en: 'job given to another rider', el: 'η παραγγελία δόθηκε σε άλλον διανομέα' },
      DISPATCH_STOP: { en: 'dispatch stop', el: 'παύση διανομών' },
      WAITING: { en: 'waiting at the restaurant', el: 'αναμονή στο κατάστημα' },
      REMOVAL: { en: 'taken off the job', el: 'αποδέσμευση από την παραγγελία' },
      RETURN_TRIP: { en: 'trip back to the restaurant', el: 'διαδρομή επιστροφής στο κατάστημα' },
      REVIEW: { en: 'pay review', el: 'αναθεώρηση αμοιβής' },
    }
    const all: DeliveryPaymentAdmin[] = Object.keys(reasons).map((reason) => ({
      reason,
      amount: 100,
      currencyCode: 'EUR',
      courierId: 'courier-cccccc333333',
      courierName: 'Eleni',
      settledAt: null,
      createdAt: '2026-12-13T09:00:00.000Z',
    }))

    for (const language of ['en', 'el'] as const) {
      const { unmount } = renderCard({ ...cancelled, payments: all, charges: [] }, language)
      const label = language === 'en' ? 'Paid to riders' : 'Πληρωμές σε διανομείς'
      expect(linesOf(label)).toEqual(
        Object.values(reasons).map((words) => `Eleni: ${money(100, language)} (${words[language]})`)
      )
      unmount()
    }
  })

  it('names a rider with no name by the last six characters of their id', () => {
    renderCard({
      ...cancelled,
      payments: [{ ...reassignAward, courierName: null }],
      charges: [],
    })
    expect(linesOf('Paid to riders')).toEqual([`111111: ${money(150, 'en')} (job given to another rider)`])
  })

  it('says "None" under each list when the backend sent empty lists (English and Greek)', () => {
    const { unmount } = renderCard({ ...cancelled, payments: [], charges: [] })
    expect(linesOf('Paid to riders')).toEqual(['None'])
    expect(linesOf('Charged to the restaurant')).toEqual(['None'])
    unmount()

    renderCard({ ...cancelled, payments: [], charges: [] }, 'el')
    expect(linesOf('Πληρωμές σε διανομείς')).toEqual(['Καμία'])
    expect(linesOf('Χρεώσεις καταστήματος')).toEqual(['Καμία'])
  })

  it('a payment with no charge lists the payment and "None" for the restaurant (not the old rows)', () => {
    renderCard({ ...cancelled, payments: [reassignAward], charges: [] })
    expect(linesOf('Paid to riders')).toHaveLength(1)
    expect(linesOf('Charged to the restaurant')).toEqual(['None'])
  })

  describe('an older backend that sends no lists (review ruling: "not sent" is not "none")', () => {
    it('keeps the old two rows when payments and charges are undefined (English)', () => {
      const { container } = renderCard({ ...cancelled, payments: undefined, charges: undefined })

      expect(screen.queryByText('Paid to riders')).toBeNull()
      expect(screen.queryByText('Charged to the restaurant')).toBeNull()
      expect(linesOf('Rider’s pay')).toEqual([
        'Paid under the co-op’s cancelled job pay: see “Courier paid for cancellation” in the events',
      ])
      expect(linesOf('Restaurant charge')).toEqual(['None'])
      expect(within(container).getByRole('heading', { name: 'Cancellation' })).toBeInTheDocument()
    })

    it('keeps the old two rows in Greek too, with the old charge amount when there was one', () => {
      renderCard(
        {
          ...cancelled,
          payments: undefined,
          charges: undefined,
          partnerCharge: { amount: 500, currencyCode: 'EUR', createdAt: '2026-12-13T10:00:00.000Z' },
        },
        'el'
      )
      expect(screen.queryByText('Πληρωμές σε διανομείς')).toBeNull()
      expect(linesOf('Αμοιβή διανομέα')).toHaveLength(1)
      expect(linesOf('Χρέωση καταστήματος')).toEqual([money(500, 'el')])
    })
  })
})

describe('CancellationCard: payment without harsh weather (row 419, spec 0112 AC-16)', () => {
  // The order itself carried a harsh weather supplement; the rider payment API returned 500 cents
  // without it. The card must display the exact payment amount unchanged, only adding the wording.
  const cancelledWithWeather = {
    ...cancelled,
    weatherPercent: 20,
    weatherFee: 100,
  } as DeliveryAdminDto

  const cancelledPayWithoutWeather: DeliveryPaymentAdmin = {
    reason: 'CANCELLATION',
    amount: 500,
    currencyCode: 'EUR',
    courierId: 'courier-bbbbbb222222',
    courierName: 'Nikos K.',
    settledAt: null,
    createdAt: '2026-12-26T10:00:00.000Z',
    withoutWeather: true,
  }

  it('shows "without harsh weather" inside the brackets in English and keeps the API amount exact', () => {
    renderCard({ ...cancelledWithWeather, payments: [cancelledPayWithoutWeather], charges: [] }, 'en')

    expect(linesOf('Paid to riders')).toEqual(['Nikos K.: €5.00 (cancelled job, without harsh weather)'])
  })

  it('shows "χωρίς κακοκαιρία" inside the brackets in Greek and keeps the API amount exact', () => {
    renderCard({ ...cancelledWithWeather, payments: [cancelledPayWithoutWeather], charges: [] }, 'el')

    expect(linesOf('Πληρωμές σε διανομείς')).toEqual([
      `Nikos K.: ${money(500, 'el')} (ακυρωμένη παραγγελία, χωρίς κακοκαιρία)`,
    ])
  })

  it('reads exactly as before when withoutWeather is false (e.g. paid with the supplement)', () => {
    const paidWithWeather: DeliveryPaymentAdmin = {
      ...cancelledPayWithoutWeather,
      amount: 600,
      withoutWeather: false,
    }

    const { unmount } = renderCard({ ...cancelledWithWeather, payments: [paidWithWeather], charges: [] }, 'en')
    expect(linesOf('Paid to riders')).toEqual(['Nikos K.: €6.00 (cancelled job)'])
    unmount()

    renderCard({ ...cancelledWithWeather, payments: [paidWithWeather], charges: [] }, 'el')
    expect(linesOf('Πληρωμές σε διανομείς')).toEqual([`Nikos K.: ${money(600, 'el')} (ακυρωμένη παραγγελία)`])
  })

  it('reads exactly as before when withoutWeather is missing (older server)', () => {
    // Omitting withoutWeather simulates a server built before row 419.
    const olderServerPayment: DeliveryPaymentAdmin = {
      reason: 'CANCELLATION',
      amount: 500,
      currencyCode: 'EUR',
      courierId: 'courier-bbbbbb222222',
      courierName: 'Nikos K.',
      settledAt: null,
      createdAt: '2026-12-26T10:00:00.000Z',
    }

    const { unmount } = renderCard({ ...cancelledWithWeather, payments: [olderServerPayment], charges: [] }, 'en')
    expect(linesOf('Paid to riders')).toEqual(['Nikos K.: €5.00 (cancelled job)'])
    unmount()

    renderCard({ ...cancelledWithWeather, payments: [olderServerPayment], charges: [] }, 'el')
    expect(linesOf('Πληρωμές σε διανομείς')).toEqual([`Nikos K.: ${money(500, 'el')} (ακυρωμένη παραγγελία)`])
  })

  it('marks only the cancelled job on a list that also has a return trip, in English and Greek', () => {
    const returnTrip: DeliveryPaymentAdmin = {
      reason: 'RETURN_TRIP',
      amount: 300,
      currencyCode: 'EUR',
      courierId: 'courier-bbbbbb222222',
      courierName: 'Nikos K.',
      settledAt: null,
      createdAt: '2026-12-26T10:15:00.000Z',
      withoutWeather: false,
    }

    const { unmount } = renderCard(
      { ...cancelledWithWeather, payments: [cancelledPayWithoutWeather, returnTrip], charges: [] },
      'en'
    )
    expect(linesOf('Paid to riders')).toEqual([
      'Nikos K.: €5.00 (cancelled job, without harsh weather)',
      'Nikos K.: €3.00 (trip back to the restaurant)',
    ])
    unmount()

    renderCard(
      { ...cancelledWithWeather, payments: [cancelledPayWithoutWeather, returnTrip], charges: [] },
      'el'
    )
    expect(linesOf('Πληρωμές σε διανομείς')).toEqual([
      `Nikos K.: ${money(500, 'el')} (ακυρωμένη παραγγελία, χωρίς κακοκαιρία)`,
      `Nikos K.: ${money(300, 'el')} (διαδρομή επιστροφής στο κατάστημα)`,
    ])
  })

  it('keeps the settled wording after the closing bracket when settledAt is also set', () => {
    const settledWithoutWeather: DeliveryPaymentAdmin = {
      ...cancelledPayWithoutWeather,
      settledAt: '2026-12-26T10:05:00.000Z',
    }

    const { unmount } = renderCard({ ...cancelledWithWeather, payments: [settledWithoutWeather], charges: [] }, 'en')
    expect(linesOf('Paid to riders')).toEqual([
      'Nikos K.: €5.00 (cancelled job, without harsh weather), counted inside the delivery’s pay',
    ])
    unmount()

    renderCard({ ...cancelledWithWeather, payments: [settledWithoutWeather], charges: [] }, 'el')
    expect(linesOf('Πληρωμές σε διανομείς')).toEqual([
      `Nikos K.: ${money(500, 'el')} (ακυρωμένη παραγγελία, χωρίς κακοκαιρία), μετρήθηκε μέσα στην αμοιβή της παραγγελίας`,
    ])
  })

  it('does not say "without harsh weather" when no payment was recorded (paid nothing or still recording)', () => {
    const { unmount } = renderCard({ ...cancelledWithWeather, payments: [], charges: [] }, 'en')
    expect(linesOf('Paid to riders')).toEqual(['None'])
    unmount()

    renderCard({ ...cancelledWithWeather, payments: [], charges: [] }, 'el')
    expect(linesOf('Πληρωμές σε διανομείς')).toEqual(['Καμία'])
  })
})
