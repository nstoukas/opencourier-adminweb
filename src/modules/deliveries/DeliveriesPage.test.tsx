import { BARE_ID, LEG_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../test-utils/machineIds'
import React from 'react'
import { render, screen, fireEvent, act, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import OrdersPage from '../../pages/deliveries'
import { EnumDeliveryStatus } from '../../shared-types'
import type { DeliveryAdminDto } from '../../backend-admin-sdk'
import { useGetCouriersQuery } from '../../api/couriersApi'
import { useGetPartnersQuery } from '../../api/partnersApi'

// Mock DefaultLayout to avoid requiring full Redux store provider in list page tests
const mockAnswerGetDeliveriesQuery = jest.fn()
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="default-layout">{children}</div>
  ),
}))

// Spec 0101 (AC-2, AC-3): the stop panel moved to Dispatch; Deliveries keeps one line, tested in
// DispatchStoppedLine.test.tsx. Here only its place on the page matters.
jest.mock('../dispatch-stop/DispatchStoppedLine', () => ({
  DispatchStoppedLine: () => <div data-testid="dispatch-stopped-line" />,
}))

// Mock admin page navigator
const mockGoToDeliveryDetails = jest.fn()
jest.mock('../../hooks/useAdminPageNavigator', () => ({
  useAdminPageNavigator: () => ({
    goToDeliveryDetails: mockGoToDeliveryDetails,
  }),
}))

// Mock Next.js router
let mockRouter = {
  pathname: '/deliveries',
  query: {} as Record<string, string | undefined>,
  isReady: true,
  push: jest.fn(),
  replace: jest.fn(),
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

// Mock RTK Query deliveriesApi endpoints used by OrdersPage and AssignCourierCell
// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../api/deliveriesApi', () => ({
  useGetDeliveriesQuery: (...args: unknown[]) => require('../../test-utils/listQuery').listQuery(mockAnswerGetDeliveriesQuery(...args)),
  useAssignDeliveryToCourierMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
}))

// Mock RTK Query couriersApi endpoints used for courier name lookup and assignment dropdown
jest.mock('../../api/couriersApi', () => ({
  useGetCouriersQuery: jest.fn(),
  useGetAllCouriersQuery: jest.fn().mockReturnValue({ data: [], isLoading: false }),
}))

// Mock RTK Query partnersApi endpoint used for restaurant filter
jest.mock('../../api/partnersApi', () => ({
  useGetPartnersQuery: jest.fn(),
}))

const mockUseGetCouriersQuery = useGetCouriersQuery as jest.Mock
const mockUseGetPartnersQuery = useGetPartnersQuery as jest.Mock

describe('Deliveries list page (OrdersPage) (spec 0011, AC-1)', () => {
  const fixedNow = new Date('2026-10-26T12:00:00.000Z')

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(fixedNow)
    jest.clearAllMocks()

    mockRouter = {
      pathname: '/deliveries',
      query: {},
      isReady: true,
      push: jest.fn(),
      replace: jest.fn(),
    }

    mockUseGetPartnersQuery.mockReturnValue({
      data: {
        data: [{ id: 'p1', name: 'Souvlaki Bar' }],
      },
      isLoading: false,
    })

    mockUseGetCouriersQuery.mockReturnValue({
      data: {
        data: [{ id: 'c1', firstName: 'Ana', lastName: 'Papadopoulou' }],
      },
      isLoading: false,
    })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('renders Deliveries title (h1), redesign table columns, and removes status select and search box', () => {
    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        // One delivery: an empty list shows its sentence and no table (spec 0099, AC-11).
        data: [{ id: 'del-head-1', status: EnumDeliveryStatus.ACCEPTED, createdAt: new Date('2026-10-26T10:00:00Z') }],
        pagination: { totalItems: 1, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })

    render(<OrdersPage />)

    // Heading "Deliveries" (h1)
    expect(screen.getByRole('heading', { level: 1, name: 'Deliveries' })).toBeInTheDocument()

    // The stop line stands on the page; the panel with its buttons does not (spec 0101, AC-2, AC-3).
    expect(screen.getByTestId('dispatch-stopped-line')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Stopping dispatch' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Stop now|Restart now|Schedule a stop/ })).toBeNull()

    // Key table column headers shown by default (spec 0011 AC-1 + row 256)
    expect(screen.getByRole('columnheader', { name: 'Order' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Restaurant' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Courier' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Requested' })).toBeInTheDocument()

    // Extra columns are hidden until "More columns" is pressed (row 256)
    expect(screen.queryByRole('columnheader', { name: 'Size' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Deliver to' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Price' })).toBeNull()

    // Old Offer column header is NOT present
    expect(screen.queryByRole('columnheader', { name: 'Offer' })).toBeNull()

    // Obsolete status select is removed (replaced by Restaurant select)
    expect(screen.queryByRole('combobox', { name: /status/i })).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Restaurant' })).toBeInTheDocument()
    expect(screen.queryByPlaceholderText(/search/i)).toBeNull()
  })

  it('renders rows with Order, StatusBadge, Restaurant, Deliver to, Courier, Price, and row Action', () => {
    // Delivery 1: Holding an open offer (offered 2 min ago), awaits assignment
    const openOfferDelivery: DeliveryAdminDto = {
      id: 'del-open-123456',
      orderReference: 'ORD-REF-1',
      status: EnumDeliveryStatus.ASSIGNING_COURIER,
      courierId: null,
      matchedCourierId: 'c1',
      matchedCourierName: 'Ana Papadopoulou',
      offeredAt: new Date(fixedNow.getTime() - 120_000), // 2 min ago
      offerExpiresAt: new Date(fixedNow.getTime() + 60_000),
      waitingForCourierSince: null,
      pickupBusinessName: 'Souvlaki Bar',
      dropoffName: 'Giannis S.',
      totalCost: 1550, // €15.50
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    // Delivery 2: Waiting with nobody offered, awaits assignment, price is null before first offer
    const waitingDelivery: DeliveryAdminDto = {
      id: 'del-wait-789abc',
      orderReference: null,
      status: EnumDeliveryStatus.ASSIGNING_COURIER,
      courierId: null,
      matchedCourierId: null,
      matchedCourierName: null,
      offeredAt: null,
      offerExpiresAt: null,
      waitingForCourierSince: new Date(fixedNow.getTime() - 240_000), // 4 min ago
      pickupBusinessName: null,
      dropoffName: null,
      totalCost: null,
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    // Delivery 3: Accepted delivery with known courier, not awaiting assignment
    const acceptedDelivery: DeliveryAdminDto = {
      id: 'del-acc-def456',
      orderReference: 'ORD-REF-3',
      status: EnumDeliveryStatus.ACCEPTED,
      courierId: 'c1',
      matchedCourierId: null,
      matchedCourierName: null,
      offeredAt: null,
      offerExpiresAt: null,
      waitingForCourierSince: null,
      pickupBusinessName: 'Pizza Mia',
      dropoffName: 'Elena P.',
      totalCost: 2000,
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    // Delivery 4: Dispatched with unknown courierId not in lookup map
    const unknownCourierDelivery: DeliveryAdminDto = {
      id: 'del-unk-999999',
      orderReference: 'ORD-REF-4',
      status: EnumDeliveryStatus.DISPATCHED,
      courierId: 'courier-unknown-id',
      matchedCourierId: null,
      matchedCourierName: null,
      offeredAt: null,
      offerExpiresAt: null,
      waitingForCourierSince: null,
      pickupBusinessName: 'Burger Lab',
      dropoffName: 'Nikos K.',
      totalCost: 850,
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: [openOfferDelivery, waitingDelivery, acceptedDelivery, unknownCourierDelivery],
        pagination: { totalItems: 4, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })

    render(<OrdersPage />)

    // Reveal the extra columns (Size, Deliver to, Price) so this row test can check all fields (row 256)
    fireEvent.click(screen.getByRole('button', { name: 'More columns' }))

    const rows = screen.getAllByRole('row')
    // Row 0 is header; Rows 1..4 are data rows
    const row1 = rows[1] as HTMLElement
    const row2 = rows[2] as HTMLElement
    const row3 = rows[3] as HTMLElement
    const row4 = rows[4] as HTMLElement

    // Row 1 assertions:
    // Order: orderReference 'ORD-REF-1' and shortId '123456' with full id in title
    expect(row1).toHaveTextContent('ORD-REF-1')
    expect(row1).toHaveTextContent('123456')
    const shortId1 = row1.querySelector('span[title="del-open-123456"]')
    expect(shortId1).not.toBeNull()
    expect(shortId1?.textContent).toBe('123456')
    // Status: Assigning Courier
    expect(row1).toHaveTextContent('Assigning Courier')
    // Restaurant & Deliver to
    expect(row1).toHaveTextContent('Souvlaki Bar')
    expect(row1).toHaveTextContent('Giannis S.')
    // Courier: OfferSummary text while ASSIGNING_COURIER
    expect(row1).toHaveTextContent('Ana P., 2 min')
    // Price: formatted totalCost
    expect(row1).toHaveTextContent('€15.50')
    // Action: "Assign courier" button while awaiting assignment, and "Open" button on every row
    const buttons1 = row1.querySelectorAll('button')
    expect(buttons1).toHaveLength(2)
    expect(buttons1[0]?.textContent).toContain('Assign courier')
    expect(buttons1[1]?.textContent).toContain('Open')

    // Row 2 assertions (null fallbacks):
    // Order: '—' for orderReference, and shortId '789abc' as stored (no upper case) with full id in title
    expect(row2).toHaveTextContent('789abc')
    const shortId2 = row2.querySelector('span[title="del-wait-789abc"]')
    expect(shortId2).not.toBeNull()
    expect(shortId2?.textContent).toBe('789abc')
    // Courier: 'No rider free, 4 min'
    expect(row2).toHaveTextContent('No rider free, 4 min')
    // Price: '—' when totalCost is null
    expect(row2).toHaveTextContent('—')
    // Action: both "Assign courier" and "Open" buttons
    const buttons2 = row2.querySelectorAll('button')
    expect(buttons2).toHaveLength(2)
    expect(buttons2[0]?.textContent).toContain('Assign courier')
    expect(buttons2[1]?.textContent).toContain('Open')

    // Row 3 assertions (accepted):
    expect(row3).toHaveTextContent('ORD-REF-3')
    expect(row3).toHaveTextContent('Accepted')
    expect(row3).toHaveTextContent('Pizza Mia')
    expect(row3).toHaveTextContent('Elena P.')
    // Courier: accepted rider full name from lookup
    expect(row3).toHaveTextContent('Ana Papadopoulou')
    expect(row3).toHaveTextContent('€20.00')
    // Action: only "Open" button (not awaiting assignment)
    const buttons3 = row3.querySelectorAll('button')
    expect(buttons3).toHaveLength(1)
    expect(buttons3[0]?.textContent).toContain('Open')

    // Row 4 assertions (unknown courier):
    expect(row4).toHaveTextContent('Dispatched')
    // Courier: displays id in mono when not in lookup map
    const courierMonoSpan = screen.getByText('courier-unknown-id')
    expect(courierMonoSpan).toBeInTheDocument()
    expect(courierMonoSpan).toHaveClass('font-mono')
    const buttons4 = row4.querySelectorAll('button')
    expect(buttons4).toHaveLength(1)
    expect(buttons4[0]?.textContent).toContain('Open')
  })

  it('pins Fix 4: Courier column renders "Looking for a rider" for ASSIGNING_COURIER with no offer yet, offer text while offered, and "—" otherwise', () => {
    // Delivery A: ASSIGNING_COURIER with no matched courier and no waiting time yet (no offer yet)
    const noOfferYetDelivery: DeliveryAdminDto = {
      id: 'del-no-offer-111111',
      orderReference: 'ORD-NO-OFFER',
      status: EnumDeliveryStatus.ASSIGNING_COURIER,
      courierId: null,
      matchedCourierId: null,
      matchedCourierName: null,
      offeredAt: null,
      offerExpiresAt: null,
      waitingForCourierSince: null,
      pickupBusinessName: 'Bakery A',
      dropoffName: 'Customer A',
      totalCost: 1000,
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    // Delivery B: ASSIGNING_COURIER while offered (matched courier present)
    const offeredDelivery: DeliveryAdminDto = {
      id: 'del-offered-222222',
      orderReference: 'ORD-OFFERED',
      status: EnumDeliveryStatus.ASSIGNING_COURIER,
      courierId: null,
      matchedCourierId: 'c1',
      matchedCourierName: 'Ana Papadopoulou',
      offeredAt: new Date(fixedNow.getTime() - 60_000), // 1 min ago
      offerExpiresAt: new Date(fixedNow.getTime() + 60_000),
      waitingForCourierSince: null,
      pickupBusinessName: 'Bakery B',
      dropoffName: 'Customer B',
      totalCost: 1200,
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    // Delivery C: CANCELED with no courier assigned (not looking for rider) -> should render "—"
    const canceledDelivery: DeliveryAdminDto = {
      id: 'del-canceled-333333',
      orderReference: 'ORD-CANCELED',
      status: EnumDeliveryStatus.CANCELED,
      courierId: null,
      matchedCourierId: null,
      matchedCourierName: null,
      offeredAt: null,
      offerExpiresAt: null,
      waitingForCourierSince: null,
      pickupBusinessName: 'Bakery C',
      dropoffName: 'Customer C',
      totalCost: null,
      currencyCode: 'EUR',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: [noOfferYetDelivery, offeredDelivery, canceledDelivery],
        pagination: { totalItems: 3, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })

    render(<OrdersPage />)

    // Reveal the extra columns (Size, Deliver to, Price) so this row test can check all fields (row 256)
    fireEvent.click(screen.getByRole('button', { name: 'More columns' }))

    const rows = screen.getAllByRole('row')
    const rowA = rows[1] as HTMLElement
    const rowB = rows[2] as HTMLElement
    const rowC = rows[3] as HTMLElement

    // Delivery A (ASSIGNING_COURIER without offer yet): Courier column is "Looking for a rider"
    expect(rowA).toHaveTextContent('Looking for a rider')

    // Delivery B (ASSIGNING_COURIER with active offer): Courier column is the offer text
    expect(rowB).toHaveTextContent('Ana P., 1 min')

    // Delivery C (CANCELED without courier): Courier column is em dash "—"
    expect(rowC).toHaveTextContent('—')
  })

  it('pins Fix 5: Open button is keyboard reachable on every row and navigates to delivery detail, even when Assign courier is present', () => {
    // Delivery awaiting courier (has both Assign courier and Open)
    const awaitingDelivery: DeliveryAdminDto = {
      id: 'del-awaiting-open',
      orderReference: 'ORD-AWAIT-1',
      status: EnumDeliveryStatus.ASSIGNING_COURIER,
      courierId: null,
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    // Delivery not awaiting courier (has only Open)
    const completedDelivery: DeliveryAdminDto = {
      id: 'del-completed-open',
      orderReference: 'ORD-COMP-2',
      status: EnumDeliveryStatus.DROPPED_OFF,
      courierId: 'c1',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: [awaitingDelivery, completedDelivery],
        pagination: { totalItems: 2, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })

    render(<OrdersPage />)

    // Both rows must render a keyboard-reachable Open button (role="button" with name="Open")
    const openButtons = screen.getAllByRole('button', { name: 'Open' })
    expect(openButtons).toHaveLength(2)

    // The first row also has the "Assign courier" button beside "Open"
    const assignButton = screen.getByRole('button', { name: /Assign courier/i })
    expect(assignButton).toBeInTheDocument()

    // Clicking Open on the row that also has "Assign courier" successfully navigates
    const firstOpenBtn = openButtons[0] as HTMLElement
    fireEvent.click(firstOpenBtn)
    expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-awaiting-open')

    // Clicking Open on the completed row also navigates
    const secondOpenBtn = openButtons[1] as HTMLElement
    fireEvent.click(secondOpenBtn)
    expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-completed-open')
  })

  it('clicking Open button navigates to delivery detail without triggering row click twice', () => {
    const delivery: DeliveryAdminDto = {
      id: 'del-nav-101',
      orderReference: 'ORD-101',
      status: EnumDeliveryStatus.ACCEPTED,
      courierId: 'c1',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: [delivery],
        pagination: { totalItems: 1, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })

    render(<OrdersPage />)

    const openBtn = screen.getByRole('button', { name: 'Open' })
    fireEvent.click(openBtn)

    expect(mockGoToDeliveryDetails).toHaveBeenCalledTimes(1)
    expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-nav-101')
  })

  it('clicking a table row navigates to delivery detail', () => {
    const delivery: DeliveryAdminDto = {
      id: 'del-row-click-202',
      orderReference: 'ORD-202',
      status: EnumDeliveryStatus.DISPATCHED,
      courierId: 'c1',
      createdAt: new Date('2026-10-26T10:00:00Z'),
    } as any

    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: [delivery],
        pagination: { totalItems: 1, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })

    render(<OrdersPage />)

    // Reveal the extra columns (Size, Deliver to, Price) so this row test can check all fields (row 256)
    fireEvent.click(screen.getByRole('button', { name: 'More columns' }))

    const rows = screen.getAllByRole('row')
    const dataRow = rows[1] as HTMLElement
    fireEvent.click(dataRow)

    expect(mockGoToDeliveryDetails).toHaveBeenCalledWith('del-row-click-202')
  })

  it('refreshes the deliveries list every 30 seconds via pollingInterval (spec 0002, AC-11)', () => {
    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: { data: [], pagination: { totalItems: 0, page: 1, perPage: 10, totalPages: 1 } },
      isLoading: false,
    })

    render(<OrdersPage />)

    expect(mockAnswerGetDeliveriesQuery).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ pollingInterval: 30_000 })
    )
  })

  it('stops polling (pollingInterval: 0) while the tab is hidden / in background (F6, decision 61.52)', () => {
    const visibilitySpy = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: { data: [], pagination: { totalItems: 0, page: 1, perPage: 10, totalPages: 1 } },
      isLoading: false,
    })

    render(<OrdersPage />)

    expect(mockAnswerGetDeliveriesQuery).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ pollingInterval: 0 })
    )

    visibilitySpy.mockRestore()
  })

  describe('Deliveries list page filter and search wiring (row 96, Done when)', () => {
    beforeEach(() => {
      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [],
          pagination: { totalItems: 25, page: 1, perPage: 10, totalPages: 3 },
        },
        isLoading: false,
      })
    })

    it('calls the deliveries query with state "all" and search undefined at first on page 1', () => {
      render(<OrdersPage />)

      // Initial call on mount
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'all',
          search: undefined,
          page: 1,
          perPage: 10,
        }),
        expect.anything()
      )
    })

    it('choosing Active calls query with state "active" and page 1', () => {
      render(<OrdersPage />)

      const activeButton = screen.getByRole('button', { name: 'Active' })
      fireEvent.click(activeButton)

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          state: 'active',
          page: 1,
        }),
        expect.anything()
      )
    })

    it.each([
      { label: 'Dropped off', expectedState: 'dropped_off' },
      { label: 'Canceled', expectedState: 'canceled' },
      { label: 'All', expectedState: 'all' },
    ])('choosing $label calls query with state "$expectedState" and page 1', ({ label, expectedState }) => {
      render(<OrdersPage />)

      const button = screen.getByRole('button', { name: label })
      fireEvent.click(button)

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          state: expectedState,
          page: 1,
        }),
        expect.anything()
      )
    })

    it('calls query with trimmed search and page 1, 300 ms after typing', () => {
      render(<OrdersPage />)

      const searchInput = screen.getByRole('searchbox', { name: 'Search deliveries' })
      fireEvent.change(searchInput, { target: { value: '   ORD-999   ' } })

      // Before the 300 ms debounce delay, search is not sent
      expect(mockAnswerGetDeliveriesQuery).not.toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'ORD-999',
        }),
        expect.anything()
      )

      act(() => {
        jest.advanceTimersByTime(300)
      })

      // Query called with trimmed search text and page 1
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'ORD-999',
          page: 1,
        }),
        expect.anything()
      )
    })

    it('resets pagination to page 1 when filter changes while on page 2', () => {
      render(<OrdersPage />)

      // Move to page 2 via table pagination Next button
      const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
      fireEvent.click(nextBtn)

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 2,
        }),
        expect.anything()
      )

      // Switch to Active filter
      const activeButton = screen.getByRole('button', { name: 'Active' })
      fireEvent.click(activeButton)

      // Must reset to page 1 with active state
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          state: 'active',
          page: 1,
        }),
        expect.anything()
      )
    })

    it('resets pagination to page 1 when searching while on page 2', () => {
      render(<OrdersPage />)

      // Move to page 2 via table pagination Next button
      const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
      fireEvent.click(nextBtn)

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 2,
        }),
        expect.anything()
      )

      // Enter search text
      const searchInput = screen.getByRole('searchbox', { name: 'Search deliveries' })
      fireEvent.change(searchInput, { target: { value: 'Souvlaki' } })

      act(() => {
        jest.advanceTimersByTime(300)
      })

      // Must reset to page 1 with search
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Souvlaki',
          page: 1,
        }),
        expect.anything()
      )
    })

    it('does not reset pagination when search is unchanged (row 96 review nit)', () => {
      render(<OrdersPage />)

      // Move to page 2 via table pagination Next button
      const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
      fireEvent.click(nextBtn)

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 2,
        }),
        expect.anything()
      )

      // Type spaces only into the search box
      const searchInput = screen.getByRole('searchbox', { name: 'Search deliveries' })
      fireEvent.change(searchInput, { target: { value: '    ' } })

      act(() => {
        jest.advanceTimersByTime(300)
      })

      // Must remain on page 2 (not reset to page 1)
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 2,
        }),
        expect.anything()
      )
    })

    it('fails if state or search is dropped on the way to the query (row 96 Done when)', () => {
      render(<OrdersPage />)

      // Select Active state filter
      const activeButton = screen.getByRole('button', { name: 'Active' })
      fireEvent.click(activeButton)

      // Enter search text
      const searchInput = screen.getByRole('searchbox', { name: 'Search deliveries' })
      fireEvent.change(searchInput, { target: { value: 'ORD-555' } })

      act(() => {
        jest.advanceTimersByTime(300)
      })

      // Assert both state and search are passed into the query call
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          state: 'active',
          search: 'ORD-555',
          page: 1,
          perPage: 10,
        }),
        expect.anything()
      )
    })
  })

  describe('Restaurant filter and URL sync (spec 0017, AC-7, decision 28.6)', () => {
    beforeEach(() => {
      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [],
          pagination: { totalItems: 25, page: 1, perPage: 10, totalPages: 3 },
        },
        isLoading: false,
      })
      mockUseGetPartnersQuery.mockReturnValue({
        data: {
          data: [
            { id: 'p-zorba', name: 'Zorba Tavern' },
            { id: 'p-alpha', name: 'Alpha Bistro' },
            { id: 'p-noname', name: '' },
          ],
        },
        isLoading: false,
      })
    })

    it('populates Restaurant select with "All restaurants" first, then partners sorted by name (unnamed as "No name · #<shortId>")', () => {
      render(<OrdersPage />)

      const select = screen.getByRole('combobox', { name: 'Restaurant' }) as HTMLSelectElement
      expect(select).toBeInTheDocument()

      const options = Array.from(select.querySelectorAll('option')).map((opt) => ({
        value: opt.value,
        text: opt.textContent,
      }))

      expect(options).toEqual([
        { value: '', text: 'All restaurants' },
        { value: 'p-alpha', text: 'Alpha Bistro' },
        { value: 'p-noname', text: 'No name · #noname' },
        { value: 'p-zorba', text: 'Zorba Tavern' },
      ])
    })

    it('reads partnerId directly from router.query.partnerId without unfiltered query first', () => {
      mockRouter.query = { partnerId: 'p-alpha' }

      render(<OrdersPage />)

      // Very first call must carry partnerId="p-alpha", never partnerId=undefined
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenCalledWith(
        expect.objectContaining({
          partnerId: 'p-alpha',
          page: 1,
        }),
        expect.anything()
      )

      expect(mockAnswerGetDeliveriesQuery).not.toHaveBeenCalledWith(
        expect.objectContaining({
          partnerId: undefined,
        }),
        expect.anything()
      )
    })

    it('waits (skip: true) until router.isReady turns true', () => {
      mockRouter.isReady = false
      mockRouter.query = { partnerId: 'p-alpha' }

      render(<OrdersPage />)

      // Query called with skip: true while router is not ready
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          skip: true,
        })
      )
    })

    it('calls router.replace shallow with ?partnerId= when choosing a restaurant, keeping other query keys', () => {
      mockRouter.query = { otherFilter: 'keep-this' }

      render(<OrdersPage />)

      const select = screen.getByRole('combobox', { name: 'Restaurant' })
      fireEvent.change(select, { target: { value: 'p-alpha' } })

      expect(mockRouter.replace).toHaveBeenCalledWith(
        {
          pathname: '/deliveries',
          query: {
            otherFilter: 'keep-this',
            partnerId: 'p-alpha',
          },
        },
        undefined,
        { shallow: true }
      )
    })

    it('removes partnerId from query when "All restaurants" is chosen', () => {
      mockRouter.query = { partnerId: 'p-alpha', otherFilter: 'keep-this' }

      render(<OrdersPage />)

      const select = screen.getByRole('combobox', { name: 'Restaurant' })
      fireEvent.change(select, { target: { value: '' } })

      expect(mockRouter.replace).toHaveBeenCalledWith(
        {
          pathname: '/deliveries',
          query: {
            otherFilter: 'keep-this',
          },
        },
        undefined,
        { shallow: true }
      )
      // partnerId must be deleted from query
      const calledQuery = mockRouter.replace.mock.calls[0][0].query
      expect(calledQuery).not.toHaveProperty('partnerId')
    })

    it('resets pagination to page 1 when partnerId changes in URL', () => {
      mockRouter.query = { partnerId: 'p-alpha' }
      const { rerender } = render(<OrdersPage />)

      // Move to page 2 via table pagination Next button
      const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
      fireEvent.click(nextBtn)

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          partnerId: 'p-alpha',
          page: 2,
        }),
        expect.anything()
      )

      // Change partnerId in router.query (simulating navigation, link click or shallow replace)
      mockRouter.query = { partnerId: 'p-zorba' }
      rerender(<OrdersPage />)

      // Must reset to page 1 with new partnerId
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          partnerId: 'p-zorba',
          page: 1,
        }),
        expect.anything()
      )
    })

    it('renders an unknown partnerId from the URL as an option in the select', () => {
      mockRouter.query = { partnerId: 'p-unknown-id' }

      render(<OrdersPage />)

      const select = screen.getByRole('combobox', { name: 'Restaurant' }) as HTMLSelectElement
      expect(select.value).toBe('p-unknown-id')

      const unknownOption = select.querySelector('option[value="p-unknown-id"]')
      expect(unknownOption).not.toBeNull()
      expect(unknownOption?.textContent).toBe('p-unknown-id')
    })

    it('combines partnerId with state filter and search parameter in the list request', () => {
      mockRouter.query = { partnerId: 'p-alpha' }

      render(<OrdersPage />)

      // Select Active filter
      const activeButton = screen.getByRole('button', { name: 'Active' })
      fireEvent.click(activeButton)

      // Enter search text
      const searchInput = screen.getByRole('searchbox', { name: 'Search deliveries' })
      fireEvent.change(searchInput, { target: { value: 'Customer A' } })

      act(() => {
        jest.advanceTimersByTime(300)
      })

      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          partnerId: 'p-alpha',
          state: 'active',
          search: 'Customer A',
          page: 1,
          perPage: 10,
        }),
        expect.anything()
      )
    })

    it('handles getPartners query failure (e.g. 500) gracefully without crashing', () => {
      mockUseGetPartnersQuery.mockReturnValue({
        data: undefined,
        isError: true,
        error: { status: 500, message: 'Internal Server Error' },
      })

      expect(() => render(<OrdersPage />)).not.toThrow()

      const select = screen.getByRole('combobox', { name: 'Restaurant' }) as HTMLSelectElement
      expect(select).toBeInTheDocument()
      expect(select.querySelectorAll('option')).toHaveLength(1)
      expect(select.querySelector('option')?.textContent).toBe('All restaurants')
    })

    it('renders Size column with formatted box size text and assumed suffix (spec 0043, AC-8)', () => {
      const deliveryWithAssumedSize: DeliveryAdminDto = {
        id: 'del-size-1',
        orderReference: 'ORD-SIZE-1',
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        pickupBusinessName: 'Souvlaki Bar',
        dropoffName: 'Giannis S.',
        totalCost: 1550,
        currencyCode: 'EUR',
        createdAt: new Date('2026-10-26T10:00:00Z'),
        boxSize: 'MEDIUM',
        boxUnits: 50,
        boxSizeAssumed: true,
      } as any

      const deliveryWithExplicitSize: DeliveryAdminDto = {
        id: 'del-size-2',
        orderReference: 'ORD-SIZE-2',
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        pickupBusinessName: 'Pizza Hot',
        dropoffName: 'Maria K.',
        totalCost: 2000,
        currencyCode: 'EUR',
        createdAt: new Date('2026-10-26T10:00:00Z'),
        boxSize: 'LARGE',
        boxUnits: 100,
        boxSizeAssumed: false,
      } as any

      const deliveryWithNoSize: DeliveryAdminDto = {
        id: 'del-size-3',
        orderReference: 'ORD-SIZE-3',
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        pickupBusinessName: 'Burger Joint',
        dropoffName: 'Nikos P.',
        totalCost: 1200,
        currencyCode: 'EUR',
        createdAt: new Date('2026-10-26T10:00:00Z'),
      } as any

      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [deliveryWithAssumedSize, deliveryWithExplicitSize, deliveryWithNoSize],
          pagination: { totalItems: 3, page: 1, perPage: 10, totalPages: 1 },
        },
        isLoading: false,
      })

      render(<OrdersPage />)

      // Size is behind the "More columns" toggle by default (row 256)
      expect(screen.queryByRole('columnheader', { name: 'Size' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'More columns' }))

      expect(screen.getByRole('columnheader', { name: 'Size' })).toBeInTheDocument()
      expect(screen.getByText('Medium, 50 units, assumed')).toBeInTheDocument()
      expect(screen.getByText('Large, 100 units')).toBeInTheDocument()
      expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    })

    // Spec 0046 (row 10, AC-6): "Leg 1 of 2" on a leg in the list. Tests by a Fable subagent (decision R.25).
    it('shows "Leg 1 of 2" under the reference of a leg, and nothing on a single delivery (spec 0046, AC-6)', () => {
      const row = (id: string, extra: Record<string, unknown>): DeliveryAdminDto =>
        ({
          id,
          orderReference: 'ORD-LEGS-1',
          status: EnumDeliveryStatus.ASSIGNING_COURIER,
          pickupBusinessName: 'Souvlaki Bar',
          dropoffName: 'Giannis S.',
          totalCost: 356,
          currencyCode: 'EUR',
          createdAt: new Date('2026-10-26T10:00:00Z'),
          ...extra,
        }) as any

      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [
            row('del-leg-aaaaa1', { legNumber: 1, legCount: 2 }),
            row('del-leg-bbbbb2', { legNumber: 2, legCount: 2 }),
            row('del-single-ccc3', { orderReference: 'ORD-SINGLE', legNumber: null, legCount: null }),
            row('del-older-dddd4', { orderReference: 'ORD-OLDER' }),
          ],
          pagination: { totalItems: 4, page: 1, perPage: 10, totalPages: 1 },
        },
        isLoading: false,
      })

      render(<OrdersPage />)

      const rowOf = (id: string) => screen.getByTitle(id).closest('tr') as HTMLElement
      expect(rowOf('del-leg-aaaaa1')).toHaveTextContent('Leg 1 of 2')
      expect(rowOf('del-leg-bbbbb2')).toHaveTextContent('Leg 2 of 2')
      // The legs share the reference; the short id beside it still tells them apart.
      expect(rowOf('del-leg-aaaaa1')).toHaveTextContent('ORD-LEGS-1')
      expect(rowOf('del-leg-bbbbb2')).toHaveTextContent('ORD-LEGS-1')
      expect(rowOf('del-single-ccc3')).not.toHaveTextContent(/Leg \d/)
      expect(rowOf('del-older-dddd4')).not.toHaveTextContent(/Leg \d/)
      expect(screen.getAllByText(/^Leg \d of \d$/)).toHaveLength(2)
    })
  })

  describe('Deliveries list fits its pane and filters by what it shows (row 256)', () => {
    it('shows only key columns by default and toggles Size, Deliver to, and Price with aria-pressed', () => {
      const sampleDelivery: DeliveryAdminDto = {
        id: 'del-cols-123456',
        orderReference: 'ORD-COLS-1',
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        partnerId: 'p1',
        pickupBusinessName: 'Souvlaki Bar',
        dropoffName: 'Giannis S.',
        courierId: null,
        totalCost: 1250,
        currencyCode: 'EUR',
        boxSize: 'MEDIUM',
        boxUnits: 50,
        boxSizeAssumed: false,
        createdAt: new Date('2026-10-26T10:00:00Z'),
      } as any

      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [sampleDelivery],
          pagination: { totalItems: 1, page: 1, perPage: 10, totalPages: 1 },
        },
        isLoading: false,
      })

      render(<OrdersPage />)

      const moreColumnsBtn = screen.getByRole('button', { name: 'More columns' })
      expect(moreColumnsBtn).toHaveAttribute('aria-pressed', 'false')

      // Key columns shown by default: Order, Status, Restaurant, Courier, Requested, Action (sr-only)
      const defaultHeaders = screen
        .getAllByRole('columnheader')
        .map((th) => th.textContent?.trim())
      expect(defaultHeaders).toEqual(['Order', 'Status', 'Restaurant', 'Courier', 'Requested', 'Action'])

      // Extra columns and their values are hidden initially
      expect(screen.queryByRole('columnheader', { name: 'Size' })).toBeNull()
      expect(screen.queryByRole('columnheader', { name: 'Deliver to' })).toBeNull()
      expect(screen.queryByRole('columnheader', { name: 'Price' })).toBeNull()
      expect(screen.queryByText('Medium, 50 units')).toBeNull()
      expect(screen.queryByText('Giannis S.')).toBeNull()
      expect(screen.queryByText('€12.50')).toBeNull()

      // Key row action buttons remain visible by default
      expect(screen.getByRole('button', { name: /Assign courier/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open' })).toBeInTheDocument()

      // Pressing "More columns" flips aria-pressed to true and shows exactly Size, Deliver to, and Price
      fireEvent.click(moreColumnsBtn)
      expect(moreColumnsBtn).toHaveAttribute('aria-pressed', 'true')

      const expandedHeaders = screen
        .getAllByRole('columnheader')
        .map((th) => th.textContent?.trim())
      expect(expandedHeaders).toEqual([
        'Order',
        'Status',
        'Restaurant',
        'Size',
        'Deliver to',
        'Courier',
        'Requested',
        'Price',
        'Action',
      ])
      expect(screen.getByText('Medium, 50 units')).toBeInTheDocument()
      expect(screen.getByText('Giannis S.')).toBeInTheDocument()
      expect(screen.getByText('€12.50')).toBeInTheDocument()

      // Pressing "More columns" again hides exactly those three columns and resets aria-pressed
      fireEvent.click(moreColumnsBtn)
      expect(moreColumnsBtn).toHaveAttribute('aria-pressed', 'false')

      const collapsedHeaders = screen
        .getAllByRole('columnheader')
        .map((th) => th.textContent?.trim())
      expect(collapsedHeaders).toEqual(['Order', 'Status', 'Restaurant', 'Courier', 'Requested', 'Action'])
      expect(screen.queryByText('Medium, 50 units')).toBeNull()
      expect(screen.queryByText('Giannis S.')).toBeNull()
      expect(screen.queryByText('€12.50')).toBeNull()
    })

    it('renders short pagination outside the <table> and jumps to the last page on Last click', () => {
      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [{ id: 'del-page-1', status: EnumDeliveryStatus.ACCEPTED, createdAt: new Date('2026-10-26T10:00:00Z') }],
          pagination: { totalItems: 480, page: 1, perPage: 10, totalPages: 48 },
        },
        isLoading: false,
      })

      render(<OrdersPage />)

      const table = screen.getByRole('table')
      const pagerNav = screen.getByRole('navigation', { name: 'pagination' })

      // Pager sits outside the table so it cannot set the table's width
      expect(table.contains(pagerNav)).toBe(false)
      expect(screen.getByText('Page 1 of 48')).toBeInTheDocument()

      // Clicking Last requests page 48 (index 47 -> 1-based page 48)
      fireEvent.click(screen.getByRole('button', { name: 'Go to the last page, page 48' }))
      expect(mockAnswerGetDeliveriesQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 48 }),
        expect.anything(),
      )
    })

    it('matches Restaurant select options and Restaurant column cells from the same account list', () => {
      mockUseGetPartnersQuery.mockReturnValue({
        data: {
          data: [
            { id: 'cm0000000000000000111111', name: 'R91 Test Kitchen' },
            { id: 'cm0000000000000000222222', name: 'R91 Test Kitchen' },
            { id: 'cm0000000000000000333333', name: 'Souvlaki Bar' },
            { id: 'cm0000000000000000444444', name: '' },
          ],
        },
        isLoading: false,
      })

      const deliveries: DeliveryAdminDto[] = [
        {
          // Shared-name account whose typed pickup equals its plain name -> no repeated pickup line
          id: 'del-r-111111',
          orderReference: 'ORD-R1',
          status: EnumDeliveryStatus.ACCEPTED,
          partnerId: 'cm0000000000000000111111',
          pickupBusinessName: 'R91 Test Kitchen',
          courierId: 'c1',
          createdAt: new Date('2026-10-26T10:00:00Z'),
        } as any,
        {
          // Shared-name account whose typed pickup differs -> account label + pickup underneath
          id: 'del-r-222222',
          orderReference: 'ORD-R2',
          status: EnumDeliveryStatus.ACCEPTED,
          partnerId: 'cm0000000000000000222222',
          pickupBusinessName: 'Volos Branch',
          courierId: 'c1',
          createdAt: new Date('2026-10-26T10:00:00Z'),
        } as any,
        {
          // Unnamed account -> "No name · #<shortId>" (never full id) + typed pickup underneath
          id: 'del-r-444444',
          orderReference: 'ORD-R4',
          status: EnumDeliveryStatus.ACCEPTED,
          partnerId: 'cm0000000000000000444444',
          pickupBusinessName: 'Corner Grill',
          courierId: 'c1',
          createdAt: new Date('2026-10-26T10:00:00Z'),
        } as any,
      ]

      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: deliveries,
          pagination: { totalItems: 3, page: 1, perPage: 10, totalPages: 1 },
        },
        isLoading: false,
      })

      render(<OrdersPage />)

      const select = screen.getByRole('combobox', { name: 'Restaurant' }) as HTMLSelectElement
      const optionLabelById = new Map(
        Array.from(select.querySelectorAll('option'))
          .filter((opt) => opt.value !== '')
          .map((opt) => [opt.value, opt.textContent]),
      )

      const rowOf = (id: string) => screen.getByTitle(id).closest('tr') as HTMLElement

      // Row 1: Restaurant cell primary label matches the select option, and has no duplicate pickup line
      const row1 = rowOf('del-r-111111')
      const cell1 = row1.querySelectorAll('td')[2] as HTMLElement
      const spans1 = Array.from(cell1.querySelectorAll(':scope > div span')).map((s) => s.textContent)
      expect(optionLabelById.get('cm0000000000000000111111')).toBe('R91 Test Kitchen · 111111')
      expect(spans1).toEqual([optionLabelById.get('cm0000000000000000111111')])

      // Row 2: Restaurant cell primary label matches the select option, with differing pickup underneath
      const row2 = rowOf('del-r-222222')
      const cell2 = row2.querySelectorAll('td')[2] as HTMLElement
      const spans2 = Array.from(cell2.querySelectorAll(':scope > div span')).map((s) => s.textContent)
      expect(optionLabelById.get('cm0000000000000000222222')).toBe('R91 Test Kitchen · 222222')
      expect(spans2).toEqual([optionLabelById.get('cm0000000000000000222222'), 'Volos Branch'])

      // Row 3: Unnamed account uses short "No name · #444444" (never full id) in both select and cell
      const row3 = rowOf('del-r-444444')
      const cell3 = row3.querySelectorAll('td')[2] as HTMLElement
      const spans3 = Array.from(cell3.querySelectorAll(':scope > div span')).map((s) => s.textContent)
      expect(optionLabelById.get('cm0000000000000000444444')).toBe('No name · #444444')
      expect(spans3).toEqual(['No name · #444444', 'Corner Grill'])
      expect(cell3).not.toHaveTextContent('cm0000000000000000444444')
    })

    it('falls back to pickup name (or dash) in the Restaurant column before accounts finish loading', () => {
      mockUseGetPartnersQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
      })

      mockAnswerGetDeliveriesQuery.mockReturnValue({
        data: {
          data: [
            {
              id: 'del-loading-111111',
              orderReference: 'ORD-LOAD-1',
              status: EnumDeliveryStatus.ACCEPTED,
              partnerId: 'partner-unloaded',
              pickupBusinessName: 'Fallback Kitchen',
              courierId: 'c1',
              createdAt: new Date('2026-10-26T10:00:00Z'),
            } as any,
            {
              id: 'del-loading-222222',
              orderReference: 'ORD-LOAD-2',
              status: EnumDeliveryStatus.ACCEPTED,
              partnerId: null,
              pickupBusinessName: null,
              courierId: 'c1',
              createdAt: new Date('2026-10-26T10:00:00Z'),
            } as any,
          ],
          pagination: { totalItems: 2, page: 1, perPage: 10, totalPages: 1 },
        },
        isLoading: false,
      })

      render(<OrdersPage />)

      const rowOf = (id: string) => screen.getByTitle(id).closest('tr') as HTMLElement
      const cell1 = rowOf('del-loading-111111').querySelectorAll('td')[2] as HTMLElement
      const cell2 = rowOf('del-loading-222222').querySelectorAll('td')[2] as HTMLElement

      expect(cell1).toHaveTextContent('Fallback Kitchen')
      expect(cell2).toHaveTextContent('—')
    })
  })

  // Spec 0078 (AC-5): an erased delivery stays in the list, and "Deliver to" says why there is no name.
  it('says "Customer details erased" under Deliver to, beside a delivery that keeps its customer and one with no name', () => {
    const base = { status: EnumDeliveryStatus.DROPPED_OFF, partnerId: 'p1', courierId: 'c1', createdAt: new Date('2026-04-26T10:00:00Z') }
    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: [
          { ...base, id: 'del-erased-1', dropoffName: '', customerErasedAt: new Date('2026-10-26T02:40:00Z') } as any,
          { ...base, id: 'del-held-2', dropoffName: 'Giannis S.', customerErasedAt: null } as any,
          { ...base, id: 'del-noname-3', dropoffName: '' } as any,
        ],
        pagination: { totalItems: 3, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })
    const deliverTo = (id: string) => {
      const column = screen.getAllByRole('columnheader').findIndex((header) => header.textContent === deliverToHeader)
      const row = screen.getByTitle(id).closest('tr') as HTMLElement
      // The value's own box: a phone's label stands beside it in the same cell.
      return row.querySelectorAll('td')[column]?.querySelector(':scope > div')?.textContent
    }

    let deliverToHeader = 'Deliver to'
    const { unmount } = render(<OrdersPage />)
    fireEvent.click(screen.getByRole('button', { name: 'More columns' }))
    expect(deliverTo('del-erased-1')).toBe('Customer details erased')
    expect(deliverTo('del-held-2')).toBe('Giannis S.')
    expect(deliverTo('del-noname-3')).toBe('—')
    unmount()

    const el = createI18n('el')
    deliverToHeader = el.t('deliveries.list.deliverTo')
    render(
      <I18nextProvider i18n={el}>
        <OrdersPage />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: el.t('deliveries.list.moreColumns') }))
    expect(deliverTo('del-erased-1')).toBe('Τα στοιχεία του πελάτη διαγράφηκαν')
  })
})

// Rows 395 and 397: what the list's Order and Action cells hold.
describe('the Order and Action cells (rows 395, 397)', () => {
  const show = (...deliveries: Record<string, unknown>[]) => {
    mockUseGetPartnersQuery.mockReturnValue({ data: { data: [] }, isLoading: false })
    mockUseGetCouriersQuery.mockReturnValue({ data: { data: [] }, isLoading: false })
    mockAnswerGetDeliveriesQuery.mockReturnValue({
      data: {
        data: deliveries.map((d) => ({ status: EnumDeliveryStatus.ASSIGNING_COURIER, createdAt: new Date(), ...d })),
        pagination: { totalItems: deliveries.length, page: 1, perPage: 10, totalPages: 1 },
      },
      isLoading: false,
    })
    render(<OrdersPage />)
    return screen.getAllByRole('row').slice(1)
  }

  it('a leg shows the restaurant number, the leg and the short code; a portal order its short code, with no dash', () => {
    const [leg, portal] = show(
      { id: LEG_ID, orderReference: SPLIT_REFERENCE, legNumber: 2, legCount: 3 },
      { id: BARE_ID, orderReference: QUOTE_ID },
    ) as [HTMLElement, HTMLElement]
    expect(within(leg).getByText('T358-B')).toBeInTheDocument()
    expect(leg).toHaveTextContent('Leg 2 of 3')
    expect(within(leg).getByTitle(LEG_ID)).toHaveTextContent('nxykvk')

    const order = within(portal).getAllByRole('cell')[0] as HTMLElement
    expect(order).toHaveTextContent(/q2w3er$/)
    expect(order).not.toHaveTextContent('—')
    expect(within(order).getByTitle(BARE_ID)).toHaveClass('font-medium')
    expectNoMachineId()
  })

  it('a 300 letter reference is shown whole and may break, and Assign and Open share the last cell', () => {
    const long = 'A'.repeat(300)
    const [row] = show({ id: LEG_ID, orderReference: long }) as [HTMLElement]
    expect(within(row).getByText(long)).toHaveClass('[overflow-wrap:anywhere]')
    const cells = within(row).getAllByRole('cell')
    const last = within(cells[cells.length - 1] as HTMLElement)
    const assign = last.getByRole('button', { name: 'Assign courier' })
    expect(last.getByRole('button', { name: 'Open' })).toBeInTheDocument()
    expect(assign).not.toHaveClass('shrink-0')
  })
})
