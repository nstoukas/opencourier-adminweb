// Spec 0100 (AC-9, AC-18, AC-19): a restaurant's page in the new design. Its cards and dialogs are the real ones;
// only the server, the router and the map are stand ins.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { RestaurantDetails } from './RestaurantDetails'

jest.mock('next/dynamic', () => () => () => <div data-testid="map" />)
jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn() }) }))
jest.mock('../../hooks/useAdminPageNavigator', () => ({
  ...jest.requireActual('../../hooks/useAdminPageNavigator'),
  useAdminPageNavigator: () => ({ goToPartners: jest.fn(), goToDeliveryDetails: jest.fn() }),
}))
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))

const mockPartnerQuery = jest.fn()
jest.mock('../../api/partnersApi', () => {
  // A mutation hook answers [trigger, state]; none of these tests sends anything.
  const mutation = () => [jest.fn(), { isLoading: false, reset: jest.fn() }]
  return {
    useGetPartnerQuery: () => mockPartnerQuery(),
    useGetPartnerAvailabilityChangesQuery: () => ({ currentData: [] }),
    useGetPartnerWaitRecordQuery: () => ({ currentData: undefined }),
    useGetPartnerWebhookMessagesQuery: () => ({
      currentData: { lastDeliveredAt: null, waitingCount: 0, givenUpCount: 0, givenUp: [] },
    }),
    // The wait record's "use this as the usual prep time".
    useUpdatePartnerMutation: mutation,
    useRotatePartnerPasswordMutation: mutation,
    useDisablePartnerMutation: mutation,
    useEnablePartnerMutation: mutation,
    useCreatePartnerApiKeyMutation: mutation,
    useRemovePartnerApiKeyMutation: mutation,
    useCreatePartnerWebhookSecretMutation: mutation,
    useResendPartnerWebhookMessageMutation: mutation,
  }
})
jest.mock('../../api/deliveriesApi', () => ({
  useGetDeliveriesQuery: () => ({ currentData: { data: [], pagination: { totalItems: 2 } } }),
}))
jest.mock('../../api/chatApi', () => ({ useOpenChatThreadMutation: () => [jest.fn(), { isLoading: false }] }))
jest.mock('../../api/partnerChargeApi', () => ({
  useGetPartnerChargeMonthQuery: () => ({ currentData: undefined, isError: true }),
}))
jest.mock('../../api/savedCustomersApi', () => ({
  useLazyGetPartnerCustomersQuery: () => [
    // The same function each time, or the card would load again at every render.
    mockFetchCustomers,
  ],
  useUpdatePartnerCustomerMutation: () => [jest.fn(), { isLoading: false }],
  useDeletePartnerCustomerMutation: () => [jest.fn(), { isLoading: false }],
}))
const mockFetchCustomers = () => ({ unwrap: () => Promise.resolve({ items: [], total: 0 }) })

const availability = {
  busyExtraMinutes: null,
  pausedUntil: null,
  disabledAt: null,
  disabledReason: null,
  acceptingOrders: true,
  notAcceptingReason: null,
  notAcceptingCode: null,
  notAcceptingParams: null,
}

const restaurant = (over: Partial<PartnerAdminDto> = {}): PartnerAdminDto =>
  ({
    id: 'p-1',
    name: 'Souvlaki Bar',
    email: 'souvlaki@bar.gr',
    userId: 'u-1',
    phoneNumber: '+30 24210 12345',
    webhookUrl: null,
    apiKeyCreatedAt: null,
    usualPrepMinutes: 15,
    availability,
    createdAt: new Date('2026-03-15T10:00:00Z'),
    updatedAt: new Date('2026-03-15T10:00:00Z'),
    pickupAddress: {
      id: 'loc-1',
      street: 'Ermou 120',
      houseNumber: '120',
      city: 'Volos',
      state: 'Thessaly',
      zipCode: '38221',
      countryCode: 'GR',
      latitude: 39.36,
      longitude: 22.94,
      formattedAddress: 'Ermou 120, Volos',
    },
    ...over,
  }) as unknown as PartnerAdminDto

// The answer for this restaurant, then the page.
function show(answer: Record<string, unknown>) {
  mockPartnerQuery.mockReturnValue({ isFetching: false, refetch: () => Promise.resolve(), ...answer })
  return render(<RestaurantDetails partnerId="p-1" />)
}
const showRestaurant = (over: Partial<PartnerAdminDto> = {}) => show({ currentData: restaurant(over) })

// A card, found by its h2 heading.
const card = (name: string) => screen.getByRole('heading', { level: 2, name }).closest('.rounded-xl') as HTMLElement
const head = () => screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement

describe('the head (AC-18)', () => {
  it('has the name, the badge "Accepting orders", member since, Message and Call', () => {
    showRestaurant()

    expect(screen.getByRole('heading', { level: 1, name: 'Souvlaki Bar' })).toBeInTheDocument()
    expect(within(head()).getByText('Accepting orders')).toBeInTheDocument()
    expect(within(head()).getByText('Member since March 2026')).toBeInTheDocument()
    expect(within(head()).getByRole('button', { name: /message/i })).toBeEnabled()
    // Spaces are left out of the number that is dialled.
    expect(within(head()).getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+302421012345')
  })

  it('says "Not accepting" from the availability answer', () => {
    showRestaurant({ availability: { ...availability, acceptingOrders: false, notAcceptingReason: 'Paused' } })

    expect(within(head()).getByText('Not accepting')).toBeInTheDocument()
    expect(within(head()).queryByText('Accepting orders')).toBeNull()
  })

  it.each([
    ['there is no availability answer', { availability: undefined }],
    ['it is erased', { personalErasedAt: new Date('2026-12-01T00:00:00Z') }],
  ])('has no badge when %s', (_when, over) => {
    showRestaurant(over as Partial<PartnerAdminDto>)

    expect(within(head()).queryByText('Accepting orders')).toBeNull()
    expect(within(head()).queryByText('Not accepting')).toBeNull()
  })

  it('has no Call with no phone', () => {
    showRestaurant({ phoneNumber: null } as unknown as Partial<PartnerAdminDto>)

    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull()
  })

  it('an erased restaurant has no Message, Call, Edit Details or Set New Password', () => {
    showRestaurant({ personalErasedAt: new Date('2026-12-01T00:00:00Z') } as Partial<PartnerAdminDto>)

    expect(screen.queryByRole('button', { name: /message/i })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Edit Details' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Set New Password' })).toBeNull()
  })

  it('an erased login keeps Edit Details, turns Message off and has no Set New Password', () => {
    showRestaurant({ email: null } as unknown as Partial<PartnerAdminDto>)

    expect(within(head()).getByRole('button', { name: /message/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Set New Password' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Edit Details' })).toBeInTheDocument()
  })
})

// Row 361: with no pickup address a restaurant cannot send an order, so nothing on its page may say it takes them.
describe.each([
  [
    'en',
    {
      badge: { open: 'Accepting orders', noAddress: 'Cannot send orders yet', closed: 'Not accepting' },
      open: 'Accepting orders.',
      noAddress: 'No pickup address yet, so it cannot send orders.',
      disabled: 'The co-op has disabled this restaurant: Unpaid dues',
      paused: 'Ordering is paused until 14:30.',
    },
  ],
  [
    'el',
    {
      badge: { open: 'Δέχεται παραγγελίες', noAddress: 'Δεν μπορεί να στείλει ακόμη', closed: 'Δεν δέχεται' },
      open: 'Δέχεται παραγγελίες.',
      noAddress: 'Δεν έχει ακόμη διεύθυνση παραλαβής, άρα δεν μπορεί να στείλει παραγγελίες.',
      disabled: 'Ο συνεταιρισμός έχει απενεργοποιήσει αυτό το κατάστημα: Unpaid dues',
      paused: 'Οι παραγγελίες έχουν παυθεί έως τις 14:30.',
    },
  ],
] as const)('whether it can send orders, in %s (row 361)', (language, words) => {
  const NO_ADDRESS = { pickupAddress: null } as unknown as Partial<PartnerAdminDto>
  const closed = {
    disabled: {
      disabledAt: new Date('2026-12-01T10:00:00Z'),
      disabledReason: 'Unpaid dues',
      notAcceptingReason: 'The co-op has disabled this restaurant: Unpaid dues',
      notAcceptingCode: 'PARTNER_DISABLED',
      notAcceptingParams: { reason: 'Unpaid dues' },
    },
    paused: {
      pausedUntil: new Date('2026-12-01T12:30:00Z'),
      notAcceptingReason: 'Ordering is paused until 14:30.',
      notAcceptingCode: 'PARTNER_PAUSED',
      notAcceptingParams: { until: '2026-12-01T12:30:00.000Z' },
    },
  }

  function showIn(over: Partial<PartnerAdminDto>) {
    mockPartnerQuery.mockReturnValue({
      isFetching: false,
      refetch: () => Promise.resolve(),
      currentData: restaurant(over),
    })
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <RestaurantDetails partnerId="p-1" />
      </I18nextProvider>,
    )
  }
  const badges = () =>
    Object.values(words.badge).filter((text) => within(head()).queryByText(text, { exact: true }) !== null)
  const state = () => screen.getByTestId('availability-state').textContent

  it('open and with an address: accepting, in the badge and the card', () => {
    showIn({})

    expect(badges()).toEqual([words.badge.open])
    expect(state()).toBe(words.open)
  })

  it('open but with no address: the badge says it cannot send yet, the card says why', () => {
    showIn(NO_ADDRESS)

    expect(badges()).toEqual([words.badge.noAddress])
    expect(state()).toBe(words.noAddress)
    expect(document.body).not.toHaveTextContent(words.badge.open)
  })

  it.each([
    ['disabled', 'with', {}],
    ['disabled', 'without', NO_ADDRESS],
    ['paused', 'with', {}],
    ['paused', 'without', NO_ADDRESS],
  ] as const)('%s, %s an address: keeps its own refusal', (why, _with, address) => {
    showIn({
      ...address,
      availability: { ...availability, acceptingOrders: false, ...closed[why] },
    } as unknown as Partial<PartnerAdminDto>)

    expect(badges()).toEqual([words.badge.closed])
    expect(state()).toBe(words[why])
  })

  it.each([
    ['with', {}],
    ['without', NO_ADDRESS],
  ])('erased, %s an address: no badge', (_with, address) => {
    showIn({ ...address, personalErasedAt: new Date('2026-12-01T00:00:00Z') } as Partial<PartnerAdminDto>)

    expect(badges()).toEqual([])
  })
})

describe('the cards (AC-18, AC-19)', () => {
  it('stand main first, then side, the availability history last', async () => {
    showRestaurant()
    await screen.findByText('This restaurant has no saved customers.')

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Live now',
      'Recent deliveries',
      'Customers · 0',
      'Pickup and contact',
      'Wait record',
      'Availability',
      'API key',
      'Messages to its own system',
      'Availability history',
    ])
  })

  it('Live now holds the count, the link to all its deliveries (not the head) and the unbilled line', () => {
    showRestaurant()

    const live = card('Live now')
    expect(within(live).getByTestId('live-now-count')).toHaveTextContent(/^2$/)
    expect(within(live).getByRole('link', { name: 'See its orders' })).toHaveAttribute(
      'href',
      '/deliveries?partnerId=p-1',
    )
    // The unbilled line, here in its "could not load" words.
    expect(live.querySelector('.text-destructive')).not.toBeNull()
    expect(within(head()).queryByRole('link', { name: 'See its orders' })).toBeNull()
  })

  it('keeps every button, in the card it belongs to, and offers no Pause', () => {
    showRestaurant()

    const pickup = card('Pickup and contact')
    expect(within(pickup).getByTestId('map')).toBeInTheDocument()
    expect(within(pickup).getByRole('link', { name: 'Edit Details' })).toBeInTheDocument()
    expect(within(pickup).getByRole('button', { name: 'Set New Password' })).toBeInTheDocument()
    expect(within(pickup).getByRole('link', { name: '+30 24210 12345' })).toHaveAttribute('href', 'tel:+302421012345')
    expect(within(card('Availability')).getByRole('button', { name: 'Disable' })).toBeInTheDocument()
    expect(within(card('API key')).getByRole('button', { name: 'New API key' })).toBeInTheDocument()
    expect(within(card('Messages to its own system')).getByRole('button', { name: /secret/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /pause/i })).toBeNull()
  })

  // Spec 0105 (AC-2): editing is a page. What the page holds is tested in form/EditRestaurantPage.test.tsx.
  it('Edit Details is a link to the Edit page, with the id that page gives the focus back to', () => {
    showRestaurant()
    const link = screen.getByRole('link', { name: 'Edit Details' })

    expect(link).toHaveAttribute('href', '/partners/p-1/edit')
    expect(link).toHaveAttribute('id', 'edit-restaurant')

    fireEvent.click(link)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Set New Password opens its dialog and gets focus back when it closes', async () => {
    showRestaurant()
    const button = screen.getByRole('button', { name: 'Set New Password' })

    fireEvent.click(button)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Souvlaki Bar')

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(button).toHaveFocus())
  })
})

describe('load states (AC-2, AC-9)', () => {
  it('loading: the kind of record, no cards, no badge', () => {
    show({})

    expect(screen.getByRole('heading', { level: 1, name: 'Restaurant' })).toBeInTheDocument()
    expect(screen.getAllByText('Loading…')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  })

  it('a server failure is not "not found", and offers Try again', () => {
    show({ error: { statusCode: 500 } })

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the restaurant.')
    expect(screen.queryByText('There is no such restaurant.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('a failed refresh keeps the page and says as of when', () => {
    show({ currentData: restaurant(), error: { statusCode: 500 }, fulfilledTimeStamp: Date.now() })

    expect(screen.getByText(/Could not refresh\. Shown as of \d{2}:\d{2}\./)).toBeInTheDocument()
    expect(card('Pickup and contact')).toBeInTheDocument()
  })
})
