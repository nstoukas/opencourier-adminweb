import React from 'react'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import { CourierDetails } from './CourierDetails'
import ViewCourierPage from '@/pages/couriers/[courierId]'
import { EnumCourierStatus, EnumDeliveryStatus } from '@/shared-types'
import { CourierAdminDtoFromJSON, type CourierAdminDto, type DeliveryAdminDto } from '@/backend-admin-sdk'

// Mock DefaultLayout to isolate the page
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="default-layout">{children}</div>
  ),
}))

// Mock admin page navigator
const mockGoToCouriers = jest.fn()
const mockGoToDeliveryDetails = jest.fn()
jest.mock('../../hooks/useAdminPageNavigator', () => ({
  useAdminPageNavigator: () => ({
    goToCouriers: mockGoToCouriers,
    goToDeliveryDetails: mockGoToDeliveryDetails,
  }),
}))

// Mock next/router
const mockRouter = {
  pathname: '/couriers/[courierId]',
  query: { courierId: 'courier-router-id' } as Record<string, string>,
  push: jest.fn(),
}
jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

// Mock page visibility
const mockUsePageVisible = jest.fn()
jest.mock('../../hooks/usePageVisible', () => ({
  usePageVisible: () => mockUsePageVisible(),
}))

// Mock RTK Query hooks
const mockUseGetCourierQuery = jest.fn()
const mockUseRotateCourierPasswordMutation = jest.fn()
jest.mock('../../api/couriersApi', () => ({
  useGetCourierQuery: (args: any, options: any) => mockUseGetCourierQuery(args, options),
  useRotateCourierPasswordMutation: () => mockUseRotateCourierPasswordMutation(),
  useSetCourierStatusMutation: () => [jest.fn(), { isLoading: false }],
}))

const mockUseGetDeliveriesQuery = jest.fn()
const mockLoadDelivery = jest.fn()
const mockWithdrawOffer = jest.fn()
jest.mock('../../api/deliveriesApi', () => ({
  useGetDeliveriesQuery: (args: any, options: any) => mockUseGetDeliveriesQuery(args, options),
  useLazyGetDeliveryQuery: () => [mockLoadDelivery, { isFetching: false }],
  useWithdrawOfferMutation: () => [mockWithdrawOffer, { isLoading: false }],
}))

jest.mock('../../api/chatApi', () => ({
  useOpenChatThreadMutation: () => [jest.fn(), { isLoading: false }],
}))

const mockUseGetCourierTimeWorkedQuery = jest.fn()
jest.mock('../../api/timeWorkedApi', () => ({
  useGetCourierTimeWorkedQuery: (args: any, options: any) => mockUseGetCourierTimeWorkedQuery(args, options),
}))

// Spec 0051 (AC-6): the page now carries the Account card, which reads the rider's account and its history.
const mockUseGetCourierAccountQuery = jest.fn()
const mockUseGetCourierAccountChangesQuery = jest.fn()
jest.mock('../../api/courierAccountApi', () => ({
  // Pass all arguments through so tests can inspect the second { skip } option.
  useGetCourierAccountQuery: (...args: any[]) => mockUseGetCourierAccountQuery(...args),
  useGetCourierAccountChangesQuery: (args: any) => mockUseGetCourierAccountChangesQuery(args),
  useDeactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useReactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useEditCourierDetailsMutation: () => [jest.fn(), { isLoading: false }],
}))

// Spec 0050 (AC-9): the page now carries the Statements card, which reads the rider's months and the past
// admin downloads.
const mockUseGetCourierStatementsQuery = jest.fn()
jest.mock('../../api/statementApi', () => ({
  useGetCourierStatementsQuery: (args: any) => mockUseGetCourierStatementsQuery(args),
  downloadStatement: jest.fn(),
  refreshCourierStatements: jest.fn(() => ({ type: 'test/refreshCourierStatements' })),
}))
jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useDispatch: () => jest.fn(),
}))
jest.mock('../../hooks/useAppSelector', () => ({
  __esModule: true,
  default: (selector: (state: unknown) => unknown) => selector({ auth: { accessToken: 'admin-token' } }),
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: { accessToken: 'admin-token' } }),
}))

describe('Courier details page (CourierDetails) (spec 0012, AC-2 to AC-6)', () => {
  const baseCourier: CourierAdminDto = {
    id: 'c1',
    firstName: 'Nikos',
    lastName: 'Pappas',
    phoneNumber: '+306912345678',
    status: EnumCourierStatus.ONLINE,
    deliverySetting: 'AUTO_ACCEPT',
    createdAt: new Date('2026-07-15T10:00:00.000Z'),
  } as any

  let activeDeliveriesResult: { data?: { data: DeliveryAdminDto[] }; isLoading: boolean; isError: boolean }
  let recentDeliveriesResult: { data?: { data: DeliveryAdminDto[] }; isLoading: boolean; isError: boolean }

  beforeEach(() => {
    jest.clearAllMocks()

    mockUsePageVisible.mockReturnValue(true)
    mockUseRotateCourierPasswordMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    const defaultAccount = {
      email: 'nikos@coop.gr',
      deactivatedAt: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
    }
    mockUseGetCourierAccountQuery.mockReturnValue({
      data: defaultAccount,
      currentData: defaultAccount,
      isError: false,
    })
    mockUseGetCourierAccountChangesQuery.mockReturnValue({ currentData: [], isError: false })
    mockUseGetCourierStatementsQuery.mockReturnValue({
      data: { months: ['2026-10', '2026-09'], downloads: [] },
      isError: false,
      isLoading: false,
    })
    mockUseGetCourierTimeWorkedQuery.mockReturnValue({
      currentData: undefined,
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    activeDeliveriesResult = {
      data: { data: [] },
      isLoading: false,
      isError: false,
    }

    recentDeliveriesResult = {
      data: { data: [] },
      isLoading: false,
      isError: false,
    }

    mockUseGetCourierQuery.mockReturnValue({
      currentData: baseCourier,
      isLoading: false,
      isError: false,
    })

    mockUseGetDeliveriesQuery.mockImplementation((args: any, options: any) => {
      if (options?.skip) {
        return { data: undefined, isLoading: false, isError: false }
      }
      if (args?.state === 'active') {
        return activeDeliveriesResult
      }
      return recentDeliveriesResult
    })
  })

  describe('AC-2: Header, Breadcrumb, and Profile', () => {
    it('renders breadcrumb "Couriers › <name>", full name h1, status badge, phone, member since, Call link, and Set Offline', () => {
      render(<CourierDetails courierId="c1" />)

      // Breadcrumb with Couriers step that navigates via goToCouriers
      const breadcrumbNav = screen.getByRole('navigation', { name: 'Breadcrumb' })
      expect(breadcrumbNav).toBeInTheDocument()
      const couriersLink = within(breadcrumbNav).getByRole('link', { name: 'Couriers' })
      expect(couriersLink).toBeInTheDocument()
      fireEvent.click(couriersLink)
      expect(mockGoToCouriers).toHaveBeenCalledTimes(1)
      expect(within(breadcrumbNav).getByText('Nikos Pappas')).toBeInTheDocument()

      // The h1 is the full name
      expect(screen.getByRole('heading', { level: 1, name: 'Nikos Pappas' })).toBeInTheDocument()

      // Courier status badge, phone, and member since
      // In the head, and on the Status card (spec 0108).
      expect(screen.getAllByText('Online')).toHaveLength(2)
      expect(screen.getByText('+306912345678')).toBeInTheDocument()
      expect(screen.getByText('Member since July 2026')).toBeInTheDocument()

      // Call button is a tel: link with "Call <firstName>"
      const callLink = screen.getByRole('link', { name: /call nikos/i })
      expect(callLink).toBeInTheDocument()
      expect(callLink).toHaveAttribute('href', 'tel:+306912345678')

      // Spec 0108 (AC-4): the other status is one press away; the server records who did it.
      expect(screen.getByRole('button', { name: 'Set Offline' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Set Online' })).toBeNull()
    })

    it('renders "Call" alone when first name is empty', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: {
          ...baseCourier,
          firstName: '   ',
          lastName: 'Pappas',
        },
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)

      const callLink = screen.getByRole('link', { name: /^call$/i })
      expect(callLink).toBeInTheDocument()
      expect(callLink).toHaveAttribute('href', 'tel:+306912345678')
    })

    it('renders no call link when phone is null, showing "No phone" in header metadata', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: {
          ...baseCourier,
          phoneNumber: null,
        },
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)

      expect(screen.queryByRole('link', { name: /call/i })).toBeNull()
      expect(screen.getByText('No phone')).toBeInTheDocument()
    })
  })

  describe('Loading and Error States', () => {
    it('renders h1 "Courier" and "Loading…" while courier is loading, and skips deliveries queries', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: undefined,
        isLoading: true,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)

      expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
      expect(screen.getByText('Loading…')).toBeInTheDocument()

      // Deliveries queries must be skipped while courier is not loaded
      const deliveriesCalls = mockUseGetDeliveriesQuery.mock.calls
      expect(deliveriesCalls.length).toBeGreaterThan(0)
      for (const call of deliveriesCalls) {
        expect(call?.[1]?.skip).toBe(true)
      }
    })

    it('says there is no such courier under the h1 "Courier" when the server says so, skipping delivery queries', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: undefined,
        error: { statusCode: 404 },
        isFetching: false,
        refetch: jest.fn(),
      })

      render(<CourierDetails courierId="c-not-found" />)

      expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent('There is no such courier.')

      const deliveriesCalls = mockUseGetDeliveriesQuery.mock.calls
      for (const call of deliveriesCalls) {
        expect(call?.[1]?.skip).toBe(true)
      }
    })

    // The route's first render has no id yet. Spec 0100 (AC-9): "not found" only when the server said so.
    it('asks nothing and shows loading, not "not found", while courierId is empty', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: undefined,
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="" />)

      expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()

      // useGetCourierQuery was skipped because courierId is empty
      expect(mockUseGetCourierQuery).toHaveBeenCalledWith(
        { id: '' },
        { skip: true, refetchOnFocus: true, pollingInterval: 30000 }
      )
    })

    it('shows h1 "Courier" and "Loading…", not previous courier name, when data has previous record but currentData is undefined', () => {
      mockUseGetCourierQuery.mockReturnValue({
        data: {
          ...baseCourier,
          firstName: 'Stale',
          lastName: 'Courier',
        },
        currentData: undefined,
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c2" />)

      // Shows generic header and loading message, not the previous courier
      expect(screen.getByRole('heading', { level: 1, name: 'Courier' })).toBeInTheDocument()
      expect(screen.getByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByText(/stale/i)).toBeNull()
      expect(screen.queryByRole('heading', { name: /stale/i })).toBeNull()
    })
  })

  describe('AC-3: Right now card', () => {
    it('calls useGetDeliveriesQuery with { courierId, state: "active", page: 1, perPage: 10 } and renders active deliveries', () => {
      const activeDelivery: DeliveryAdminDto = {
        id: 'del-act-123456',
        orderReference: 'ORD-REF-42',
        status: EnumDeliveryStatus.ACCEPTED,
        pickupBusinessName: 'Souvlaki Bar',
        dropoffName: 'Giannis S.',
        createdAt: new Date('2026-10-31T18:00:00.000Z'),
      } as any

      activeDeliveriesResult = {
        data: { data: [activeDelivery] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      // Verified exact arguments passed to query
      expect(mockUseGetDeliveriesQuery).toHaveBeenCalledWith(
        { courierId: 'c1', state: 'active', page: 1, perPage: 10 },
        { skip: false, refetchOnFocus: true, pollingInterval: 30000 }
      )

      // Right now card content
      const nowCard = screen.getByText('Right now').closest('div')
      expect(nowCard).not.toBeNull()

      // Order reference with short id (last 6 chars: "123456")
      const deliveryLink = screen.getByRole('link', { name: /ORD-REF-42 · 123456/i })
      expect(deliveryLink).toBeInTheDocument()
      expect(deliveryLink).toHaveAttribute('href', '/deliveries/del-act-123456')

      // Restaurant → Customer
      expect(screen.getByText('Souvlaki Bar → Giannis S.')).toBeInTheDocument()

      // Delivery StatusBadge
      expect(screen.getByText('Accepted')).toBeInTheDocument()

      // Clicking link navigates to delivery details
      fireEvent.click(deliveryLink)
      expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-act-123456')
    })

    it('intercepts only plain left click on delivery link, letting ctrl, meta, shift, and middle click pass to browser', () => {
      const activeDelivery: DeliveryAdminDto = {
        id: 'del-act-123456',
        orderReference: 'ORD-REF-42',
        status: EnumDeliveryStatus.ACCEPTED,
        pickupBusinessName: 'Souvlaki Bar',
        dropoffName: 'Giannis S.',
        createdAt: new Date('2026-10-31T18:00:00.000Z'),
      } as any

      activeDeliveriesResult = {
        data: { data: [activeDelivery] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      const deliveryLink = screen.getByRole('link', { name: /ORD-REF-42 · 123456/i })

      // 1. Ctrl + click: browser handles new tab, goToDeliveryDetails is NOT called
      fireEvent.click(deliveryLink, { button: 0, ctrlKey: true })
      expect(mockGoToDeliveryDetails).not.toHaveBeenCalled()

      // 2. Meta (Cmd) + click: browser handles new tab, goToDeliveryDetails is NOT called
      fireEvent.click(deliveryLink, { button: 0, metaKey: true })
      expect(mockGoToDeliveryDetails).not.toHaveBeenCalled()

      // 3. Shift + click: browser handles new window, goToDeliveryDetails is NOT called
      fireEvent.click(deliveryLink, { button: 0, shiftKey: true })
      expect(mockGoToDeliveryDetails).not.toHaveBeenCalled()

      // 4. Middle click (button 1): browser handles new tab, goToDeliveryDetails is NOT called
      fireEvent.click(deliveryLink, { button: 1 })
      expect(mockGoToDeliveryDetails).not.toHaveBeenCalled()

      // 5. Plain left click (button 0, no modifiers): calls goToDeliveryDetails
      fireEvent.click(deliveryLink, { button: 0 })
      expect(mockGoToDeliveryDetails).toHaveBeenCalledTimes(1)
      expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-act-123456')
    })

    it('renders status badge in a container with min-w-28 minimum width', () => {
      const activeDelivery: DeliveryAdminDto = {
        id: 'del-act-123456',
        status: EnumDeliveryStatus.ACCEPTED,
        pickupBusinessName: 'Souvlaki Bar',
        dropoffName: 'Giannis S.',
        createdAt: new Date('2026-10-31T18:00:00.000Z'),
      } as any

      activeDeliveriesResult = {
        data: { data: [activeDelivery] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      // By address: the rider's phone is a link too now, and its digits contain 123456.
      const deliveryLink = document.querySelector('a[href="/deliveries/del-act-123456"]') as HTMLElement
      const rowItem = deliveryLink.closest('li')
      expect(rowItem).not.toBeNull()
      const badgeSlot = rowItem?.querySelector('span.min-w-28')
      expect(badgeSlot).not.toBeNull()
      expect(badgeSlot?.className).toContain('min-w-28')
    })

    it('falls back to "—" when pickupBusinessName or dropoffName is missing in Right now', () => {
      const activeDelivery: DeliveryAdminDto = {
        id: 'del-act-999999',
        orderReference: null,
        status: EnumDeliveryStatus.DISPATCHED,
        pickupBusinessName: null,
        dropoffName: null,
        createdAt: new Date('2026-10-31T18:00:00.000Z'),
      } as any

      activeDeliveriesResult = {
        data: { data: [activeDelivery] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      expect(screen.getByText('— → —')).toBeInTheDocument()
      expect(screen.getByText('999999')).toBeInTheDocument()
    })

    it('renders "Not carrying a delivery" when empty', () => {
      activeDeliveriesResult = {
        data: { data: [] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)
      expect(screen.getByText('Not carrying a delivery')).toBeInTheDocument()
    })

    it('renders "Loading…" while active deliveries are loading', () => {
      activeDeliveriesResult = {
        data: undefined,
        isLoading: true,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)
      const nowCard = screen.getByText('Right now').closest('.bg-card') as HTMLElement
      expect(within(nowCard).getByText('Loading…')).toBeInTheDocument()
    })

    it('renders "Could not load deliveries." on active deliveries error', () => {
      activeDeliveriesResult = {
        data: undefined,
        isLoading: false,
        isError: true,
      }

      render(<CourierDetails courierId="c1" />)
      const nowCard = screen.getByText('Right now').closest('.bg-card') as HTMLElement
      expect(within(nowCard).getByText('Could not load deliveries.')).toBeInTheDocument()
    })
  })

  describe('AC-4: Recent deliveries card', () => {
    it('calls useGetDeliveriesQuery with { courierId, page: 1, perPage: 10 } and NO state, displaying date/time, pay, and link', () => {
      const recentDelivery: DeliveryAdminDto = {
        id: 'del-rec-789012',
        orderReference: 'ORD-REC-1',
        status: EnumDeliveryStatus.DROPPED_OFF,
        pickupBusinessName: 'Pizza Mia',
        dropoffName: 'Elena P.',
        totalCompensation: 650, // €6.50
        currencyCode: 'EUR',
        createdAt: new Date('2026-10-30T14:30:00.000Z'),
      } as any

      recentDeliveriesResult = {
        data: { data: [recentDelivery] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      // Verified exact arguments passed to query (NO state field)
      const calls = mockUseGetDeliveriesQuery.mock.calls
      const recentCall = calls.find((c) => c?.[0]?.courierId === 'c1' && c?.[0]?.state === undefined)
      expect(recentCall).toBeDefined()
      expect(recentCall?.[0]).toEqual({
        courierId: 'c1',
        page: 1,
        perPage: 10,
      })
      expect(recentCall?.[1]).toEqual({ skip: false, refetchOnFocus: true, pollingInterval: 30000 })

      // Recent deliveries card content
      const recentCard = screen.getByText('Recent deliveries').closest('.bg-card') as HTMLElement
      expect(recentCard).not.toBeNull()

      // Order reference and short id
      const deliveryLink = within(recentCard).getByRole('link', { name: /ORD-REC-1 · 789012/i })
      expect(deliveryLink).toBeInTheDocument()
      expect(deliveryLink).toHaveAttribute('href', '/deliveries/del-rec-789012')

      // Pay formatted with currency (€6.50)
      expect(within(recentCard).getByText('€6.50')).toBeInTheDocument()

      // Delivery StatusBadge
      expect(within(recentCard).getByText('Dropped Off')).toBeInTheDocument()

      // Clicking link navigates to delivery details
      fireEvent.click(deliveryLink)
      expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-rec-789012')
    })

    it('renders "—" when totalCompensation is null in Recent deliveries', () => {
      const recentDelivery: DeliveryAdminDto = {
        id: 'del-rec-null-pay',
        orderReference: 'ORD-REC-2',
        status: EnumDeliveryStatus.CANCELED,
        pickupBusinessName: 'Cafe Central',
        dropoffName: 'Kostas M.',
        totalCompensation: null,
        currencyCode: 'EUR',
        createdAt: new Date('2026-10-30T12:00:00.000Z'),
      } as any

      recentDeliveriesResult = {
        data: { data: [recentDelivery] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      const recentCard = screen.getByText('Recent deliveries').closest('.bg-card') as HTMLElement
      expect(within(recentCard).getByText('—')).toBeInTheDocument()
    })

    it('renders "No deliveries yet" when empty', () => {
      recentDeliveriesResult = {
        data: { data: [] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)
      expect(screen.getByText('No deliveries yet')).toBeInTheDocument()
    })

    it('renders "Loading…" while recent deliveries are loading', () => {
      recentDeliveriesResult = {
        data: undefined,
        isLoading: true,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)
      const recentCard = screen.getByText('Recent deliveries').closest('.bg-card') as HTMLElement
      expect(within(recentCard).getByText('Loading…')).toBeInTheDocument()
    })

    it('renders "Could not load deliveries." on recent deliveries error', () => {
      recentDeliveriesResult = {
        data: undefined,
        isLoading: false,
        isError: true,
      }

      render(<CourierDetails courierId="c1" />)
      const recentCard = screen.getByText('Recent deliveries').closest('.bg-card') as HTMLElement
      expect(within(recentCard).getByText('Could not load deliveries.')).toBeInTheDocument()
    })
  })

  describe('AC-5: Setup card', () => {
    it('shows offer setting in words only, omitting upstream gig fields (vehicle, earning goals, speed, food preferences)', () => {
      render(<CourierDetails courierId="c1" />)

      const setupCard = screen.getByText('Setup').closest('.bg-card') as HTMLElement
      expect(setupCard).not.toBeNull()

      // Offers setting in words
      expect(within(setupCard).getByText('Offers')).toBeInTheDocument()
      expect(within(setupCard).getByText('Auto accept')).toBeInTheDocument()

      // None of the upstream settings
      expect(screen.queryByText(/vehicle/i)).toBeNull()
      expect(screen.queryByText(/earning|goal/i)).toBeNull()
      expect(screen.queryByText(/speed/i)).toBeNull()
      expect(screen.queryByText(/food|restaurant\s*preference/i)).toBeNull()
    })

    it('shows "Not set" in Setup when deliverySetting is NONE', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: {
          ...baseCourier,
          deliverySetting: 'NONE',
        },
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)

      const setupCard = screen.getByText('Setup').closest('.bg-card') as HTMLElement
      expect(within(setupCard).getByText('Not set')).toBeInTheDocument()
    })
  })

  describe('Polling intervals and tab visibility (spec 0012, row 89 review fixes)', () => {
    it('polls every 30 s on courier, account and both delivery queries while tab is visible', () => {
      mockUsePageVisible.mockReturnValue(true)
      mockUseRotateCourierPasswordMutation.mockReturnValue([jest.fn(), { isLoading: false }])

      render(<CourierDetails courierId="c1" />)

      // Courier query polls at 30 s (30000 ms)
      expect(mockUseGetCourierQuery).toHaveBeenCalledWith(
        { id: 'c1' },
        { skip: false, refetchOnFocus: true, pollingInterval: 30000 }
      )

      // Account query polls at 30 s (30000 ms) so an erase in another tab reaches this page
      expect(mockUseGetCourierAccountQuery).toHaveBeenCalledWith(
        { id: 'c1' },
        { skip: false, refetchOnFocus: true, pollingInterval: 30000 }
      )

      // Both delivery queries poll at 30 s (30000 ms)
      const calls = mockUseGetDeliveriesQuery.mock.calls
      const activeCall = calls.find((c) => c?.[0]?.courierId === 'c1' && c?.[0]?.state === 'active')
      const recentCall = calls.find((c) => c?.[0]?.courierId === 'c1' && c?.[0]?.state === undefined)

      expect(activeCall).toBeDefined()
      expect(activeCall?.[1]).toEqual({ skip: false, refetchOnFocus: true, pollingInterval: 30000 })

      expect(recentCall).toBeDefined()
      expect(recentCall?.[1]).toEqual({ skip: false, refetchOnFocus: true, pollingInterval: 30000 })
    })

    it('disables polling (pollingInterval: 0) on courier, account and both delivery queries while tab is hidden', () => {
      mockUsePageVisible.mockReturnValue(false)

      render(<CourierDetails courierId="c1" />)

      // Courier query pollingInterval is 0 when tab is hidden
      expect(mockUseGetCourierQuery).toHaveBeenCalledWith(
        { id: 'c1' },
        { skip: false, refetchOnFocus: true, pollingInterval: 0 }
      )

      // Account query pollingInterval is 0 when tab is hidden
      expect(mockUseGetCourierAccountQuery).toHaveBeenCalledWith(
        { id: 'c1' },
        { skip: false, refetchOnFocus: true, pollingInterval: 0 }
      )

      // Both delivery queries have pollingInterval: 0 when tab is hidden
      const calls = mockUseGetDeliveriesQuery.mock.calls
      const activeCall = calls.find((c) => c?.[0]?.courierId === 'c1' && c?.[0]?.state === 'active')
      const recentCall = calls.find((c) => c?.[0]?.courierId === 'c1' && c?.[0]?.state === undefined)

      expect(activeCall).toBeDefined()
      expect(activeCall?.[1]).toEqual({ skip: false, refetchOnFocus: true, pollingInterval: 0 })

      expect(recentCall).toBeDefined()
      expect(recentCall?.[1]).toEqual({ skip: false, refetchOnFocus: true, pollingInterval: 0 })
    })

    it('skips deliveries queries while courier has not yet loaded, preserving pollingInterval', () => {
      mockUsePageVisible.mockReturnValue(true)
    mockUseRotateCourierPasswordMutation.mockReturnValue([jest.fn(), { isLoading: false }])
      mockUseGetCourierQuery.mockReturnValue({
        currentData: undefined,
        isLoading: true,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)

      const calls = mockUseGetDeliveriesQuery.mock.calls
      expect(calls.length).toBe(2)
      for (const call of calls) {
        expect(call?.[1]).toEqual({ skip: true, refetchOnFocus: true, pollingInterval: 30000 })
      }
    })
  })

  describe('AC-6: Value 5 & co-op invariants', () => {
    it('renders no rider counts, totals of pay or location, and no email but the login email (spec 0051, AC-6)', () => {
      const { container } = render(<CourierDetails courierId="c1" />)
      const content = container.textContent ?? ''

      // No counts like "Carrying N deliveries"
      expect(content).not.toMatch(/carrying\s*\d/i)
      // No sum or total of compensation
      expect(content).not.toMatch(/total\s*(pay|earned|compensation)/i)
      // No location coordinates or online tracking
      expect(content).not.toMatch(/location|latitude|longitude|coords/i)
      // Spec 0051 (AC-6): the page now shows the rider's login email, once, in the Account card. No other
      // email address is on the page.
      expect(content).toContain('Login email')
      expect(content).toContain('nikos@coop.gr')
      expect(content.split('@')).toHaveLength(2)
      expect(content.match(/email/gi)).toEqual(['email'])
    })
  })

  describe('Account card (spec 0051, AC-6)', () => {
    it("shows the Account card for this rider: their login email, Deactivate, Edit details and the account history", () => {
      render(<CourierDetails courierId="c1" />)

      expect(screen.getByRole('heading', { name: 'Account' })).toBeInTheDocument()
      expect(mockUseGetCourierAccountQuery).toHaveBeenCalledWith({ id: 'c1' })
      expect(mockUseGetCourierAccountChangesQuery).toHaveBeenCalledWith({ id: 'c1' })
      expect(screen.getByText('nikos@coop.gr')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Edit details' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Account history' })).toBeInTheDocument()
    })

    it("the Deactivate confirm names the rider by the page's full name", () => {
      render(<CourierDetails courierId="c1" />)

      fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))

      expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Deactivate Nikos Pappas' })).toBeInTheDocument()
    })

    it('a deactivated rider gets Reactivate there, never Deactivate', () => {
      mockUseGetCourierQuery.mockReturnValue({
        currentData: { ...baseCourier, status: EnumCourierStatus.OFFLINE, deactivatedAt: new Date('2026-11-21T10:00:00.000Z') },
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)

      expect(screen.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    })

    it('shows no Account card while the rider is loading or could not be loaded', () => {
      mockUseGetCourierQuery.mockReturnValue({ currentData: undefined, isLoading: true, isError: false })

      const { unmount } = render(<CourierDetails courierId="c1" />)

      expect(screen.queryByRole('heading', { name: 'Account' })).not.toBeInTheDocument()
      // The page calls the account hook with skip: true while there is no rider, so nothing is asked of the server.
      expect(mockUseGetCourierAccountQuery).toHaveBeenCalled()
      for (const call of mockUseGetCourierAccountQuery.mock.calls) {
        expect(call[1]).toEqual({ skip: true, refetchOnFocus: true, pollingInterval: 30000 })
      }
      unmount()

      mockUseGetCourierAccountQuery.mockClear()
      mockUseGetCourierQuery.mockReturnValue({ currentData: undefined, error: { statusCode: 500 }, refetch: jest.fn() })

      render(<CourierDetails courierId="c1" />)

      expect(screen.queryByRole('heading', { name: 'Account' })).not.toBeInTheDocument()
      expect(mockUseGetCourierAccountQuery).toHaveBeenCalled()
      for (const call of mockUseGetCourierAccountQuery.mock.calls) {
        expect(call[1]).toEqual({ skip: true, refetchOnFocus: true, pollingInterval: 30000 })
      }
    })
  })

  describe('Statements card (spec 0050, AC-9)', () => {
    it("the rider's page shows Statements, reading this rider's months and past downloads", () => {
      render(<CourierDetails courierId="c1" />)

      expect(screen.getByText('Statements')).toBeInTheDocument()
      expect(mockUseGetCourierStatementsQuery).toHaveBeenCalledWith({ id: 'c1' })
      const months = screen.getByLabelText('Month') as HTMLSelectElement
      expect(Array.from(months.options).map((option) => option.value)).toEqual(['2026-10', '2026-09'])
      expect(screen.getByRole('button', { name: 'PDF' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'CSV' })).toBeInTheDocument()
      expect(screen.getByText('Downloaded by admins')).toBeInTheDocument()
    })

    it('the page still shows the rider when the statements cannot be loaded', () => {
      mockUseGetCourierStatementsQuery.mockReturnValue({ data: undefined, isError: true, isLoading: false })

      render(<CourierDetails courierId="c1" />)

      expect(screen.getByText('Could not load the statements.')).toBeInTheDocument()
      expect(screen.getAllByText(/Nikos/).length).toBeGreaterThan(0)
    })
  })

  describe('Change password button and RotateCourierPasswordDialog (spec 0013, AC-6)', () => {
    it('opens dialog with carryingDelivery true when Right now query has deliveries', () => {
      activeDeliveriesResult = {
        data: {
          data: [
            {
              id: 'del-active-1',
              status: EnumDeliveryStatus.PICKED_UP,
              createdAt: new Date(),
            } as any,
          ],
        },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      const changePwBtn = screen.getByRole('button', { name: /change password/i })
      expect(changePwBtn).toBeInTheDocument()
      fireEvent.click(changePwBtn)

      // Dialog opens and displays carrying delivery warning naming first name
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByRole('note')).toHaveTextContent(
        'Nikos is carrying a delivery. Steps still waiting on their phone are sent only when they log in again on that phone. If the phone is lost, reassign the delivery.'
      )
    })

    it('opens dialog with carryingDelivery false when Right now query has no deliveries', () => {
      activeDeliveriesResult = {
        data: { data: [] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      const changePwBtn = screen.getByRole('button', { name: /change password/i })
      fireEvent.click(changePwBtn)

      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText(/Nikos is signed out of the app on their phone and set Offline/i)).toBeInTheDocument()
      expect(screen.queryByRole('note')).not.toBeInTheDocument()
    })

    it('returns focus to "Change password" button after dialog is cancelled (AC-11)', async () => {
      activeDeliveriesResult = {
        data: { data: [] },
        isLoading: false,
        isError: false,
      }

      render(<CourierDetails courierId="c1" />)

      const changePwBtn = screen.getByRole('button', { name: /change password/i })
      fireEvent.click(changePwBtn)

      expect(screen.getByRole('dialog')).toBeInTheDocument()

      const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
      fireEvent.click(cancelBtn)

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(changePwBtn)
      })
    })
  })

  describe('Time worked card (spec 0040, AC-15, decision 36.49)', () => {
    it("asks for this rider's time worked and passes pollingInterval to the card", () => {
      mockUsePageVisible.mockReturnValue(true)
      render(<CourierDetails courierId="c1" />)

      expect(screen.getByText('Time worked')).toBeInTheDocument()
      expect(mockUseGetCourierTimeWorkedQuery).toHaveBeenCalledWith(
        expect.objectContaining({ courierId: 'c1' }),
        expect.objectContaining({ skip: false, pollingInterval: 30000 })
      )
    })
  })

  describe('Route wrapper (src/pages/couriers/[courierId].tsx)', () => {
    it('extracts courierId from router.query and renders CourierDetails', () => {
      render(<ViewCourierPage />)

      // router.query.courierId is 'courier-router-id'
      expect(mockUseGetCourierQuery).toHaveBeenCalledWith(
        { id: 'courier-router-id' },
        { skip: false, refetchOnFocus: true, pollingInterval: 30000 }
      )
    })
  })

  describe('Spec 0069 (AC-5): Open offers under Right now', () => {
    const fixedNowMs = new Date('2026-12-12T10:00:00.000Z').getTime()

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('lists open offers instead of "Not carrying a delivery", showing minutes under a day, date over a day, and no time when offeredAt is null (EN and EL)', () => {
      jest.spyOn(Date, 'now').mockReturnValue(fixedNowMs)
      const twelveMinAgo = new Date(fixedNowMs - 12 * 60_000).toISOString()
      const eightDaysAgo = new Date(fixedNowMs - 8 * 24 * 60 * 60_000).toISOString()

      const courierWithOffers = {
        ...baseCourier,
        openOffers: [
          {
            deliveryId: 'del-old-8days-111111',
            orderReference: 'ORD-OLD',
            restaurantName: 'Souvlaki Bar',
            offeredAt: eightDaysAgo,
            inStack: false,
          },
          {
            deliveryId: 'del-recent-12m-222222',
            orderReference: null,
            restaurantName: 'Pizza Mia',
            offeredAt: twelveMinAgo,
            inStack: true,
          },
          {
            deliveryId: 'del-deadline-333333',
            orderReference: 'ORD-TIMED',
            restaurantName: 'Bakery',
            offeredAt: null, // Review ruling: offer with running deadline sends no time (value 5)
            inStack: false,
          },
        ],
      }

      mockUseGetCourierQuery.mockReturnValue({
        currentData: courierWithOffers,
        isLoading: false,
        isError: false,
      })
      activeDeliveriesResult = { data: { data: [] }, isLoading: false, isError: false }

      // 1. English
      const { unmount } = render(<CourierDetails courierId="c1" />)
      const nowCard = screen.getByText('Right now').closest('.bg-card') as HTMLElement

      // Must NOT say "Not carrying a delivery" while open offers exist.
      expect(within(nowCard).queryByText('Not carrying a delivery')).toBeNull()

      const offerRows = within(nowCard).getAllByTestId('open-offer')
      expect(offerRows).toHaveLength(3)

      // 8-day-old offer: shows order reference link, restaurant, date (not raw minutes), and Withdraw offer.
      const row0 = offerRows[0] as HTMLElement
      expect(row0).toHaveTextContent('Open offer')
      const link0 = within(row0).getByRole('link', { name: '#ORD-OLD' })
      expect(link0).toHaveAttribute('href', '/deliveries/del-old-8days-111111')
      expect(row0).toHaveTextContent('Souvlaki Bar')
      expect(row0).toHaveTextContent(`offered ${formatDateTime(eightDaysAgo, 'en')}`)
      expect(row0).not.toHaveTextContent('11520 min')
      expect(within(row0).getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()

      // 12-minute-old offer with null orderReference: falls back to last 6 chars of deliveryId and shows minutes.
      const row1 = offerRows[1] as HTMLElement
      const link1 = within(row1).getByRole('link', { name: '222222' })
      expect(link1).toHaveAttribute('href', '/deliveries/del-recent-12m-222222')
      expect(row1).toHaveTextContent('Pizza Mia')
      expect(row1).toHaveTextContent('offered 12 min ago')
      expect(within(row1).getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()

      // Running-deadline offer (offeredAt: null): shows link, restaurant, Withdraw, and NO age/date.
      const row2 = offerRows[2] as HTMLElement
      expect(within(row2).getByRole('link', { name: '#ORD-TIMED' })).toHaveAttribute(
        'href',
        '/deliveries/del-deadline-333333'
      )
      expect(row2).toHaveTextContent('Bakery')
      expect(row2).not.toHaveTextContent(/offered \d|min ago|NaN/i)
      expect(within(row2).getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()
      unmount()

      // 2. Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <CourierDetails courierId="c1" />
        </I18nextProvider>
      )
      const elRows = screen.getAllByTestId('open-offer')
      expect(elRows[0]).toHaveTextContent('Ανοιχτή πρόταση')
      expect(elRows[0]).toHaveTextContent(`προτάθηκε στις ${formatDateTime(eightDaysAgo, 'el')}`)
      expect(elRows[1]).toHaveTextContent('προτάθηκε πριν από 12 λεπτά')
    })

    it('renders both active deliveries and open offers together without "Not carrying a delivery"', () => {
      jest.spyOn(Date, 'now').mockReturnValue(fixedNowMs)
      const activeDelivery: DeliveryAdminDto = {
        id: 'del-active-444444',
        orderReference: 'ORD-ACT',
        status: EnumDeliveryStatus.PICKED_UP,
        pickupBusinessName: 'Grill House',
        dropoffName: 'Kostas',
        createdAt: new Date('2026-12-12T09:30:00.000Z'),
      } as any

      activeDeliveriesResult = { data: { data: [activeDelivery] }, isLoading: false, isError: false }
      mockUseGetCourierQuery.mockReturnValue({
        currentData: {
          ...baseCourier,
          openOffers: [
            {
              deliveryId: 'del-addon-555555',
              orderReference: 'ORD-ADD',
              restaurantName: 'Cafe',
              offeredAt: new Date(fixedNowMs - 5 * 60_000).toISOString(),
              inStack: false,
            },
          ],
        },
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)
      const nowCard = screen.getByText('Right now').closest('.bg-card') as HTMLElement

      expect(within(nowCard).queryByText('Not carrying a delivery')).toBeNull()
      expect(within(nowCard).getByRole('link', { name: /ORD-ACT · 444444/ })).toBeInTheDocument()
      expect(within(nowCard).getByRole('link', { name: '#ORD-ADD' })).toBeInTheDocument()
    })

    it('shows "Not carrying a delivery" only when both active deliveries and openOffers are empty', () => {
      activeDeliveriesResult = { data: { data: [] }, isLoading: false, isError: false }
      mockUseGetCourierQuery.mockReturnValue({
        currentData: { ...baseCourier, openOffers: [] },
        isLoading: false,
        isError: false,
      })

      render(<CourierDetails courierId="c1" />)
      expect(screen.getByText('Not carrying a delivery')).toBeInTheDocument()
      expect(screen.queryByTestId('open-offer')).toBeNull()
    })

    it('Withdraw on an open offer opens WithdrawOfferDialog with deliveryId and expectedCourierId set to this rider', async () => {
      jest.spyOn(Date, 'now').mockReturnValue(fixedNowMs)
      mockUseGetCourierQuery.mockReturnValue({
        currentData: {
          ...baseCourier,
          id: 'c1',
          openOffers: [
            {
              deliveryId: 'del-offer-rider-page',
              orderReference: 'ORD-77',
              restaurantName: 'Taverna',
              offeredAt: new Date(fixedNowMs - 20 * 60_000).toISOString(),
              inStack: false,
            },
          ],
        },
        isLoading: false,
        isError: false,
      })

      // 1. Happy path: loaded delivery's open offer is still to c1
      mockLoadDelivery.mockReturnValueOnce({
        unwrap: () =>
          Promise.resolve({
            id: 'del-offer-rider-page',
            status: 'ASSIGNING_COURIER',
            courierId: null,
            matchedCourierId: 'c1',
            offeredAt: new Date(fixedNowMs - 20 * 60_000),
            offerGroupId: null,
            offeredRiderHasJob: false,
          } as unknown as DeliveryAdminDto),
      })
      mockWithdrawOffer.mockReturnValueOnce({
        unwrap: () => Promise.resolve({ id: 'del-offer-rider-page', matchedCourierId: null, offeredAt: null }),
      })

      const { unmount } = render(<CourierDetails courierId="c1" />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      await waitFor(() => {
        expect(mockLoadDelivery).toHaveBeenCalledWith({ id: 'del-offer-rider-page' })
      })
      const withdrawBtn = await screen.findByRole('button', { name: 'Withdraw' })
      await waitFor(() => expect(withdrawBtn).toBeEnabled())

      fireEvent.click(withdrawBtn)
      await waitFor(() => {
        expect(mockWithdrawOffer).toHaveBeenCalledWith({
          deliveryId: 'del-offer-rider-page',
          courierId: 'c1',
          offeredAt: new Date(fixedNowMs - 20 * 60_000).toISOString(),
        })
      })
      unmount()

      // 2. Race path: offer moved to another rider before dialog loaded -> refused with offerChanged
      mockLoadDelivery.mockReturnValueOnce({
        unwrap: () =>
          Promise.resolve({
            id: 'del-offer-rider-page',
            status: 'ASSIGNING_COURIER',
            courierId: null,
            matchedCourierId: 'c-other',
            offeredAt: new Date(fixedNowMs - 5_000),
            offerGroupId: null,
            offeredRiderHasJob: false,
          } as unknown as DeliveryAdminDto),
      })

      render(<CourierDetails courierId="c1" />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This offer is no longer open, or it went to another rider. Look at the order again.'
      )
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
      expect(mockWithdrawOffer).toHaveBeenCalledTimes(1)
    })

    it('deserializes openOffers and hasJob in CourierAdminDtoFromJSON with safe defaults', () => {
      const baseJson = {
        id: 'c-dto-1',
        firstName: 'Nikos',
        lastName: 'Pappas',
        status: 'ONLINE',
        deliverySetting: 'AUTO_ACCEPT',
        userId: 'u-1',
        createdAt: '2026-07-15T10:00:00.000Z',
      }

      const withOffers = CourierAdminDtoFromJSON({
        ...baseJson,
        hasJob: true,
        openOffers: [
          {
            deliveryId: 'd-1',
            orderReference: 'REF-1',
            restaurantName: 'Grill',
            offeredAt: '2026-12-10T10:00:00.000Z',
            inStack: false,
          },
        ],
      })
      expect(withOffers.hasJob).toBe(true)
      expect(withOffers.openOffers).toHaveLength(1)
      expect(withOffers.openOffers?.[0]?.deliveryId).toBe('d-1')

      // Missing fields from older backend or list endpoint default cleanly
      const withoutOffers = CourierAdminDtoFromJSON(baseJson)
      expect(withoutOffers.hasJob).toBe(false)
      expect(withoutOffers.openOffers).toEqual([])
    })
  })
})
