import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../../test-utils/machineIds'
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { useGetDeliveryEventsQuery, useGetDeliveryQuery } from '@/api/deliveriesApi'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'
import { DeliveryDetails } from './DeliveryDetails'

// Spec 0100: the delivery's page in the new design. Its head, the order of its cards, its load states, and what a
// failed refresh leaves on screen. The fields card by card are in DeliveryDetails.test.tsx.

jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))
jest.mock('next/router', () => ({ useRouter: () => ({ pathname: '/deliveries/[deliveryId]', push: jest.fn() }) }))

// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../../api/deliveriesApi', () => {
  const mutation = () => [jest.fn(), { isLoading: false }]
  const empty = () => ({ currentData: [], data: [], isLoading: false, isError: false })
  return {
    useGetDeliveryQuery: jest.fn(),
    useGetDeliveryEventsQuery: jest.fn(),
    useGetDeliveryIssuesQuery: empty,
    useGetDeliveryProductReportsQuery: empty,
    useGetDeliveryWebhookMessagesQuery: () => ({
      currentData: [
        {
          id: 'm1',
          sequence: 1,
          eventType: 'ACCEPTED',
          oldStatus: 'ASSIGNING_COURIER',
          newStatus: 'ACCEPTED',
          status: 'DELIVERED',
          tries: 1,
          lastAnswer: null,
          occurredAt: new Date('2026-07-30T10:01:00Z'),
        },
      ],
    }),
    useSubmitDeliveryEventMutation: mutation,
    useReassignDeliveryMutation: mutation,
    useAssignDeliveryToCourierMutation: mutation,
    useFinishForRiderMutation: mutation,
    useRecordFoodOutcomeMutation: mutation,
    useWithdrawOfferMutation: mutation,
    useCreateDeliveryProductReportMutation: mutation,
    useResolveProductReportMutation: mutation,
    useLazyGetDeliveryQuery: () => [jest.fn(), { isFetching: false }],
  }
})
jest.mock('../../../api/couriersApi', () => ({
  useGetAllCouriersQuery: () => ({
    data: [{ id: 'c1', firstName: 'Eleni', lastName: 'Dimitriou', phoneNumber: '+306900000000' }],
    isLoading: false,
  }),
}))
jest.mock('../../../api/configApi', () => ({ useGetDispatchSettingsQuery: () => ({ data: {} }) }))
jest.mock('../../../api/removalRequestApi', () => ({
  useGetDeliveryRemovalRequestsQuery: () => ({ data: [], currentData: [] }),
}))
jest.mock('../../../api/complaintApi', () => ({
  useGetComplaintsQuery: () => ({ currentData: { data: [], pagination: { totalItems: 0 } } }),
  useGetComplaintDeliveryRidersQuery: () => ({ data: [], currentData: [] }),
  useFileComplaintMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../../api/partnerChargeApi', () => ({
  // Spec 0110: an admin's order page asks for cancellation correction choices and can waive or put back a charge.
  useGetCancellationCorrectionQuery: () => ({ currentData: undefined, isLoading: false, isFetching: false, isError: false }),
  useCorrectCancellationMutation: () => [jest.fn(), { isLoading: false }],
  useWaivePartnerChargeMutation: () => [jest.fn(), { isLoading: false }],
  usePutBackPartnerChargeMutation: () => [jest.fn(), { isLoading: false }],
}))

const deliveryQuery = useGetDeliveryQuery as jest.Mock
const eventsQuery = useGetDeliveryEventsQuery as jest.Mock

// A delivery that has every card at once.
const delivery = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 'delivery-d100',
    status: 'DISPATCHED',
    courierId: 'c1',
    orderReference: 'ORD-1',
    currencyCode: 'EUR',
    partnerId: 'partner-1',
    pickupBusinessName: 'Volos Kitchen',
    pickupPhoneNumber: '+30 242 100 0000',
    dropoffPhoneNumber: '+306911111111',
    dropoffName: 'Giannis S.',
    customerNotes: [],
    deliveryTypes: [],
    pickupTypes: [],
    createdAt: new Date('2026-07-30T09:00:00Z'),
    pickupReadyAt: new Date('2026-07-30T10:00:00Z'),
    cancelledAt: new Date('2026-07-30T10:10:00Z'),
    cancelledBy: 'COOP',
    cancelledFromStatus: 'DISPATCHED',
    waitCharges: [{ amount: 150, currencyCode: 'EUR', createdAt: '2026-07-30T10:30:00.000Z' }],
    legNumber: 1,
    legCount: 2,
    orderLegs: [{ id: 'delivery-d100', legNumber: 1, status: 'DISPATCHED', courierId: 'c1', courierName: 'Eleni' }],
    missingLegNumbers: [2],
    offerGroupId: 'group-1',
    stackStops: [],
    offerReasons: [
      {
        id: 'reason-1',
        deliveryEventId: 'e-offered',
        courierId: 'c1',
        strategy: 'FAIRNESS',
        weights: { roadTime: 50, earnings: 30, waiting: 20 },
        values: { roadSeconds: 245, roadEstimated: true, centsPerHour: 840, waitingSeconds: 900 },
        score: 0.123,
        candidateCount: 5,
        ridersInRange: 8,
        candidates: [
          { courierId: 'other-rider-999999', roadSeconds: 777, centsPerHour: 111, waitingSeconds: 60, score: 0.9 },
        ],
        kind: 'SINGLE',
        createdAt: '2026-07-30T09:30:00.000Z',
      },
    ],
    ...overrides,
  }) as unknown as DeliveryAdminDto

const pickedUpEvent = {
  id: 'e-picked',
  type: 'PICKED_UP',
  actor: 'COURIER',
  eventSource: 'COURIER_APP',
  oldStatus: 'DISPATCHED',
  newStatus: 'PICKED_UP',
  transitionSuccessful: true,
  message: null,
  createdAt: new Date('2026-07-30T10:05:00Z'),
}

// 20:14 in Athens, the time of the spec's own example.
const ANSWERED_AT = new Date('2026-10-26T18:14:00.000Z')

// What the hook gives: `currentData` is this id's answer, `data` may still be another id's.
const answer = (overrides: Record<string, unknown> = {}) => ({
  currentData: delivery(),
  data: delivery(),
  error: undefined,
  isFetching: false,
  fulfilledTimeStamp: ANSWERED_AT.getTime(),
  refetch: jest.fn(),
  ...overrides,
})

const events = (overrides: Record<string, unknown> = {}) => ({
  currentData: [pickedUpEvent],
  error: undefined,
  isError: false,
  isFetching: false,
  refetch: jest.fn(),
  ...overrides,
})

const page = () => <DeliveryDetails deliveryId="delivery-d100" />
const follows = (first: Element, second: Element) =>
  !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
const h2 = (name: string) => screen.getByRole('heading', { level: 2, name })
const cardOf = (name: string) => within(h2(name).closest('.bg-card') as HTMLElement)

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(ANSWERED_AT)
  deliveryQuery.mockReturnValue(answer())
  eventsQuery.mockReturnValue(events())
})
afterEach(() => jest.useRealTimers())

describe('the head (AC-1, AC-10, AC-15)', () => {
  it('has the breadcrumb, one h1 with the badge beside it, when it was made, and the actions', () => {
    render(page())

    const h1 = screen.getByRole('heading', { level: 1 })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(h1).toHaveTextContent('Delivery ORD-1 · y-d100')
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Deliveries')
    expect(h1.parentElement?.querySelector('[data-status="DISPATCHED"]')).not.toBeNull()
    // The delivery of this file is leg 1 of 2 (row 397: the leg stands before the date).
    expect(screen.getByText('Leg 1 of 2 · Created 30/07/2026, 12:00')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change status' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
  })

  it('has no Message button', () => {
    render(page())
    expect(screen.queryByRole('button', { name: /message/i })).toBeNull()
  })

  it('links the restaurant and makes every phone a link', () => {
    render(page())

    const pickup = cardOf('Pickup')
    expect(pickup.getByRole('link', { name: 'Volos Kitchen' })).toHaveAttribute('href', '/partners/partner-1')
    expect(pickup.getByRole('link', { name: '+30 242 100 0000' })).toHaveAttribute('href', 'tel:+302421000000')
    expect(cardOf('Drop off').getByRole('link', { name: '+306911111111' })).toHaveAttribute('href', 'tel:+306911111111')
    expect(cardOf('Rider').getByRole('link', { name: '+306900000000' })).toBeInTheDocument()
  })
})

describe('the order of the cards (AC-3, AC-13)', () => {
  it('puts the facts first, then the events, and the history last', () => {
    render(page())

    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Rider',
      'Cancellation',
      'Pickup',
      'Drop off',
      'Order',
      'Order in 2 legs',
      'One more order added',
      'Price, from the quote',
      'Restaurant delay charges',
      'Why each offer went to its rider',
      'Product reports',
      'Complaints',
      'Complaint about the rider',
      'Rider reports',
      'Removal requests',
      "Messages to the restaurant's system",
      'What happened',
    ])
    const technical = screen.getByText('Technical details')
    expect(follows(h2("Messages to the restaurant's system"), technical)).toBe(true)
    expect(follows(technical, h2('What happened'))).toBe(true)
  })

  it('"Why this rider" keeps the chosen rider\'s own values and has no table of the others', () => {
    render(page())

    const why = h2('Why each offer went to its rider').closest('.bg-card') as HTMLElement
    expect(why).toHaveTextContent(/estimated/i)
    expect(why).toHaveTextContent('0.123')
    expect(why).toHaveTextContent('lowest of 5 compared (8 in range)')
    expect(why.querySelector('table')).toBeNull()
    // The other rider's figures (777 s of road, the end of their id) appear nowhere.
    expect(why).not.toHaveTextContent('999999')
    expect(why).not.toHaveTextContent('12 min 57 s')
  })
})

describe('load states (AC-2, AC-9)', () => {
  const previous = delivery({ id: 'previous', orderReference: 'ORD-PREVIOUS' })

  const notLoaded = (error: unknown) => answer({ currentData: undefined, data: previous, error })

  function expectHeadOnly() {
    expect(screen.getByRole('heading', { level: 1, name: 'Delivery' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Deliveries' })).toBeInTheDocument()
    // The record of another id is never shown.
    expect(screen.queryByText(/ORD-PREVIOUS/)).toBeNull()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change status' })).toBeNull()
  }

  it('first load: says "Loading" once', () => {
    deliveryQuery.mockReturnValue(notLoaded(undefined))
    render(page())

    expectHeadOnly()
    expect(screen.getAllByText(/Loading/)).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a server failure is not "not found", and offers Try again', () => {
    const refetch = jest.fn()
    deliveryQuery.mockReturnValue({ ...notLoaded({ statusCode: 500 }), refetch })
    render(page())

    expectHeadOnly()
    expect(screen.getByRole('alert')).toHaveTextContent('There was a problem loading data.')
    expect(screen.queryByText('There is no such delivery.')).toBeNull()
    expect(screen.queryByText(/Loading/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
    // The button goes away once it worked, so the keyboard's place has moved off it.
    expect(document.activeElement).toHaveAttribute('tabindex', '-1')
  })

  it('a 404 says there is no such delivery, without Try again', () => {
    deliveryQuery.mockReturnValue(notLoaded({ statusCode: 404 }))
    render(page())

    expectHeadOnly()
    expect(screen.getByRole('alert')).toHaveTextContent('There is no such delivery.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('a failed refresh keeps the page, says as of when, and offers Try again', () => {
    const refetch = jest.fn()
    deliveryQuery.mockReturnValue(answer({ error: { statusCode: 500 }, refetch }))
    render(page())

    expect(screen.getByText('Could not refresh. Shown as of 20:14.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ORD-1')
    expect(h2('Pickup')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('in Greek, a 404 is worded as the spec says', () => {
    deliveryQuery.mockReturnValue(notLoaded({ statusCode: 404 }))
    render(<I18nextProvider i18n={createI18n('el')}>{page()}</I18nextProvider>)

    expect(screen.getByRole('alert')).toHaveTextContent('Δεν υπάρχει τέτοια παραγγελία.')
  })
})

describe('the history after a failed refresh (AC-8)', () => {
  const failedRefresh = () => events({ error: { statusCode: 500 }, isError: true, fulfilledTimeStamp: Date.now() })

  it('keeps the events on screen and says so, and the other cards go on using them', () => {
    eventsQuery.mockReturnValue(failedRefresh())
    render(page())

    const history = cardOf('What happened')
    expect(history.getByText('Picked up')).toBeInTheDocument()
    expect(history.getByText(/Could not refresh\. Shown as of 20:14\./)).toBeInTheDocument()
    // The pickup time is still named from the events, not under the fallback "Pickup time".
    expect(cardOf('Pickup').getByText('Picked up')).toBeInTheDocument()
    expect(screen.queryByText('Pickup time')).toBeNull()
  })

  it('with no answer ever, says the history could not be loaded and names the times neutrally', () => {
    const refetch = jest.fn()
    eventsQuery.mockReturnValue(
      events({ currentData: undefined, error: { statusCode: 500 }, isError: true, refetch })
    )
    // A status that does not prove a pickup, so only the events could.
    deliveryQuery.mockReturnValue(answer({ currentData: delivery({ status: 'CANCELED' }) }))
    render(page())

    const history = cardOf('What happened')
    expect(history.getByRole('alert')).toHaveTextContent(/could not (be loaded|load)/i)
    expect(history.queryByRole('list')).toBeNull()
    expect(cardOf('Pickup').getByText('Pickup time')).toBeInTheDocument()
    fireEvent.click(history.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
})

describe('an erased delivery (AC-14)', () => {
  const erased = (overrides: Record<string, unknown>) =>
    answer({ currentData: delivery({ customerErasedAt: new Date('2027-01-31T02:40:00.000Z'), ...overrides }) })

  // Two statuses that each would offer something: under way has the head and rider actions, and a cancel after
  // the pickup has the food button.
  it('has no head or rider action and no Add a report', () => {
    deliveryQuery.mockReturnValue(erased({ status: 'PICKED_UP' }))
    render(page())

    const names = ['Change status', 'Cancel delivery', /reassign/i, 'Mark delivered for the rider', /add report/i]
    for (const name of names) expect(screen.queryByRole('button', { name })).toBeNull()
    expect(h2('Product reports')).toBeInTheDocument()
  })

  it('keeps the food outcome button and the complaint card', () => {
    deliveryQuery.mockReturnValue(erased({ status: 'CANCELED', cancelledFromStatus: 'PICKED_UP', foodOutcome: null }))
    render(page())

    expect(screen.getByRole('button', { name: 'Record what happened' })).toBeInTheDocument()
    expect(h2('Complaint about the rider')).toBeInTheDocument()
  })
})

// Row 364: where the rider collects and where they deliver, each in its own card.
describe.each([
  ['en', { pickup: 'Pickup', dropoff: 'Drop off', address: 'Address' }],
  ['el', { pickup: 'Παραλαβή', dropoff: 'Παράδοση', address: 'Διεύθυνση' }],
] as const)('the two addresses, in %s (row 364)', (language, words) => {
  const PICKUP = 'Ermou 120, Volos 38221'
  const DROPOFF = 'Iasonos 45, Volos 38221'

  function show(fields: Record<string, unknown>) {
    deliveryQuery.mockReturnValue(
      answer({ currentData: delivery({ pickupAddress: PICKUP, dropoffAddress: DROPOFF, ...fields }) })
    )
    render(<I18nextProvider i18n={createI18n(language)}>{page()}</I18nextProvider>)
  }
  // What a card says under "Address": one entry per line, so none and two are both seen.
  const addressesIn = (card: string) =>
    cardOf(card)
      .queryAllByText(words.address, { selector: 'dt' })
      .map((term) => term.nextElementSibling?.textContent)

  it('stand each in its own card', () => {
    show({})

    expect(addressesIn(words.pickup)).toEqual([PICKUP])
    expect(addressesIn(words.dropoff)).toEqual([DROPOFF])
  })

  it('are a dash when nothing is known', () => {
    show({ pickupAddress: null, dropoffAddress: null })

    expect(addressesIn(words.pickup)).toEqual(['—'])
    expect(addressesIn(words.dropoff)).toEqual(['—'])
  })

  // The drop off line is sent filled on purpose: the page itself must not show it.
  it('once the customer is erased, the drop off one is gone and the pickup one stays', () => {
    show({ customerErasedAt: new Date('2027-01-31T02:40:00.000Z') })

    expect(addressesIn(words.pickup)).toEqual([PICKUP])
    expect(addressesIn(words.dropoff)).toEqual([])
    expect(document.body).not.toHaveTextContent(DROPOFF)
  })
})

describe('the Cancel dialog while the page refreshes (AC-11)', () => {
  it('stays open with what was typed when the delivery ends, and through a failed refresh', () => {
    const { rerender } = render(page())
    fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
    const typed = () => within(screen.getByRole('dialog')).getByRole('textbox')
    fireEvent.change(typed(), { target: { value: 'the customer phoned' } })

    deliveryQuery.mockReturnValue(answer({ currentData: delivery({ status: 'DROPPED_OFF' }) }))
    rerender(page())
    expect(typed()).toHaveValue('the customer phoned')

    deliveryQuery.mockReturnValue(
      answer({ currentData: delivery({ status: 'DROPPED_OFF' }), error: { statusCode: 500 } })
    )
    eventsQuery.mockReturnValue(events({ error: { statusCode: 500 }, isError: true }))
    rerender(page())
    expect(typed()).toHaveValue('the customer phoned')
  })
})

// Row 397: the restaurant's number, the leg and the short code, never the machine made id.
describe('how the page names its order (row 397)', () => {
  const open = (overrides: Record<string, unknown>, language: 'en' | 'el' = 'en') => {
    deliveryQuery.mockReturnValue(answer({ currentData: delivery(overrides) }))
    render(
      <I18nextProvider i18n={createI18n(language)}>
        {page()}
      </I18nextProvider>
    )
    return screen.getByRole('heading', { level: 1 })
  }
  const leg = { id: LEG_ID, orderReference: SPLIT_REFERENCE, legNumber: 2, legCount: 3 }

  it.each([
    ['en', 'Delivery T358-B · nxykvk', /^Leg 2 of 3 · Created /, 'Leg 2 of 3'],
    ['el', 'T358-B · nxykvk', /^Σκέλος 2 από 3 · /, 'Σκέλος 2 από 3'],
  ] as const)('%s, a leg of a split order', (language, title, line) => {
    expect(open(leg, language)).toHaveTextContent(title)
    expect(screen.getByText(line)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: language === 'en' ? 'Breadcrumb' : 'Διαδρομή' })).toHaveTextContent(
      'T358-B · nxykvk',
    )
    expect(screen.getByText('T358-B')).toBeInTheDocument()
    expectNoMachineId()
  })

  it('a portal order with a bare id: the short code title and the created date alone', () => {
    expect(open({ id: BARE_ID, orderReference: QUOTE_ID, legNumber: null, legCount: null })).toHaveTextContent(
      /^Delivery q2w3er$/,
    )
    expect(screen.getByText(/^Created /)).toBeInTheDocument()
    expectNoMachineId()
  })

  it('an ordinary reference reads as before', () => {
    expect(open({ legNumber: null, legCount: null })).toHaveTextContent('Delivery ORD-1 · y-d100')
  })
})
