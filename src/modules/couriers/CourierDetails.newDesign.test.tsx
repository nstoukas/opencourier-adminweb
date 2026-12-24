// Spec 0100: the courier's page in the new head and two columns. AC-9 (load states), AC-16 (head, cards in order,
// every button and row of before), AC-17 (erased rider and erased login).
import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../test-utils/machineIds'
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { RoleContext } from '@/modules/auth/role'
import { CourierDetails } from './CourierDetails'
import { CourierAdminDtoFromJSON } from '@/backend-admin-sdk'

const mockCourierQuery = jest.fn()
const mockAccount = jest.fn()
const mockChanges = jest.fn()
jest.mock('../../hooks/useAdminPageNavigator', () => ({
  useAdminPageNavigator: () => ({ goToCouriers: jest.fn(), goToDeliveryDetails: jest.fn() }),
}))
jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn() }) }))
jest.mock('../../api/couriersApi', () => ({
  useGetCourierQuery: () => mockCourierQuery(),
  useRotateCourierPasswordMutation: () => [jest.fn(), { isLoading: false }],
  useSetCourierStatusMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/deliveriesApi', () => ({
  useGetDeliveriesQuery: () => ({ data: { data: [] }, isLoading: false, isError: false }),
  useLazyGetDeliveryQuery: () => [jest.fn(), { isFetching: false }],
  useWithdrawOfferMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/chatApi', () => ({ useOpenChatThreadMutation: () => [jest.fn(), { isLoading: false }] }))
jest.mock('../../api/courierAccountApi', () => ({
  useGetCourierAccountQuery: () => ({ data: mockAccount(), currentData: mockAccount(), isError: false }),
  useGetCourierAccountChangesQuery: () => ({ currentData: mockChanges(), isError: false }),
  useDeactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useReactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useEditCourierDetailsMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/statementApi', () => ({
  useGetCourierStatementsQuery: () => ({
    data: {
      months: ['2026-11'],
      downloads: [
        { id: 'dl-1', month: '2026-11', format: 'pdf', createdAt: new Date('2026-12-01T10:00:00Z'), adminEmail: 'a@coop.gr' },
      ],
    },
    isError: false,
    isLoading: false,
  }),
  downloadStatement: jest.fn(),
  refreshCourierStatements: jest.fn(() => ({ type: 'test/refresh' })),
}))
jest.mock('react-redux', () => ({ ...jest.requireActual('react-redux'), useDispatch: () => jest.fn() }))
jest.mock('../../hooks/useAppSelector', () => ({
  __esModule: true,
  default: () => 'admin-token',
  useAppSelector: () => 'admin-token',
}))
jest.mock('../../api/timeWorkedApi', () => ({
  useGetCourierTimeWorkedQuery: () => ({ currentData: undefined, isLoading: true, isFetching: true, isError: false }),
}))

const json = {
  id: 'c-1',
  firstName: 'Maria',
  lastName: 'Pappa',
  phoneNumber: '+30 691 234 5678',
  status: 'ONLINE',
  deliverySetting: 'AUTO_ACCEPT',
  userId: 'u-1',
  createdAt: '2026-07-15T10:00:00.000Z',
  deactivatedAt: null,
  openOffers: [
    { deliveryId: 'd-000001', orderReference: 'REF-1', restaurantName: 'Grill', offeredAt: null, inStack: false },
  ],
}

const account = {
  email: 'maria@coop.gr',
  deactivatedAt: null,
  emergencyContactName: 'Nikos',
  emergencyContactPhone: '+306900000000',
}

const refetch = jest.fn()
const loaded = (overrides: Record<string, unknown> = {}, query: Record<string, unknown> = {}) =>
  mockCourierQuery.mockReturnValue({
    currentData: CourierAdminDtoFromJSON({ ...json, ...overrides }),
    error: undefined,
    isFetching: false,
    refetch,
    ...query,
  })
const notLoaded = (query: Record<string, unknown>) =>
  mockCourierQuery.mockReturnValue({ currentData: undefined, error: undefined, isFetching: false, refetch, ...query })

const show = () => render(<CourierDetails courierId="c-1" />)
const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
// The card that holds a heading: the nearest ancestor of the <h2> that is more than its title row.
const card = (name: string) => screen.getByRole('heading', { level: 2, name }).parentElement?.parentElement as HTMLElement

beforeEach(() => {
  jest.clearAllMocks()
  mockAccount.mockReturnValue(account)
  mockChanges.mockReturnValue([
    {
      id: 'ch-1',
      kind: 'PASSWORD_CHANGED',
      field: null,
      oldValue: null,
      newValue: null,
      reason: null,
      actorIsRider: true,
      actorEmail: null,
      createdAt: '2026-11-21T10:00:00.000Z',
    },
  ])
})

describe('the head (spec 0100, AC-1, AC-16)', () => {
  it('has the way back, one h1 with the Online badge beside it, "member since", Message and Call', () => {
    loaded()
    show()

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(breadcrumb).getByRole('link', { name: 'Couriers' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const title = screen.getByRole('heading', { level: 1, name: 'Maria Pappa' })
    expect(title.parentElement).toHaveTextContent('Online')
    expect(screen.getByText('Member since July 2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Message' })).toBeEnabled()
    expect(screen.getByRole('link', { name: /Call Maria/ })).toHaveAttribute('href', 'tel:+306912345678')
  })
})

describe('the cards (spec 0100, AC-16)', () => {
  it('stand main first then side, in the order of the spec', () => {
    loaded()
    show()

    // The order in the page is the order seen and the order the keyboard goes (AC-3).
    expect(headings()).toEqual([
      'Right now',
      'Recent deliveries',
      'Statements',
      'Time worked',
      // Spec 0108 (AC-4): Online or Offline, first on the side.
      'Status',
      'Account',
      'Setup',
      'Account history',
    ])
  })

  it('Right now keeps the open offer with Withdraw', () => {
    loaded()
    show()

    const now = within(card('Right now'))
    expect(now.getByTestId('open-offer')).toHaveTextContent('Grill')
    expect(now.getByRole('link', { name: '#REF-1' })).toHaveAttribute('href', '/deliveries/d-000001')
    expect(now.getByRole('button', { name: /withdraw/i })).toBeInTheDocument()
  })

  it('Account has the state, phone as a link, login email, emergency contact and its three buttons', () => {
    loaded()
    show()

    const box = card('Account')
    expect(box).toHaveTextContent('Active')
    expect(within(box).getByRole('link', { name: '+30 691 234 5678' })).toHaveAttribute('href', 'tel:+306912345678')
    expect(box).toHaveTextContent('maria@coop.gr')
    expect(box).toHaveTextContent('Nikos, +306900000000')
    for (const name of ['Edit details', 'Change password', 'Deactivate']) {
      expect(within(box).getByRole('button', { name })).toBeInTheDocument()
    }
  })

  it('Setup keeps its row, and Account history is a card of its own', () => {
    loaded()
    show()

    expect(card('Setup').querySelectorAll('dt')).toHaveLength(1)
    const history = card('Account history')
    expect(within(history).getByRole('list').tagName).toBe('OL')
    expect(history).toHaveTextContent('Password changed')
    expect(history).toHaveTextContent('by the rider')
    // Not inside the Account card any more.
    expect(card('Account')).not.toHaveTextContent('Password changed')
  })

  it('the statements keep the list of downloads', () => {
    loaded()
    show()

    expect(card('Statements')).toHaveTextContent('2026-11 PDF')
    expect(within(card('Statements')).getByRole('button', { name: 'CSV' })).toBeInTheDocument()
  })
})

describe('erased riders and erased logins keep their rules (spec 0100, AC-17)', () => {
  it('an erased rider has no action in the head or in the account card, and no phone to call', () => {
    mockAccount.mockReturnValue({
      email: null,
      deactivatedAt: '2021-06-10T09:00:00.000Z',
      emergencyContactName: null,
      emergencyContactPhone: null,
    })
    loaded({
      firstName: 'Πρώην διανομέας',
      lastName: '',
      phoneNumber: null,
      deactivatedAt: '2021-06-10T09:00:00.000Z',
      personalErasedAt: '2026-06-11T02:40:00.000Z',
      openOffers: [],
    })
    const { container } = show()

    for (const name of ['Message', 'Edit details', 'Change password', 'Deactivate', 'Reactivate']) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
    expect(card('Account')).toHaveTextContent("This rider's personal data was erased.")
  })

  it('an erased login: Message is off and says why, no Change password, Call stays', () => {
    mockAccount.mockReturnValue({ ...account, email: null, deactivatedAt: '2026-11-21T10:00:00.000Z' })
    loaded({ userId: null, deactivatedAt: '2026-11-21T10:00:00.000Z', loginErasedAt: '2026-11-22T10:00:00.000Z' })
    show()

    const message = screen.getByRole('button', { name: 'Message' })
    expect(message).toBeDisabled()
    expect(message).toHaveAccessibleDescription("This rider's login was erased, so they could never read a message.")
    expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull()
    expect(screen.getByRole('link', { name: /Call Maria/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument()
  })
})

describe('load states (spec 0100, AC-2, AC-9)', () => {
  it('first load: the head of the kind of record, and "Loading" said once', () => {
    notLoaded({ isFetching: true })
    show()

    expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Couriers' })).toBeInTheDocument()
    expect(screen.getAllByText('Loading…')).toHaveLength(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('no such courier (404): the sentence, without Try again', () => {
    notLoaded({ error: { statusCode: 404 } })
    show()

    expect(screen.getByRole('alert')).toHaveTextContent('There is no such courier.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('a failure of the server (500) is not "not found", and Try again asks again', () => {
    notLoaded({ error: { statusCode: 500 } })
    show()

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Could not load the courier.')
    expect(alert).not.toHaveTextContent('There is no such courier.')
    expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('a failed refresh keeps the page, says as of when it is, and offers Try again', () => {
    loaded({}, { error: { statusCode: 500 }, fulfilledTimeStamp: Date.now() })
    show()

    expect(screen.getByRole('heading', { level: 1, name: 'Maria Pappa' })).toBeInTheDocument()
    expect(card('Account')).toHaveTextContent('maria@coop.gr')
    const line = screen.getByRole('status')
    expect(line).toHaveTextContent(/Could not refresh\. Shown as of \d{2}:\d{2}\./)
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(within(line).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('never shows the record of another id while this one loads', () => {
    notLoaded({ data: CourierAdminDtoFromJSON(json), isFetching: true })
    show()

    expect(screen.queryByText(/Maria/)).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
  })
})

describe("a rider's open offer (row 397)", () => {
  it.each([
    [LEG_ID, SPLIT_REFERENCE, '#T358-B · nxykvk'],
    [BARE_ID, QUOTE_ID, '#q2w3er'],
    [BARE_ID, null, 'q2w3er'],
    [LEG_ID, 'ORD-1', '#ORD-1'],
  ])('%s with %s', (deliveryId, orderReference, name) => {
    loaded({ openOffers: [{ deliveryId, orderReference, restaurantName: 'Grill', offeredAt: null, inStack: false }] })
    show()
    const offer = screen.getByTestId('open-offer')
    expect(within(offer).getByRole('link', { name })).toHaveAttribute('href', `/deliveries/${deliveryId}`)
    expectNoMachineId(offer.textContent)
  })
})

// Row 398: a rider who left is shown as such, and cannot be written to. A phone still rings.
describe("a deactivated rider's page (row 398)", () => {
  const LEFT = '2026-11-21T10:00:00.000Z'
  const WORDS = {
    en: {
      badge: 'Deactivated',
      offline: 'Offline',
      message: 'Message',
      reason: "This rider's account is deactivated, so they cannot read a message.",
      erased: "This rider's login was erased, so they could never read a message.",
    },
    el: {
      badge: 'Απενεργοποιημένος',
      offline: 'Εκτός σύνδεσης',
      message: 'Μήνυμα',
      reason: 'Ο λογαριασμός του διανομέα είναι απενεργοποιημένος, οπότε δεν μπορεί να διαβάσει μήνυμα.',
      erased: 'Τα στοιχεία σύνδεσης του διανομέα διαγράφηκαν, οπότε δεν θα μπορούσε να διαβάσει μήνυμα.',
    },
  }
  const tree = (language: 'en' | 'el', role: 'ADMIN' | 'DISPATCHER') => (
    <I18nextProvider i18n={createI18n(language)}>
      <RoleContext.Provider value={role}>
        <CourierDetails courierId="c-1" />
      </RoleContext.Provider>
    </I18nextProvider>
  )
  const title = () => screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement

  it.each([
    ['en', 'ADMIN'],
    ['en', 'DISPATCHER'],
    ['el', 'ADMIN'],
    ['el', 'DISPATCHER'],
  ] as const)('%s, seen by %s: the badge says Deactivated, Message is off with its reason, Call stays', (language, role) => {
    const words = WORDS[language]
    mockAccount.mockReturnValue({ ...account, deactivatedAt: LEFT })
    loaded({ status: 'OFFLINE', deactivatedAt: LEFT, openOffers: [] })
    render(tree(language, role))

    expect(title()).toHaveTextContent(words.badge)
    expect(title()).not.toHaveTextContent(words.offline)
    const message = screen.getByRole('button', { name: words.message })
    expect(message).toBeDisabled()
    expect(message).toHaveAccessibleDescription(words.reason)
    expect(screen.getByText(words.reason)).toBeVisible()
    expect(screen.queryByText(words.erased)).toBeNull()
    expect(document.querySelector('a[href^="tel:"]')).not.toBeNull()
  })

  it('an erased login says its own reason and never both', () => {
    mockAccount.mockReturnValue({ ...account, email: null, deactivatedAt: LEFT })
    loaded({ userId: null, deactivatedAt: LEFT, loginErasedAt: LEFT, openOffers: [] })
    render(tree('en', 'ADMIN'))
    expect(screen.getByRole('button', { name: 'Message' })).toHaveAccessibleDescription(WORDS.en.erased)
    expect(screen.queryByText(WORDS.en.reason)).toBeNull()
  })

  it('after Reactivate the next read brings back the status badge and Message', () => {
    mockAccount.mockReturnValue({ ...account, deactivatedAt: LEFT })
    loaded({ status: 'OFFLINE', deactivatedAt: LEFT, openOffers: [] })
    const view = render(tree('en', 'ADMIN'))
    expect(title()).toHaveTextContent('Deactivated')

    mockAccount.mockReturnValue(account)
    loaded({ status: 'OFFLINE', openOffers: [] })
    view.rerender(tree('en', 'ADMIN'))
    expect(title()).toHaveTextContent('Offline')
    expect(title()).not.toHaveTextContent('Deactivated')
    expect(screen.getByRole('button', { name: 'Message' })).toBeEnabled()
    expect(screen.queryByText(WORDS.en.reason)).toBeNull()
  })
})
