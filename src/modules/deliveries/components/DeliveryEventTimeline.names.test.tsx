import React from 'react'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { makeStore } from '../../../redux/store'
import { prepareAdminSdk } from '../../../api'
import { DeliveryEventTimeline } from './DeliveryEventTimeline'
import { useGetDeliveryEventsQuery } from '../../../api/deliveriesApi'
import type { DeliveryEventAdminDto } from '../../../backend-admin-sdk'

// Row 255 (Done when: "people named", "every code worded"): a timeline line names the rider, the restaurant and
// the admin, and words a pay policy and who cancelled, instead of the ids and codes the record keeps. The admin
// labels come through the real hook, store and RTK slice; only the SDK under them is replaced.
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
jest.mock('../../../api/deliveriesApi', () => ({
  useGetDeliveryEventsQuery: jest.fn(),
}))

const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock
const mockUseGetDeliveryEventsQuery = useGetDeliveryEventsQuery as jest.Mock

const event = (id: string, messageCode: string, messageParams: Record<string, unknown>): DeliveryEventAdminDto =>
  ({
    id,
    type: 'ADMIN_NOTE',
    actor: 'ADMIN',
    eventSource: 'OPENCOURIER',
    oldStatus: 'ASSIGNING_COURIER',
    newStatus: 'ASSIGNING_COURIER',
    transitionSuccessful: true,
    message: 'stored English line',
    messageCode,
    messageParams,
    createdAt: new Date('2026-12-13T10:00:00Z'),
  }) as unknown as DeliveryEventAdminDto

const EVENTS = [
  event('e1', 'ADMIN_OFFERED', { courierId: 'c-ana' }),
  event('e2', 'CANCELED_BY_PARTNER', { deliveryId: 'd100', partnerId: 'p-1', cancelledBy: 'RESTAURANT' }),
  event('e3', 'REASSIGNED', {
    droppedCourierId: 'c-ana',
    newCourierId: 'c-nikos',
    policy: 'FULL_COMPENSATION',
    amount: 350,
    currency: 'EUR',
    awardId: 'aw-1',
  }),
  event('e4', 'SPLIT_REFUSED', { adminId: 'adm-1', splitId: 's-1' }),
  event('e5', 'CANCELED_BY_ADMIN', { cancelledBy: 'COOP' }),
  event('e6', 'CANCELLATION_PAY', {
    courierId: 'c-unknown',
    amount: 350,
    currency: 'EUR',
    policy: 'HALF_COMPENSATION',
    cancelledBy: 'CUSTOMER',
  }),
]

const COURIERS = new Map([
  ['c-ana', 'Ana Papadopoulou'],
  ['c-nikos', 'Nikos Georgiou'],
])

describe('DeliveryEventTimeline names people and words codes (row 255)', () => {
  const getAdminLabels = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({ adminLabels: () => ({ getAdminLabels }) })
    getAdminLabels.mockResolvedValue([{ id: 'adm-1', label: 'dispatch@coop.gr' }])
    mockUseGetDeliveryEventsQuery.mockReturnValue({ currentData: EVENTS, isLoading: false, isError: false, error: undefined })
  })

  function renderIn(language: 'en' | 'el') {
    return render(
      <Provider store={makeStore()}>
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryEventTimeline
            deliveryId="d100"
            courierNameById={COURIERS}
            restaurant={{ id: 'p-1', name: 'Souvlaki Bar' }}
          />
        </I18nextProvider>
      </Provider>,
    )
  }

  it('in English: riders, the restaurant and the admin by name; the policy and who cancelled in words', async () => {
    renderIn('en')
    expect(screen.getByText('Admin offered delivery to courier Ana Papadopoulou')).toBeInTheDocument()
    expect(
      screen.getByText('Delivery d100 was canceled by partner Souvlaki Bar (cancelled by: the restaurant)'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Admin reassigned delivery from courier Ana Papadopoulou to courier Nikos Georgiou; payout policy Full compensation awards 350 EUR (cents) to the dropped courier (award aw-1)',
      ),
    ).toBeInTheDocument()
    expect(await screen.findByText('Admin dispatch@coop.gr refused split s-1: it fits one box')).toBeInTheDocument()
    expect(screen.getByText('order canceled by admin (cancelled by: the co-op)')).toBeInTheDocument()
    // An id nobody can name stays as stored.
    expect(
      screen.getByText('Courier c-unknown paid 350 EUR (cents) under Half compensation for cancellation by the customer'),
    ).toBeInTheDocument()
    expect(getAdminLabels).toHaveBeenCalledWith(['adm-1'])
  })

  it('in Greek: the same names and words', async () => {
    renderIn('el')
    expect(screen.getByText('Ο διαχειριστής πρότεινε την παραγγελία στον διανομέα Ana Papadopoulou')).toBeInTheDocument()
    expect(
      screen.getByText('Η παραγγελία d100 ακυρώθηκε από το κατάστημα Souvlaki Bar (ακύρωση από: το κατάστημα)'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        /^Ο διαχειριστής μετέφερε την παραγγελία από τον διανομέα Ana Papadopoulou στον διανομέα Nikos Georgiou· ο κανόνας πληρωμής Πλήρης αποζημίωση δίνει .+ στον διανομέα που την έχασε \(αποζημίωση aw-1\)$/,
      ),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Ο διαχειριστής dispatch@coop.gr απέρριψε τον διαχωρισμό s-1: χωράει σε ένα κουτί'),
    ).toBeInTheDocument()
    expect(screen.getByText('Ο διαχειριστής ακύρωσε την παραγγελία (ακύρωση από: τον συνεταιρισμό)')).toBeInTheDocument()
    expect(
      screen.getByText(/^Ο διανομέας c-unknown πληρώθηκε .+ με τον κανόνα Μισή αποζημίωση για ακύρωση από τον πελάτη$/),
    ).toBeInTheDocument()
  })

  it('no line shows a raw id of a known person, a policy code or a cancelledBy code', async () => {
    const { container } = renderIn('en')
    await screen.findByText(/dispatch@coop\.gr refused/)
    const text = container.textContent ?? ''
    for (const raw of ['c-ana', 'c-nikos', 'p-1', 'adm-1', 'FULL_COMPENSATION', 'HALF_COMPENSATION', 'RESTAURANT', 'COOP', 'CUSTOMER']) {
      expect(text).not.toContain(raw)
    }
  })

  it('while the admin labels load, or if the lookup fails, the admin stays by id', async () => {
    getAdminLabels.mockRejectedValue(new Error('404'))
    renderIn('en')
    expect(screen.getByText('Admin adm-1 refused split s-1: it fits one box')).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.getByText('Admin adm-1 refused split s-1: it fits one box')).toBeInTheDocument()
  })

  it('names the restaurant only when the line is about this delivery\'s restaurant', () => {
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: [event('e9', 'CANCELED_BY_PARTNER', { deliveryId: 'd100', partnerId: 'p-other', cancelledBy: 'RESTAURANT' })],
      isLoading: false,
      isError: false,
      error: undefined,
    })
    renderIn('en')
    expect(
      screen.getByText('Delivery d100 was canceled by partner p-other (cancelled by: the restaurant)'),
    ).toBeInTheDocument()
  })
})

// Row 390 (Done when: "old deliveries keep their policy"): a line recorded under a code shows the name that code has now,
// also when the policy has left the menu. The names come through the real RTK slice.
describe('DeliveryEventTimeline words a policy by its saved name (row 390)', () => {
  const reassigned = (policy: string, id: string) =>
    event(id, 'REASSIGNED', {
      droppedCourierId: 'c-ana',
      newCourierId: 'c-nikos',
      policy,
      amount: 350,
      currency: 'EUR',
      awardId: id,
    })

  beforeEach(() => {
    jest.clearAllMocks()
    mockPrepareAdminSdk.mockReturnValue({
      adminLabels: () => ({ getAdminLabels: jest.fn().mockResolvedValue([]) }),
      config: () => ({
        getDispatchSettings: jest.fn().mockResolvedValue({
          // OLD_RAIN is not on the menu any more.
          reassignmentPayoutPolicies: { FULL_COMPENSATION: 100 },
          reassignmentPayoutPolicyNames: {
            FULL_COMPENSATION: { el: 'Όλη η αμοιβή', en: 'All of it' },
            OLD_RAIN: { el: 'Παλιά βροχή', en: 'Old rain' },
          },
        }),
      }),
    })
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: [reassigned('FULL_COMPENSATION', 'r1'), reassigned('OLD_RAIN', 'r2')],
      isLoading: false,
      isError: false,
      error: undefined,
    })
  })

  it.each([
    ['en', ['All of it', 'Old rain']],
    ['el', ['Όλη η αμοιβή', 'Παλιά βροχή']],
  ] as const)('in %s, the renamed policy and the removed one', async (language, shown) => {
    const { container } = render(
      <Provider store={makeStore()}>
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryEventTimeline deliveryId="d100" />
        </I18nextProvider>
      </Provider>,
    )
    for (const name of shown) expect(await screen.findByText(new RegExp(` ${name} `))).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/FULL_COMPENSATION|OLD_RAIN|Full compensation|Πλήρης αποζημίωση/)
  })
})
