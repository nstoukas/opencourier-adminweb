import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { formatDateTimeSeconds, formatTimeSeconds } from '../../../i18n/format'
import { EnumDeliverableAction } from '../../../shared-types/delivery'
import { DeliveryAdminDtoUndeliverableActionEnum } from '../../../backend-admin-sdk/src/models/DeliveryAdminDto'
import { DeliveryDetails } from './DeliveryDetails'
import { Toaster } from '../../../admin-web-components'
import type { DeliveryAdminDto } from '../../../backend-admin-sdk'
import { EnumDeliveryStatus, EnumDeliveryEventType } from '../../../shared-types'
import {
  useSubmitDeliveryEventMutation,
  useReassignDeliveryMutation,
  useAssignDeliveryToCourierMutation,
  useFinishForRiderMutation,
  useRecordFoodOutcomeMutation,
  useWithdrawOfferMutation,
  useGetDeliveryEventsQuery,
  useGetDeliveryIssuesQuery,
  useGetDeliveryProductReportsQuery,
  useCreateDeliveryProductReportMutation,
  useResolveProductReportMutation,
} from '../../../api/deliveriesApi'
import { useGetAllCouriersQuery } from '../../../api/couriersApi'
import { useGetDispatchSettingsQuery } from '../../../api/configApi'
import { useGetDeliveryRemovalRequestsQuery } from '../../../api/removalRequestApi'

// Row 255: the admin labels hook asks the backend through RTK Query; here no admin is named, so ids show as before.
jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

// Mock Radix DropdownMenu primitive so dropdown menu content renders cleanly in JSDOM environment
jest.mock('@radix-ui/react-dropdown-menu', () => {
  const DummyComponent = ({
    children,
    onClick,
    asChild: _asChild,
    sideOffset: _sideOffset,
    align: _align,
    ...props
  }: any) => (
    <div onClick={onClick} {...props}>
      {children}
    </div>
  )
  return {
    Root: ({ children }: any) => <div>{children}</div>,
    Trigger: ({ children, asChild: _asChild, ...props }: any) => (
      <div role="button" {...props}>
        {children}
      </div>
    ),
    Portal: ({ children }: any) => <div>{children}</div>,
    Content: DummyComponent,
    Item: DummyComponent,
    Group: DummyComponent,
    Label: DummyComponent,
    Separator: DummyComponent,
    Sub: DummyComponent,
    SubTrigger: DummyComponent,
    SubContent: DummyComponent,
    CheckboxItem: DummyComponent,
    RadioItem: DummyComponent,
    RadioGroup: DummyComponent,
  }
})

// Mock Radix Select primitive so component rendering in JSDOM does not crash on menu triggers
jest.mock('@radix-ui/react-select', () => {
  const mockReact = require('react') as typeof import('react')
  const SelectContext = mockReact.createContext<{ onValueChange?: (v: string) => void }>({})
  return {
    Root: ({ children, onValueChange }: any) => (
      <SelectContext.Provider value={{ onValueChange }}>
        <div data-testid="radix-select-root">{children}</div>
      </SelectContext.Provider>
    ),
    Trigger: ({ children, ...props }: any) => (
      <button type="button" role="combobox" {...props}>
        {children}
      </button>
    ),
    Value: ({ placeholder, children }: any) => <span>{children || placeholder}</span>,
    Icon: ({ children }: any) => <span>{children}</span>,
    Portal: ({ children }: any) => <div>{children}</div>,
    Content: ({ children }: any) => <div>{children}</div>,
    Viewport: ({ children }: any) => <div>{children}</div>,
    Item: ({ children, value, ...props }: any) => {
      const { onValueChange } = mockReact.useContext(SelectContext)
      return (
        <div role="option" onClick={() => onValueChange && onValueChange(value)} {...props}>
          {children}
        </div>
      )
    },
    ItemText: ({ children }: any) => <span>{children}</span>,
    ItemIndicator: ({ children }: any) => <span>{children}</span>,
    Group: ({ children }: any) => <div>{children}</div>,
    Label: ({ children }: any) => <div>{children}</div>,
    Separator: () => <hr />,
  }
})

const mockUseGetDeliveryQuery = jest.fn()

// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../../api/deliveriesApi', () => ({
  // RTK Query returns both `data` and `currentData`. When a test mock provides `data` but omits `currentData`,
  // default `currentData` to `data` so the hook reflects RTK Query's behavior for the active query.
  useGetDeliveryQuery: (args: any, options: any) => {
    const res = mockUseGetDeliveryQuery(args, options)
    if (!res) return res
    return {
      currentData: 'currentData' in res ? res.currentData : res.data,
      ...res,
    }
  },
  useSubmitDeliveryEventMutation: jest.fn(),
  useReassignDeliveryMutation: jest.fn(),
  useAssignDeliveryToCourierMutation: jest.fn(),
  useFinishForRiderMutation: jest.fn(),
  useRecordFoodOutcomeMutation: jest.fn(),
  useWithdrawOfferMutation: jest.fn(),
  useLazyGetDeliveryQuery: jest.fn(() => [jest.fn(), { isFetching: false }]),
  useGetDeliveryEventsQuery: jest.fn(),
  useGetDeliveryIssuesQuery: jest.fn(),
  useGetDeliveryProductReportsQuery: jest.fn(),
  useCreateDeliveryProductReportMutation: jest.fn(),
  useResolveProductReportMutation: jest.fn(),
  // Spec 0079: the order's messages to its restaurant's own system.
  useGetDeliveryWebhookMessagesQuery: (args: any, options: any) => mockUseGetDeliveryWebhookMessagesQuery(args, options),
}))
// No messages by default (a restaurant with no system); an implementation given to jest.fn survives clearAllMocks.
let mockWebhookMessages: unknown[] = []
const mockUseGetDeliveryWebhookMessagesQuery = jest.fn((_args: any, _options: any): any => ({
  currentData: mockWebhookMessages,
  isLoading: false,
  isError: false,
}))

jest.mock('../../../api/couriersApi', () => ({
  useGetAllCouriersQuery: jest.fn(),
}))

jest.mock('../../../api/configApi', () => ({
  useGetDispatchSettingsQuery: jest.fn(),
}))

jest.mock('../../../api/removalRequestApi', () => ({
  useGetDeliveryRemovalRequestsQuery: jest.fn().mockReturnValue({
    data: [],
    currentData: [],
    isLoading: false,
    isError: false,
  }),
}))

jest.mock('../../../api/complaintApi', () => ({
  // Row 413: the order's complaints, none here.
  useGetComplaintsQuery: jest.fn().mockReturnValue({
    currentData: { data: [], pagination: { totalItems: 0 } },
    isFetching: false,
    refetch: jest.fn(),
  }),
  useGetComplaintDeliveryRidersQuery: jest.fn().mockReturnValue({
    data: [],
    currentData: [],
    isLoading: false,
    isError: false,
  }),
  useFileComplaintMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
}))

jest.mock('../../../api/partnerChargeApi', () => ({
  // Spec 0110: an admin's order page asks for cancellation correction choices and can waive or put back a charge.
  useGetCancellationCorrectionQuery: jest.fn().mockReturnValue({
    currentData: undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
  }),
  useCorrectCancellationMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  useWaivePartnerChargeMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
  usePutBackPartnerChargeMutation: jest.fn().mockReturnValue([jest.fn(), { isLoading: false }]),
}))

const mockGoToDeliveries = jest.fn()
jest.mock('../../../hooks/useAdminPageNavigator', () => {
  const actual = jest.requireActual('../../../hooks/useAdminPageNavigator')
  return {
    ...actual,
    useAdminPageNavigator: () => ({
      goToDeliveries: mockGoToDeliveries,
      goToDeliveryDetails: jest.fn(),
    }),
  }
})

jest.mock('next/router', () => ({
  useRouter: jest.fn().mockReturnValue({
    pathname: '/deliveries/[deliveryId]',
    push: jest.fn(),
  }),
}))

const mockUseSubmitDeliveryEventMutation = useSubmitDeliveryEventMutation as jest.Mock
const mockUseReassignDeliveryMutation = useReassignDeliveryMutation as jest.Mock
const mockUseAssignDeliveryToCourierMutation = useAssignDeliveryToCourierMutation as jest.Mock
const mockUseFinishForRiderMutation = useFinishForRiderMutation as jest.Mock
const mockUseRecordFoodOutcomeMutation = useRecordFoodOutcomeMutation as jest.Mock
const mockUseWithdrawOfferMutation = useWithdrawOfferMutation as jest.Mock
const mockUseGetDeliveryEventsQuery = useGetDeliveryEventsQuery as jest.Mock
const mockUseGetDeliveryIssuesQuery = useGetDeliveryIssuesQuery as jest.Mock
const mockUseGetDeliveryProductReportsQuery = useGetDeliveryProductReportsQuery as jest.Mock
const mockUseCreateDeliveryProductReportMutation = useCreateDeliveryProductReportMutation as jest.Mock
const mockUseResolveProductReportMutation = useResolveProductReportMutation as jest.Mock
const mockUseGetAllCouriersQuery = useGetAllCouriersQuery as jest.Mock
const mockUseGetDispatchSettingsQuery = useGetDispatchSettingsQuery as jest.Mock
const mockUseGetDeliveryRemovalRequestsQuery = useGetDeliveryRemovalRequestsQuery as jest.Mock

const mockSubmitDeliveryEvent = jest.fn()

// Spec 0100 (AC-10): the app's own dialog asks before a status step is sent; this answers yes.
const sayYes = (label = 'Change status') =>
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: label }))

const sampleEurDelivery: DeliveryAdminDto = {
  id: 'd100',
  status: EnumDeliveryStatus.DISPATCHED,
  courierId: 'c1',
  currencyCode: 'EUR',
  orderTotalValue: 11204, // €112.04
  totalCost: 500, // €5.00
  fee: 300, // €3.00
  pay: 250, // €2.50
  tips: 100, // €1.00
  totalCompensation: 350, // €3.50
  orderReference: 'ORD-EUR-1',
  pickupName: 'Volos Kitchen',
  pickupPhoneNumber: '+302421000000',
  pickupBusinessName: 'Volos Kitchen Ltd',
  pickupLocationId: 'loc-p1',
  pickupReadyAt: new Date('2026-07-30T10:00:00Z'),
  pickupDeadlineAt: new Date('2026-07-30T10:30:00Z'),
  pickupNotes: 'Use back entrance for pickup',
  pickupVerification: { type: 'PIN', code: '1234' },
  dropoffName: 'Giannis S.',
  dropoffPhoneNumber: '+306911111111',
  dropoffBusinessName: 'Acme Corp Office',
  dropoffLocationId: 'loc-d1',
  dropoffEta: new Date('2026-07-30T10:20:00Z'),
  dropoffReadyAt: new Date('2026-07-30T10:15:00Z'),
  dropoffDeadlineAt: new Date('2026-07-30T10:45:00Z'),
  dropoffNotes: 'Ring bell #4',
  dropoffSellerNotes: 'Handle with care: hot soup',
  dropoffVerification: 'SIGNATURE',
  deliverableAction: 'LEAVE_AT_DOOR',
  undeliverableAction: 'RETURN_TO_STORE',
  undeliverableReason: 'CUSTOMER_UNAVAILABLE',
  deliveryQuoteId: 'q-100',
  partnerId: 'partner-1',
  matchedCourierId: 'courier-matched-77',
  externalId: 'ext-order-101',
  externalStoreId: 'ext-store-55',
  idempotencyKey: 'idemp-key-abc-123',
  deliveryTypes: ['STANDARD'],
  pickupTypes: ['STORE'],
  customerNotes: ['Please do not ring bell if baby is sleeping'],
  requiresDropoffSignature: false,
  requiresId: false,
  orderItems: [{ name: 'Greek Salad', quantity: 2, size: 'Large' }],
  createdAt: new Date('2026-07-30T09:00:00Z'),
  updatedAt: new Date('2026-07-30T09:00:00Z'),
} as unknown as DeliveryAdminDto

describe('DeliveryDetails component (spec 0011, AC-2 & AC-3)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseGetDeliveryQuery.mockReturnValue({
      data: sampleEurDelivery,
      currentData: sampleEurDelivery,
      isLoading: false,
      isError: false,
    })
    mockUseSubmitDeliveryEventMutation.mockReturnValue([
      mockSubmitDeliveryEvent,
      { isLoading: false },
    ])
    mockUseReassignDeliveryMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseAssignDeliveryToCourierMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseFinishForRiderMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseRecordFoodOutcomeMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseWithdrawOfferMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    const defaultEvents = [
      {
        id: 'e1',
        type: 'CREATED',
        actor: 'PARTNER',
        eventSource: 'PARTNER_APP',
        oldStatus: null,
        newStatus: 'CREATED',
        transitionSuccessful: true,
        message: 'Delivery created',
        createdAt: new Date('2026-07-30T10:00:00Z'),
      },
    ]
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      data: defaultEvents,
      currentData: defaultEvents,
      isLoading: false,
      isError: false,
    })
    mockUseGetDeliveryIssuesQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
    })
    mockUseGetDeliveryProductReportsQuery.mockReturnValue({
      currentData: [],
      isLoading: false,
      isError: false,
      error: null,
    })
    mockUseCreateDeliveryProductReportMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseResolveProductReportMutation.mockReturnValue([jest.fn(), { isLoading: false }])
    mockUseGetAllCouriersQuery.mockReturnValue({ data: [], isLoading: false })
    mockUseGetDispatchSettingsQuery.mockReturnValue({ data: {}, isLoading: false })
  })

  it('renders loading state when API query is loading', () => {
    mockUseGetDeliveryQuery.mockReturnValue({ data: undefined, currentData: undefined, isLoading: true })
    render(<DeliveryDetails deliveryId="d100" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.getByRole('heading', { level: 1, name: 'Delivery' })).toBeInTheDocument()
  })

  it('renders error message state when delivery data is unavailable and query failed', () => {
    mockUseGetDeliveryQuery.mockReturnValue({ currentData: undefined, error: { statusCode: 500 }, refetch: jest.fn() })
    render(<DeliveryDetails deliveryId="d100" />)
    expect(screen.getByRole('alert')).toHaveTextContent('There was a problem loading data.')
    expect(screen.getByRole('heading', { level: 1, name: 'Delivery' })).toBeInTheDocument()
  })

  // Spec 0079 (AC-12): the page shows the order's messages to its restaurant's system, asked for by this id.
  it('shows the messages to the restaurant\'s system for this delivery, and nothing when it has none', () => {
    const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
    expect(mockUseGetDeliveryWebhookMessagesQuery).toHaveBeenCalledWith(
      { deliveryId: sampleEurDelivery.id },
      expect.anything()
    )
    expect(screen.queryByRole('heading', { name: "Messages to the restaurant's system" })).toBeNull()
    unmount()

    mockWebhookMessages = [
      {
        id: 'm1',
        deliveryId: sampleEurDelivery.id,
        sequence: 1,
        eventType: 'ACCEPTED',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ACCEPTED',
        status: 'DELIVERED',
        tries: 1,
        lastAnswer: null,
        occurredAt: new Date('2026-07-30T10:01:00Z'),
        deliveredAt: new Date('2026-07-30T10:01:02Z'),
        givenUpAt: null,
        resentAt: null,
      },
    ]
    try {
      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByRole('heading', { name: "Messages to the restaurant's system" })).toBeInTheDocument()
      expect(screen.getByTestId('delivery-webhook-messages')).toHaveTextContent('#1 Accepted')
    } finally {
      mockWebhookMessages = []
    }
  })

  // Row 10 fix (spec 0046, AC-1 & review): currentData is the answer for THIS id only; data keeps the previous
  // leg's record while the next loads. The page must show loading and no controls or details of the previous leg.
  describe('Current query isolation across delivery navigation (spec 0046, row 10 review)', () => {
    it('shows h1 "Delivery" and "Loading", not previous delivery, when data has previous record but currentData is undefined', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleEurDelivery,
          id: 'del-previous-leg',
          orderReference: 'ORD-PREVIOUS-LEG',
          dropoffName: 'Stale Customer',
        },
        currentData: undefined,
        isLoading: false,
        isError: false,
      })

      render(<DeliveryDetails deliveryId="del-next-leg" />)

      // Shows generic header and loading message, not the previous delivery
      expect(screen.getByRole('heading', { level: 1, name: 'Delivery' })).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Loading')
      expect(screen.queryByText(/ORD-PREVIOUS-LEG/i)).toBeNull()
      expect(screen.queryByText(/Stale Customer/i)).toBeNull()
      expect(screen.queryByRole('button', { name: /change status/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /cancel delivery/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /assign courier|reassign/i })).toBeNull()
    })

    it('shows error state and no previous delivery when fetching next leg fails with an error', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleEurDelivery,
          id: 'del-previous-leg',
          orderReference: 'ORD-PREVIOUS-LEG',
        },
        currentData: undefined,
        error: { statusCode: 500 },
        refetch: jest.fn(),
      })

      render(<DeliveryDetails deliveryId="del-next-leg" />)

      expect(screen.getByRole('heading', { level: 1, name: 'Delivery' })).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent('There was a problem loading data.')
      expect(screen.queryByText(/ORD-PREVIOUS-LEG/i)).toBeNull()
      expect(screen.queryByRole('button', { name: /change status/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /cancel delivery/i })).toBeNull()
    })

    it('submits event with current delivery id from currentData, not the stale data id', async () => {
      mockSubmitDeliveryEvent.mockReturnValue({ unwrap: () => Promise.resolve({}) })

      const nextLegDelivery = {
        ...sampleEurDelivery,
        id: 'del-next-leg-999',
        orderReference: 'ORD-MULTI-LEG',
        status: EnumDeliveryStatus.DISPATCHED,
      }

      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleEurDelivery,
          id: 'del-previous-leg-111',
        },
        currentData: nextLegDelivery,
        isLoading: false,
        isError: false,
      })

      render(<DeliveryDetails deliveryId="del-next-leg-999" />)

      // Open Change status menu
      fireEvent.click(screen.getByText('Change status'))
      fireEvent.click(screen.getByText(/Picked up/i))
      sayYes()

      await waitFor(() => {
        // Assert event is submitted for del-next-leg-999, NOT del-previous-leg-111
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith(
          expect.objectContaining({
            deliveryId: 'del-next-leg-999',
            eventType: EnumDeliveryEventType.PICKED_UP,
          })
        )
      })
    })
  })

  describe('Breadcrumb and Header (AC-2)', () => {
    it('renders breadcrumb with Deliveries link and current page marked aria-current="page", and exactly one h1', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      // Breadcrumb contains Deliveries link
      const deliveriesLink = screen.getByRole('link', { name: 'Deliveries' })
      expect(deliveriesLink).toBeInTheDocument()
      fireEvent.click(deliveriesLink)
      expect(mockGoToDeliveries).toHaveBeenCalledTimes(1)

      // Current page step is marked with aria-current="page" and is not a link
      const currentStep = screen.getByText('Delivery ORD-EUR-1 · d100', { selector: 'span[aria-current="page"]' })
      expect(currentStep).toBeInTheDocument()

      // Exactly one h1 on the page with title "Delivery ORD-EUR-1 · d100"
      const headings = screen.getAllByRole('heading', { level: 1 })
      expect(headings).toHaveLength(1)
      expect(headings[0]).toHaveTextContent('Delivery ORD-EUR-1 · d100')

      // Status badge and created date under header
      expect(screen.getByText('Dispatched')).toBeInTheDocument()
      expect(screen.getByText(/Created 30\/07\/2026/)).toBeInTheDocument()
    })

    it('pins Fix 1: two legs with the same orderReference get different titles (their short ids differ) in h1, breadcrumb and tab', () => {
      const leg1: DeliveryAdminDto = {
        ...sampleEurDelivery,
        id: 'del-order-leg-aaaa11',
        orderReference: 'ORD-MULTI-LEG',
      }
      const leg2: DeliveryAdminDto = {
        ...sampleEurDelivery,
        id: 'del-order-leg-bbbb22',
        orderReference: 'ORD-MULTI-LEG',
      }

      // Render Leg 1
      mockUseGetDeliveryQuery.mockReturnValue({ data: leg1, isLoading: false })
      const { unmount } = render(<DeliveryDetails deliveryId="del-order-leg-aaaa11" />)

      const expectedTitle1 = 'Delivery ORD-MULTI-LEG · aaaa11'
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(expectedTitle1)
      expect(screen.getByText(expectedTitle1, { selector: 'span[aria-current="page"]' })).toBeInTheDocument()
      unmount()

      // Render Leg 2
      mockUseGetDeliveryQuery.mockReturnValue({ data: leg2, isLoading: false })
      render(<DeliveryDetails deliveryId="del-order-leg-bbbb22" />)

      const expectedTitle2 = 'Delivery ORD-MULTI-LEG · bbbb22'
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(expectedTitle2)
      expect(screen.getByText(expectedTitle2, { selector: 'span[aria-current="page"]' })).toBeInTheDocument()

      // The two titles differ despite sharing orderReference
      expect(expectedTitle1).not.toBe(expectedTitle2)
    })

    it('falls back to short id in title and breadcrumb when orderReference is missing', () => {
      const deliveryWithoutRef = {
        ...sampleEurDelivery,
        id: 'clabc123456',
        orderReference: null,
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: deliveryWithoutRef, isLoading: false })

      render(<DeliveryDetails deliveryId="clabc123456" />)

      // Short id is the last 6 characters as stored: "123456"
      const expectedTitle = 'Delivery 123456'
      expect(screen.getByRole('heading', { level: 1, name: expectedTitle })).toBeInTheDocument()
      expect(screen.getByText(expectedTitle, { selector: 'span[aria-current="page"]' })).toBeInTheDocument()
    })
  })

  it('renders Rider reports card above the What happened timeline card (decision 66.11, AC-3)', () => {
    render(<DeliveryDetails deliveryId="d100" />)

    const riderReportsTitle = screen.getByText('Rider reports')
    const whatHappenedTitle = screen.getByText('What happened')

    expect(riderReportsTitle).toBeInTheDocument()
    expect(whatHappenedTitle).toBeInTheDocument()

    // Rider reports card must appear above (before) the What happened timeline card
    const position = riderReportsTitle.compareDocumentPosition(whatHappenedTitle)
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders Product reports card above the Rider reports card and above the What happened timeline card (spec 0032, AC-9)', () => {
    render(<DeliveryDetails deliveryId="d100" />)

    const riderReportsTitle = screen.getByText('Rider reports')
    const productReportsTitle = screen.getByRole('heading', { level: 2, name: 'Product reports' })
    const whatHappenedTitle = screen.getByText('What happened')

    expect(riderReportsTitle).toBeInTheDocument()
    expect(productReportsTitle).toBeInTheDocument()
    expect(whatHappenedTitle).toBeInTheDocument()

    // Spec 0100 (AC-13): Product reports, then the complaint, then Rider reports
    const pos1 = productReportsTitle.compareDocumentPosition(riderReportsTitle)
    expect(pos1 & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // Product reports must appear above What happened timeline
    const pos2 = productReportsTitle.compareDocumentPosition(whatHappenedTitle)
    expect(pos2 & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders Removal requests card passing its delivery id (spec 0035, AC-24)', () => {
    render(<DeliveryDetails deliveryId="d100" />)

    const removalRequestsTitle = screen.getByRole('heading', { level: 2, name: 'Removal requests' })
    const whatHappenedTitle = screen.getByText('What happened')

    expect(removalRequestsTitle).toBeInTheDocument()
    expect(mockUseGetDeliveryRemovalRequestsQuery).toHaveBeenCalledWith(
      { deliveryId: 'd100' },
      expect.anything()
    )

    // Removal requests appears above What happened timeline
    const pos = removalRequestsTitle.compareDocumentPosition(whatHappenedTitle)
    expect(pos & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  describe('Money formatting per Delivery currencyCode (Test Plan B & AC-3)', () => {
    it('Case 1: EUR delivery renders exact euro amounts for all money rows', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('€112.04')).toBeInTheDocument() // Order total
      expect(screen.getByText('€5.00')).toBeInTheDocument() // Customer pays (totalCost)
      expect(screen.getByText('€3.00')).toBeInTheDocument() // Co-op fee
      expect(screen.getByText('€1.00')).toBeInTheDocument() // Tips
      expect(screen.getByText('€3.50')).toBeInTheDocument() // Rider gets (totalCompensation)
      // Rider pay recorded is removed (nothing in backend writes it)
      expect(screen.queryByText(/Rider pay recorded/i)).toBeNull()
    })

    it('Case 2: regression anti-test - EUR delivery contains no $ symbol anywhere in rendered container', () => {
      const { container } = render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.queryByText('$112.04')).toBeNull()
      expect(container.textContent).not.toContain('$')
    })

    it('Case 3: USD delivery renders $ amounts proving currency comes from the Delivery record', () => {
      const usdDelivery = { ...sampleEurDelivery, currencyCode: 'USD' }
      mockUseGetDeliveryQuery.mockReturnValue({ data: usdDelivery, currentData: usdDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('US$112.04')).toBeInTheDocument()
      expect(screen.getByText('US$5.00')).toBeInTheDocument()
    })

    it('Case 4: missing currencyCode prints a bare number with no currency symbol ($ or €)', () => {
      const missingCurrencyDelivery = { ...sampleEurDelivery, currencyCode: '' }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: missingCurrencyDelivery,
        isLoading: false,
      })

      const { container } = render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('112.04')).toBeInTheDocument()
      expect(screen.queryByText('$112.04')).toBeNull()
      expect(screen.queryByText('€112.04')).toBeNull()
      expect(container.textContent).not.toContain('$')
      expect(container.textContent).not.toContain('€')
    })

    it('Case 5: null money fields display em dash (—) scoped to their respective DetailList rows', () => {
      const nullMoneyDelivery = {
        ...sampleEurDelivery,
        fee: null,
        tips: null,
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: nullMoneyDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      // Find Fee dt and verify its dd is '—'
      const feeDt = screen.getByText(/Co-op fee/)
      expect(feeDt.nextElementSibling?.textContent).toBe('—')

      // Find Tips dt and verify its dd is '—'
      const tipsDt = screen.getByText('Tips')
      expect(tipsDt.nextElementSibling?.textContent).toBe('—')
    })

    it('Case 6: Currency row still displays the raw currencyCode string', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      const currencyDt = screen.getByText('Currency')
      expect(currencyDt.nextElementSibling?.textContent).toBe('EUR')
    })
  })

  describe('Price breakdown card (AC-3, AC-7)', () => {
    it('renders Price breakdown card with Base fee, Distance fee, Rider gets (base fee + distance fee), "Co-op fee (10%)" and Customer pays', () => {
      const ac7Delivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        baseFee: 200,
        distanceFee: 107,
        totalCompensation: 307,
        fee: 31,
        feePercentage: 10,
        totalCost: 338,
        pay: 200,
        currencyCode: 'EUR',
      } as unknown as DeliveryAdminDto

      mockUseGetDeliveryQuery.mockReturnValue({ data: ac7Delivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('Price, from the quote')).toBeInTheDocument()

      const baseFeeDt = screen.getByText('Base fee')
      expect(baseFeeDt.nextElementSibling?.textContent).toBe('€2.00')

      const distanceFeeDt = screen.getByText('Distance fee')
      expect(distanceFeeDt.nextElementSibling?.textContent).toBe('€1.07')

      const riderGetsDt = screen.getByText('Rider gets (base fee + distance fee)')
      expect(riderGetsDt.nextElementSibling?.textContent).toBe('€3.07')

      const coopFeeDt = screen.getByText('Co-op fee (10%)')
      expect(coopFeeDt.nextElementSibling?.textContent).toBe('€0.31')

      const customerPaysDt = screen.getByText('Customer pays')
      expect(customerPaysDt.nextElementSibling?.textContent).toBe('€3.38')

      // "Rider pay recorded" must NOT be in the price breakdown card
      expect(screen.queryByText(/Rider pay recorded/i)).toBeNull()

      // Since pay fields are present, the "not offered yet" note is absent
      expect(
        screen.queryByText(
          /Rider pay, co-op fee and what the customer pays are set when the delivery is first offered to a rider\./
        )
      ).toBeNull()
    })

    it('pins Fix 3: no "Rider pay recorded" row, even when pay has a value', () => {
      const deliveryWithPay: DeliveryAdminDto = {
        ...sampleEurDelivery,
        baseFee: 200,
        distanceFee: 150,
        totalCompensation: 350,
        fee: 50,
        feePercentage: 10,
        totalCost: 400,
        pay: 9999, // upstream pay column has a value
        currencyCode: 'EUR',
      } as unknown as DeliveryAdminDto

      mockUseGetDeliveryQuery.mockReturnValue({ data: deliveryWithPay, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      // Even when delivery.pay has a value, no "Rider pay recorded" row exists
      expect(screen.queryByText(/Rider pay recorded/i)).toBeNull()

      // The exact price rows are: Base fee, Distance fee, "Rider gets (base fee + distance fee)", Co-op fee (10%), Customer pays, Currency
      expect(screen.getByText('Base fee')).toBeInTheDocument()
      expect(screen.getByText('Distance fee')).toBeInTheDocument()
      expect(screen.getByText('Rider gets (base fee + distance fee)')).toBeInTheDocument()
      expect(screen.getByText('Co-op fee (10%)')).toBeInTheDocument()
      expect(screen.getByText('Customer pays')).toBeInTheDocument()
      expect(screen.getByText('Currency')).toBeInTheDocument()
    })

    it('shows the not offered yet note and dashes when pay fields are null', () => {
      const unofferedDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        baseFee: null,
        distanceFee: null,
        totalCompensation: null,
        fee: null,
        feePercentage: null,
        totalCost: null,
        pay: null,
        currencyCode: 'EUR',
      } as unknown as DeliveryAdminDto

      mockUseGetDeliveryQuery.mockReturnValue({ data: unofferedDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(
        screen.getByText(
          'Rider pay, co-op fee and what the customer pays are set when the delivery is first offered to a rider.'
        )
      ).toBeInTheDocument()

      expect(screen.getByText('Base fee').nextElementSibling?.textContent).toBe('—')
      expect(screen.getByText('Distance fee').nextElementSibling?.textContent).toBe('—')
      expect(screen.getByText('Rider gets (base fee + distance fee)').nextElementSibling?.textContent).toBe('—')
      expect(screen.getByText('Co-op fee').nextElementSibling?.textContent).toBe('—')
      expect(screen.getByText('Customer pays').nextElementSibling?.textContent).toBe('—')
      expect(screen.queryByText(/Rider pay recorded/i)).toBeNull()
    })

    // Spec 0112 (AC-20, AC-21): harsh weather supplement row and longer "Rider gets" label appear only above 0.
    it('shows the harsh weather supplement row and longer Rider gets label when weatherFee > 0 (EN and EL)', () => {
      const withWeather: DeliveryAdminDto = {
        ...sampleEurDelivery,
        baseFee: 200,
        distanceFee: 300,
        weatherPercent: 20,
        weatherFee: 100,
        totalCompensation: 600,
        fee: 50,
        feePercentage: 10,
        totalCost: 650,
        currencyCode: 'EUR',
      } as unknown as DeliveryAdminDto

      mockUseGetDeliveryQuery.mockReturnValue({ data: withWeather, isLoading: false })

      const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByText('Harsh weather supplement (20%)').nextElementSibling?.textContent).toBe('€1.00')
      expect(
        screen.getByText('Rider gets (base fee + distance fee + harsh weather)').nextElementSibling?.textContent,
      ).toBe('€6.00')
      expect(screen.queryByText('Rider gets (base fee + distance fee)')).toBeNull()
      unmount()

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>,
      )
      expect(screen.getByText('Προσαύξηση κακοκαιρίας (20%)').nextElementSibling?.textContent).toMatch(/1,00\s*€/)
      expect(
        screen.getByText('Ο διανομέας παίρνει (βασική χρέωση + χρέωση απόστασης + κακοκαιρία)').nextElementSibling
          ?.textContent,
      ).toMatch(/6,00\s*€/)
      expect(screen.queryByText('Ο διανομέας παίρνει (βασική χρέωση + χρέωση απόστασης)')).toBeNull()
    })

    it.each([
      ['zero', { weatherPercent: 0, weatherFee: 0 }],
      ['null', { weatherPercent: null, weatherFee: null }],
      ['missing', {}],
    ])('omits the supplement row and uses the normal Rider gets label when weatherFee is %s', (_case, extra) => {
      const withoutWeather: DeliveryAdminDto = {
        ...sampleEurDelivery,
        baseFee: 200,
        distanceFee: 300,
        totalCompensation: 500,
        fee: 50,
        feePercentage: 10,
        totalCost: 550,
        currencyCode: 'EUR',
        ...extra,
      } as unknown as DeliveryAdminDto

      mockUseGetDeliveryQuery.mockReturnValue({ data: withoutWeather, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByText(/Harsh weather supplement/i)).toBeNull()
      expect(screen.queryByText('Rider gets (base fee + distance fee + harsh weather)')).toBeNull()
      expect(screen.getByText('Rider gets (base fee + distance fee)').nextElementSibling?.textContent).toBe('€5.00')
    })
  })

  describe('Schedule date formatting & epoch trap guard', () => {
    it('renders em dash (—) and not "January 1, 1970" for epoch dates across schedule rows', () => {
      const epochDelivery = {
        ...sampleEurDelivery,
        pickupReadyAt: new Date(0),
        pickupDeadlineAt: new Date(0),
        dropoffReadyAt: new Date(0),
        dropoffEta: new Date(0),
        dropoffDeadlineAt: new Date(0),
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: epochDelivery, isLoading: false })

      const { container } = render(<DeliveryDetails deliveryId="d100" />)

      // None of the formatted dates render January 1, 1970
      expect(container.textContent).not.toContain('January 1, 1970')
      expect(container.textContent).not.toContain('01/01/1970')
    })
  })

  describe('Change status action menu & error handling (AC-2)', () => {
    it('submits delivery event when confirmed by user on Change status menu trigger', async () => {
      mockSubmitDeliveryEvent.mockReturnValue({ unwrap: () => Promise.resolve({}) })

      render(<DeliveryDetails deliveryId="d100" />)

      // Open Change status menu
      const triggerBtn = screen.getByText('Change status')
      fireEvent.click(triggerBtn)

      // Click event item
      const menuItem = screen.getByText(/Picked up/i)
      fireEvent.click(menuItem)
      sayYes()

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'd100',
          eventType: EnumDeliveryEventType.PICKED_UP,
          courierId: undefined,
        })
      })
    })

    it('sends courierId with ACCEPTED event on Change status menu trigger', async () => {
      mockSubmitDeliveryEvent.mockReturnValue({ unwrap: () => Promise.resolve({}) })

      const deliveryInAssigning = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        matchedCourierId: 'courier-matched-77',
        courierId: 'c1',
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: deliveryInAssigning, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      fireEvent.click(screen.getByText('Change status'))
      fireEvent.click(screen.getByText(/^Accepted$/i))
      sayYes()

      await waitFor(() => {
        expect(mockSubmitDeliveryEvent).toHaveBeenCalledWith({
          deliveryId: 'd100',
          eventType: EnumDeliveryEventType.ACCEPTED,
          courierId: 'courier-matched-77',
        })
      })
    })

    it('omits ACCEPTED from Change status menu trigger when delivery has no rider ids', () => {
      const deliveryWithoutRiders = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        matchedCourierId: undefined,
        courierId: undefined,
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: deliveryWithoutRiders, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      // Row 254: with no rider, Dispatched is gone too and Cancel has its own button, so no menu is left at all.
      expect(screen.queryByText('Change status')).toBeNull()
      expect(screen.queryByText(/^Accepted$/i)).toBeNull()
      expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
    })

    it('never offers Rejected in Change status menu for an ASSIGNING_COURIER delivery, with or without a rider (spec 0056, AC-1)', () => {
      // 1. With an open offer (matchedCourierId set)
      const offeredDelivery = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        matchedCourierId: 'courier-matched-77',
        courierId: undefined,
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: offeredDelivery, isLoading: false })

      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)

      fireEvent.click(screen.getByText('Change status'))
      // Row 254: an open offer is not a rider holding it, so no Dispatched.
      expect(screen.queryByText(/^Dispatched$/i)).toBeNull()
      expect(screen.getByText(/^Accepted$/i)).toBeInTheDocument()
      expect(screen.queryByText(/^Rejected$/i)).toBeNull()
      expect(screen.queryByText(EnumDeliveryEventType.REJECTED)).toBeNull()

      // 2. With no rider assigned or offered
      const waitingDelivery = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        matchedCourierId: undefined,
        courierId: undefined,
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: waitingDelivery, isLoading: false })

      rerender(<DeliveryDetails deliveryId="d100" />)

      // Row 254: nothing left for the menu, so it is not shown.
      expect(screen.queryByText('Change status')).toBeNull()
      expect(screen.queryByText(/^Dispatched$/i)).toBeNull()
      expect(screen.queryByText(/^Accepted$/i)).toBeNull()
      expect(screen.queryByText(/^Rejected$/i)).toBeNull()
      expect(screen.queryByText(EnumDeliveryEventType.REJECTED)).toBeNull()
    })

    it('shows destructive toast when submitting delivery event fails', async () => {
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () => Promise.reject(new Error('Invalid transition')),
      })

      render(
        <>
          <Toaster />
          <DeliveryDetails deliveryId="d100" />
        </>
      )

      fireEvent.click(screen.getByText('Change status'))
      fireEvent.click(screen.getByText(/Picked up/i))
      sayYes()

      expect(await screen.findByText('Delivery status transition failed')).toBeInTheDocument()
      expect(screen.getByText('Failed to change delivery status')).toBeInTheDocument()
    })

    it('shows translated ADMIN_REJECTED_REFUSED sentence in toast for English and Greek readers (spec 0056, AC-4)', async () => {
      // Simulate the backend's 400 refusal with code ADMIN_REJECTED_REFUSED and a raw message that must be overridden by the translation.
      mockSubmitDeliveryEvent.mockReturnValue({
        unwrap: () =>
          Promise.reject({
            statusCode: 400,
            code: 'ADMIN_REJECTED_REFUSED',
            message: 'Raw server sentence that must not override the translation',
          }),
      })

      // 1. English reader (default Jest i18n instance)
      const { unmount } = render(
        <>
          <Toaster />
          <DeliveryDetails deliveryId="d100" />
        </>
      )

      fireEvent.click(screen.getByText('Change status'))
      fireEvent.click(screen.getByText(/Picked up/i))
      sayYes()

      expect(
        await screen.findByText(
          "Declining is the rider's answer to an offer. To move it, hand it to another rider."
        )
      ).toBeInTheDocument()
      expect(
        screen.queryByText('Raw server sentence that must not override the translation')
      ).toBeNull()
      unmount()

      // 2. Greek reader: wrap in an I18nextProvider with a Greek i18n instance
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <Toaster />
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )

      fireEvent.click(screen.getByText('Αλλαγή κατάστασης'))
      fireEvent.click(screen.getByText('Παραλήφθηκε'))
      sayYes('Αλλαγή κατάστασης')

      expect(
        await screen.findByText(
          'Η απόρριψη είναι απάντηση του διανομέα. Για να μετακινήσετε την πρόταση, δώστε τη σε άλλον διανομέα.'
        )
      ).toBeInTheDocument()
      expect(
        screen.queryByText('Raw server sentence that must not override the translation')
      ).toBeNull()
    })

    describe('Rider steps need a rider (row 254)', () => {
      it('leaves Dispatched and Picked up out of the menu on a waiting delivery with an open offer and no rider holding it, in English and Greek', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: {
            ...sampleEurDelivery,
            status: EnumDeliveryStatus.ASSIGNING_COURIER,
            matchedCourierId: 'courier-matched-77',
            courierId: null,
          },
          isLoading: false,
        })

        const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
        fireEvent.click(screen.getByText('Change status'))
        expect(screen.queryByText(/^Dispatched$/)).toBeNull()
        expect(screen.queryByText(/^Picked up$/)).toBeNull()
        expect(screen.getByText(/^Accepted$/)).toBeInTheDocument()
        unmount()

        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryDetails deliveryId="d100" />
          </I18nextProvider>
        )
        fireEvent.click(screen.getByText('Αλλαγή κατάστασης'))
        expect(screen.queryByText('Ο διανομέας ξεκίνησε')).toBeNull()
        expect(screen.queryByText('Παραλήφθηκε')).toBeNull()
        expect(screen.getByText('Έγινε αποδοχή')).toBeInTheDocument()
      })

      it('shows no Change status menu on an accepted delivery whose courierId is empty, but keeps Cancel delivery', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, status: EnumDeliveryStatus.ACCEPTED, matchedCourierId: null, courierId: '' },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        expect(screen.queryByText('Change status')).toBeNull()
        expect(screen.queryByText(/^Dispatched$/)).toBeNull()
        expect(screen.queryByText(/^Picked up$/)).toBeNull()
        expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
      })

      it('offers Dispatched and Picked up once a rider holds the delivery', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, status: EnumDeliveryStatus.ACCEPTED, courierId: 'c1' },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        fireEvent.click(screen.getByText('Change status'))
        expect(screen.getByText(/^Dispatched$/)).toBeInTheDocument()
        expect(screen.getByText(/^Picked up$/)).toBeInTheDocument()
      })

      it("words the server's ADMIN_STEP_NEEDS_RIDER refusal in English and Greek, not the raw message", async () => {
        mockSubmitDeliveryEvent.mockReturnValue({
          unwrap: () =>
            Promise.reject({
              statusCode: 400,
              code: 'ADMIN_STEP_NEEDS_RIDER',
              message: 'Raw server sentence that must not override the translation',
            }),
        })

        const { unmount } = render(
          <>
            <Toaster />
            <DeliveryDetails deliveryId="d100" />
          </>
        )
        fireEvent.click(screen.getByText('Change status'))
        fireEvent.click(screen.getByText(/Picked up/i))
        sayYes()
        expect(
          await screen.findByText('This step needs a rider on the delivery. Give it to a rider first.')
        ).toBeInTheDocument()
        expect(screen.queryByText('Raw server sentence that must not override the translation')).toBeNull()
        unmount()

        render(
          <I18nextProvider i18n={createI18n('el')}>
            <Toaster />
            <DeliveryDetails deliveryId="d100" />
          </I18nextProvider>
        )
        fireEvent.click(screen.getByText('Αλλαγή κατάστασης'))
        fireEvent.click(screen.getByText('Παραλήφθηκε'))
        sayYes('Αλλαγή κατάστασης')
        expect(
          await screen.findByText(
            'Αυτό το βήμα χρειάζεται διανομέα στην παραγγελία. Δώστε την πρώτα σε έναν διανομέα.'
          )
        ).toBeInTheDocument()
      })
    })

    it('never lists CANCELED in the Change status menu, even when CANCELED is allowed by state machine (spec 0015, AC-5)', () => {
      // In DISPATCHED status, STATE_MACHINE permits CANCELED, but CANCELED is routed to its own dedicated dialog
      mockUseGetDeliveryQuery.mockReturnValue({ data: sampleEurDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      // Open Change status menu
      fireEvent.click(screen.getByText('Change status'))

      // CANCELED must NOT be an option in the menu
      expect(screen.queryByText(/^Canceled$/i)).toBeNull()
      // Other events like PICKED_UP remain in the menu
      expect(screen.getByText(/Picked up/i)).toBeInTheDocument()
    })

    it('does not show "On the way" in Change status menu for a PICKED_UP delivery, and still shows remaining steps (Pin 4, row 176)', () => {
      // 1. For a PICKED_UP delivery, Change status menu does not offer "On the way"
      const pickedUpDelivery = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.PICKED_UP,
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: pickedUpDelivery, isLoading: false })

      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)

      const changeStatusBtn = screen.queryByText('Change status')
      expect(changeStatusBtn).toBeNull()
      expect(screen.queryByText(/On the way/i)).toBeNull()

      // 2. For a DISPATCHED delivery, Change status menu still shows the steps that remain
      mockUseGetDeliveryQuery.mockReturnValue({ data: sampleEurDelivery, isLoading: false })
      rerender(<DeliveryDetails deliveryId="d100" />)

      const dispatchedMenuBtn = screen.getByText('Change status')
      fireEvent.click(dispatchedMenuBtn)

      // Remaining step is shown
      expect(screen.getByText(/Picked up/i)).toBeInTheDocument()
      // Removed step is not shown
      expect(screen.queryByText(/Arrived at pickup location/i)).toBeNull()
    })

    it('shows Cancel delivery button exactly when adminEventsForStatus allows CANCELED (spec 0015, AC-5)', () => {
      // 1. Allowed statuses: DISPATCHED, ASSIGNING_COURIER, ACCEPTED, PICKED_UP
      const allowedStatuses = [
        EnumDeliveryStatus.ASSIGNING_COURIER,
        EnumDeliveryStatus.ACCEPTED,
        EnumDeliveryStatus.DISPATCHED,
        EnumDeliveryStatus.PICKED_UP,
      ]

      for (const status of allowedStatuses) {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, status },
          isLoading: false,
        })
        const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
        expect(screen.getByRole('button', { name: 'Cancel delivery' })).toBeInTheDocument()
        unmount()
      }

      // 2. Disallowed terminal statuses: DROPPED_OFF, CANCELED, FAILED
      const disallowedStatuses = [
        EnumDeliveryStatus.DROPPED_OFF,
        EnumDeliveryStatus.CANCELED,
        EnumDeliveryStatus.FAILED,
      ]

      for (const status of disallowedStatuses) {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, status },
          isLoading: false,
        })
        const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
        expect(screen.queryByRole('button', { name: 'Cancel delivery' })).toBeNull()
        unmount()
      }
    })

    it('renders CancellationCard when delivery is cancelled, and nothing when not cancelled (spec 0015, AC-13)', () => {
      // When not cancelled (cancelledAt is null)
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleEurDelivery, cancelledAt: null },
        isLoading: false,
      })
      const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByRole('heading', { name: 'Cancellation' })).toBeNull()
      unmount()

      // When cancelled (cancelledAt is set)
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleEurDelivery,
          status: EnumDeliveryStatus.CANCELED,
          cancelledAt: new Date('2026-11-01T10:00:00.000Z'),
          cancelledBy: 'COOP',
          cancelledFromStatus: 'DISPATCHED',
        },
        isLoading: false,
      })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByRole('heading', { name: 'Cancellation' })).toBeInTheDocument()
      expect(screen.getByText('The co-op')).toBeInTheDocument()
    })

    it('renders WaitChargesCard when delivery has wait charges, and nothing when it has none or undefined (spec 0033, AC-10)', () => {
      // When no wait charges (empty list)
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleEurDelivery, waitCharges: [] },
        isLoading: false,
      })
      const { unmount: unmountEmpty } = render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByRole('heading', { name: 'Restaurant delay charges' })).toBeNull()
      unmountEmpty()

      // When waitCharges is undefined
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleEurDelivery, waitCharges: undefined },
        isLoading: false,
      })
      const { unmount: unmountUndef } = render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByRole('heading', { name: 'Restaurant delay charges' })).toBeNull()
      unmountUndef()

      // When wait charges are present
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleEurDelivery,
          waitCharges: [
            {
              amount: 150,
              currencyCode: 'EUR',
              createdAt: '2026-11-09T10:30:00.000Z',
            },
          ],
        },
        isLoading: false,
      })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByRole('heading', { name: 'Restaurant delay charges' })).toBeInTheDocument()
      expect(screen.getByText('€1.50')).toBeInTheDocument()
    })
  })

  describe('DeliveryEventTimeline integration & regression guards (Test Plan C)', () => {
    it('renders the DeliveryEventTimeline component with What happened heading', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('What happened')).toBeInTheDocument()
      expect(screen.getByText('Created')).toBeInTheDocument()
    })

    it('does not contain obsolete receipt card strings (regression guard)', () => {
      const { container } = render(<DeliveryDetails deliveryId="d100" />)

      expect(container.textContent).not.toContain(
        "This panel is this browser's copy of what was submitted and is lost on reload"
      )
      expect(container.textContent).not.toMatch(/adminweb has no endpoint/i)
    })
  })

  describe('Offer details, OfferCard, and Assign courier control (spec 0002, AC-11, AC-2)', () => {
    const fixedNow = new Date('2026-10-26T12:00:00.000Z')

    beforeEach(() => {
      jest.useFakeTimers()
      jest.setSystemTime(fixedNow)
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('renders open offer in status line (with full name) and OfferCard with expiry time', () => {
      const offeredDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c1',
        matchedCourierName: 'Testing Courier',
        offeredAt: new Date(fixedNow.getTime() - 20_000), // 20s ago
        offerExpiresAt: new Date(fixedNow.getTime() + 40_000), // 40s in future
        waitingForCourierSince: null,
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: offeredDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      // The Rider card names them in full and says how long ago (spec 0100, AC-11)
      expect(within(screen.getByTestId('rider-card')).getByText('Testing Courier')).toBeInTheDocument()
      expect(screen.getByText(/under 1 min ago/)).toBeInTheDocument()

      // OfferCard is rendered via DetailList
      expect(screen.getByText('Offered to')).toBeInTheDocument()
      expect(screen.getAllByText('Testing Courier').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('Offered at')).toBeInTheDocument()
      expect(screen.getByText('Offer ends')).toBeInTheDocument()
    })

    it('renders "Not on its own" in OfferCard when offerExpiresAt is null (expiry off or admin offer)', () => {
      const untimedOfferDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c1',
        matchedCourierName: 'Testing Courier',
        offeredAt: new Date(fixedNow.getTime() - 20_000),
        offerExpiresAt: null,
        waitingForCourierSince: null,
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: untimedOfferDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(
        screen.getByText('Not on its own: offer expiry is off, or an admin made this offer')
      ).toBeInTheDocument()
    })

    it('renders waiting state when no courier available: status line and OfferCard', () => {
      const waitingDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: null,
        matchedCourierName: null,
        offeredAt: null,
        offerExpiresAt: null,
        waitingForCourierSince: new Date(fixedNow.getTime() - 240_000), // 4 min ago
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: waitingDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('No rider free since')).toBeInTheDocument()
      expect(screen.getByText('Waiting')).toBeInTheDocument()
      expect(screen.getByText('4 min')).toBeInTheDocument()
    })

    it('renders "Looking for a rider" and no OfferCard when ASSIGNING_COURIER has no offer or wait time yet', () => {
      const lookingDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: null,
        matchedCourierName: null,
        offeredAt: null,
        offerExpiresAt: null,
        waitingForCourierSince: null,
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: lookingDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText(/Looking for a rider/i)).toBeInTheDocument()
      expect(screen.queryByText('Offered to')).toBeNull()
      expect(screen.queryByText('No rider free since')).toBeNull()
    })

    it('renders no OfferCard when delivery is DISPATCHED or ACCEPTED', () => {
      mockUseGetDeliveryQuery.mockReturnValue({ data: sampleEurDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.queryByText('Offered to')).toBeNull()
      expect(screen.queryByText('No rider free since')).toBeNull()
    })

    it('passes courierNameById to DeliveryEventTimeline to resolve rider names for OFFERED/OFFER_EXPIRED', () => {
      const offeredDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c-rider-1',
        matchedCourierName: 'Eleni Dimitriou',
        offeredAt: fixedNow,
        offerExpiresAt: null,
        waitingForCourierSince: null,
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: offeredDelivery, isLoading: false })
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [{ id: 'c-rider-1', firstName: 'Eleni', lastName: 'Dimitriou' }],
        isLoading: false,
      })
      // `currentData` is what the timeline reads; RTK Query gives both.
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [
          {
            id: 'ev-offered',
            type: 'OFFERED',
            actor: 'SYSTEM',
            eventSource: 'OPENCOURIER',
            oldStatus: 'ASSIGNING_COURIER',
            newStatus: 'ASSIGNING_COURIER',
            transitionSuccessful: true,
            message: 'Delivery offered to courier',
            createdAt: fixedNow,
            courierId: 'c-rider-1',
          },
        ],
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(within(screen.getByTestId('rider-card')).getByRole('heading', { name: 'Rider' })).toBeInTheDocument()
      expect(within(screen.getByTestId('delivery-event-row')).getByText('Eleni Dimitriou')).toBeInTheDocument()
    })

    it('refreshes delivery query every 30 seconds via pollingInterval (spec 0002, AC-11)', () => {
      mockUseGetDeliveryQuery.mockReturnValue({ data: sampleEurDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(mockUseGetDeliveryQuery).toHaveBeenCalledWith(
        { id: 'd100' },
        expect.objectContaining({ pollingInterval: 30_000 })
      )
    })

    it('stops polling (pollingInterval: 0) when the tab is hidden / in background (F6, decision 61.52)', () => {
      const visibilitySpy = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      mockUseGetDeliveryQuery.mockReturnValue({ data: sampleEurDelivery, isLoading: false })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(mockUseGetDeliveryQuery).toHaveBeenCalledWith(
        { id: 'd100' },
        expect.objectContaining({ pollingInterval: 0 })
      )

      visibilitySpy.mockRestore()
    })

    it('shows offer line and "Assign courier" control only when isLookingForRider (ASSIGNING_COURIER and no courierId - F2)', () => {
      // Case A: ASSIGNING_COURIER with courierId already set (rider accepted)
      const assigningWithAcceptedCourier: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: 'courier-accepted-99',
        matchedCourierId: 'courier-matched-77',
        matchedCourierName: 'Testing Courier',
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({
        data: assigningWithAcceptedCourier,
        isLoading: false,
      })

      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)

      // Since courierId is set, isLookingForRider is false: no offer summary and no Assign courier button
      expect(screen.queryByText(/Offer:/i)).toBeNull()
      expect(screen.queryByText(/looking for a rider/i)).toBeNull()
      expect(screen.queryByRole('button', { name: /Assign courier/i })).toBeNull()

      // Case B: ASSIGNING_COURIER with no courierId (looking for rider)
      const assigningLookingForRider: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'courier-matched-77',
        matchedCourierName: 'Testing Courier',
        offeredAt: new Date(fixedNow.getTime() - 20_000),
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({
        data: assigningLookingForRider,
        isLoading: false,
      })

      rerender(<DeliveryDetails deliveryId="d100" />)

      // Both the offer's facts and the assign control are rendered
      expect(screen.getByText('Offered to').nextElementSibling?.textContent).toBe('Testing Courier')
      expect(screen.getByText('Offered at').nextElementSibling?.textContent).toMatch(/under 1 min ago/)
      expect(screen.getByRole('button', { name: /Assign courier/i })).toBeInTheDocument()
    })

    it('Offer card label: 10 s past the deadline reads "Offer ends", 40 s past reads "Overdue since" (F7, decision 61.53)', () => {
      // fixedNow is 2026-10-26T12:00:00.000Z. Grace is 33 s.
      // Case 1: 10 s past the deadline (offerExpiresAt = 11:59:50.000Z).
      const tenSecPastDeadlineDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c1',
        matchedCourierName: 'Testing Courier',
        offeredAt: new Date(fixedNow.getTime() - 70_000),
        offerExpiresAt: new Date(fixedNow.getTime() - 10_000), // 10 s past deadline
        waitingForCourierSince: null,
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: tenSecPastDeadlineDelivery, isLoading: false })
      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('Offer ends')).toBeInTheDocument()
      expect(screen.queryByText('Overdue since')).toBeNull()

      // Case 2: 40 s past the deadline (offerExpiresAt = 11:59:20.000Z).
      const fortySecPastDeadlineDelivery: DeliveryAdminDto = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c1',
        matchedCourierName: 'Testing Courier',
        offeredAt: new Date(fixedNow.getTime() - 100_000),
        offerExpiresAt: new Date(fixedNow.getTime() - 40_000), // 40 s past deadline
        waitingForCourierSince: null,
      } as any

      mockUseGetDeliveryQuery.mockReturnValue({ data: fortySecPastDeadlineDelivery, isLoading: false })
      rerender(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('Overdue since')).toBeInTheDocument()
      expect(screen.queryByText('Offer ends')).toBeNull()
    })
  })

  describe('Comprehensive field preservation in Pickup, Drop off, Order, and Technical details (AC-3)', () => {
    it('renders every field in Pickup facts card', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      const pickupCard = screen.getByText('Pickup', { selector: 'h2' }).closest('.bg-card')
      expect(pickupCard).not.toBeNull()
      const scope = within(pickupCard as HTMLElement)

      expect(scope.getByText('Business').nextElementSibling?.textContent).toBe('Volos Kitchen Ltd')
      expect(scope.getByText('Name').nextElementSibling?.textContent).toBe('Volos Kitchen')
      expect(scope.getByText('Phone').nextElementSibling?.textContent).toBe('+302421000000')
      expect(scope.getByText('Ready time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(scope.queryByText('Ready')).toBeNull()
      expect(scope.getByText('Deadline').nextElementSibling?.textContent).toBe('30/07/2026, 13:30')
      expect(scope.getByText('Notes').nextElementSibling?.textContent).toBe('Use back entrance for pickup')
      expect(scope.getByText('Verification').nextElementSibling?.textContent).toBe('{"type":"PIN","code":"1234"}')
    })

    it('renders every field in Drop off facts card', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      const dropoffCard = screen.getByText('Drop off', { selector: 'h2' }).closest('.bg-card')
      expect(dropoffCard).not.toBeNull()
      const scope = within(dropoffCard as HTMLElement)

      // Row 285: this card is where the page names the customer, so its labels say whose name and phone they are.
      expect(scope.getByText('Customer').nextElementSibling?.textContent).toBe('Giannis S.')
      expect(scope.queryByText('Name')).toBeNull()
      expect(scope.getByText('Business').nextElementSibling?.textContent).toBe('Acme Corp Office')
      expect(scope.getByText('Customer phone').nextElementSibling?.textContent).toBe('+306911111111')
      expect(scope.queryByText('Phone')).toBeNull()
      expect(scope.getByText('Estimated delivery').nextElementSibling?.textContent).toBe('30/07/2026, 13:20')
      expect(scope.getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      expect(scope.queryByText('ETA')).toBeNull()
      expect(scope.queryByText('Ready')).toBeNull()
      expect(scope.getByText('Deadline').nextElementSibling?.textContent).toBe('30/07/2026, 13:45')
      expect(scope.getByText('Notes').nextElementSibling?.textContent).toBe('Ring bell #4')
      expect(scope.getByText('Seller notes').nextElementSibling?.textContent).toBe('Handle with care: hot soup')
      expect(scope.getByText('Verification').nextElementSibling?.textContent).toBe('SIGNATURE')
      // Row 255: the door action in words; a code the backend has no such value for (this fixture's) stays as it came.
      expect(scope.getByText('When delivered').nextElementSibling?.textContent).toBe('Leave it at the door')
      expect(scope.getByText('When undeliverable').nextElementSibling?.textContent).toBe('RETURN_TO_STORE')
      expect(scope.getByText('Undeliverable reason').nextElementSibling?.textContent).toBe('CUSTOMER_UNAVAILABLE')
    })

    // Row 99 (spec 0016): floor and doorbell are their own rows, not only inside the composed note.
    describe('Floor and Doorbell rows in the Drop off card (row 99)', () => {
      function dropoffScope() {
        const dropoffCard = screen.getByText('Drop off', { selector: 'h2' }).closest('.bg-card')
        expect(dropoffCard).not.toBeNull()
        return within(dropoffCard as HTMLElement)
      }

      it("shows the delivery's floor and doorbell as their own rows", () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, dropoffFloor: '3rd', dropoffDoorbell: 'Dimas' },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const scope = dropoffScope()
        expect(scope.getByText('Floor').tagName).toBe('DT')
        expect(scope.getByText('Floor').nextElementSibling?.textContent).toBe('3rd')
        expect(scope.getByText('Doorbell').tagName).toBe('DT')
        expect(scope.getByText('Doorbell').nextElementSibling?.textContent).toBe('Dimas')
      })

      it('shows "—" for floor and doorbell when they are null', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, dropoffFloor: null, dropoffDoorbell: null },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const scope = dropoffScope()
        expect(scope.getByText('Floor').nextElementSibling?.textContent).toBe('—')
        expect(scope.getByText('Doorbell').nextElementSibling?.textContent).toBe('—')
      })

      it('shows "—" for floor and doorbell when they are empty text', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, dropoffFloor: '', dropoffDoorbell: '' },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const scope = dropoffScope()
        expect(scope.getByText('Floor').nextElementSibling?.textContent).toBe('—')
        expect(scope.getByText('Doorbell').nextElementSibling?.textContent).toBe('—')
      })

      it('shows "—" for floor and doorbell when the delivery lacks them (an older backend)', () => {
        // sampleEurDelivery has neither field.
        render(<DeliveryDetails deliveryId="d100" />)

        const scope = dropoffScope()
        expect(scope.getByText('Floor').nextElementSibling?.textContent).toBe('—')
        expect(scope.getByText('Doorbell').nextElementSibling?.textContent).toBe('—')
      })

      it('keeps the composed note as it was beside the new rows', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, dropoffFloor: '3rd', dropoffDoorbell: 'Dimas' },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        expect(dropoffScope().getByText('Notes').nextElementSibling?.textContent).toBe('Ring bell #4')
      })
    })

    // Row 235 (adminweb half): a note keeps its line breaks on the delivery page. dropoffNotes is stored as admin's
    // "Floor: · Doorbell:" line, a line break, then the restaurant's note (request-web's composeAdminNote); before
    // this row the page drew it as one run on line. JSDOM applies no CSS, so the value's class is what is checked.
    describe('Notes keep their line breaks (row 235)', () => {
      const STORED_NOTE = 'Floor: 2 · Doorbell: Papadopoulou\nRing twice, the stairs are on the left'
      const SELLER_NOTE = 'Hot soup, keep upright\nCutlery in the side pocket'

      function cardScope(title: string) {
        const card = screen.getByText(title, { selector: 'h2' }).closest('.bg-card')
        expect(card).not.toBeNull()
        return within(card as HTMLElement)
      }

      beforeEach(() => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: {
            ...sampleEurDelivery,
            dropoffFloor: '2',
            dropoffDoorbell: 'Papadopoulou',
            dropoffNotes: STORED_NOTE,
            dropoffSellerNotes: SELLER_NOTE,
            customerNotes: ['Leave at the door', 'Call on arrival'],
          },
          isLoading: false,
        })
      })

      it('shows the drop off Notes on two lines in English', () => {
        render(<DeliveryDetails deliveryId="d100" />)

        const notes = cardScope('Drop off').getByText('Notes').nextElementSibling as HTMLElement
        expect(notes.tagName).toBe('DD')
        expect(notes.textContent).toBe(STORED_NOTE)
        expect(notes.classList.contains('whitespace-pre-line')).toBe(true)
      })

      it('shows the Seller notes (the restaurant typed them with Enter) on two lines in English', () => {
        render(<DeliveryDetails deliveryId="d100" />)

        const seller = cardScope('Drop off').getByText('Seller notes').nextElementSibling as HTMLElement
        expect(seller.textContent).toBe(SELLER_NOTE)
        expect(seller.classList.contains('whitespace-pre-line')).toBe(true)
      })

      it("shows each customer note on its own line in the Order card", () => {
        render(<DeliveryDetails deliveryId="d100" />)

        const customer = cardScope('Order').getByText('Customer notes').nextElementSibling as HTMLElement
        expect(customer.textContent).toBe('Leave at the door\nCall on arrival')
        expect(customer.classList.contains('whitespace-pre-line')).toBe(true)
      })

      it('shows the same notes on two lines in Greek', () => {
        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryDetails deliveryId="d100" />
          </I18nextProvider>
        )

        const dropoff = cardScope('Παράδοση')
        const notes = dropoff.getByText('Σημειώσεις').nextElementSibling as HTMLElement
        expect(notes.textContent).toBe(STORED_NOTE)
        expect(notes.classList.contains('whitespace-pre-line')).toBe(true)

        const seller = dropoff.getByText('Σημειώσεις καταστήματος').nextElementSibling as HTMLElement
        expect(seller.textContent).toBe(SELLER_NOTE)
        expect(seller.classList.contains('whitespace-pre-line')).toBe(true)

        const customer = cardScope('Παραγγελία').getByText('Σημειώσεις πελάτη').nextElementSibling as HTMLElement
        expect(customer.textContent).toBe('Leave at the door\nCall on arrival')
        expect(customer.classList.contains('whitespace-pre-line')).toBe(true)
      })
    })

    // Spec 0043 (AC-8): Box size line in the Order facts card.
    describe('Box size line (spec 0043, AC-8)', () => {
      it('renders "Medium, 50 units" when size is explicit and units are set', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: {
            ...sampleEurDelivery,
            boxSize: 'MEDIUM',
            boxUnits: 50,
            boxSizeAssumed: false,
          },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const orderCard = screen.getByText('Order', { selector: 'h2' }).closest('.bg-card')
        const scope = within(orderCard as HTMLElement)
        expect(scope.getByText('Box size').nextElementSibling?.textContent).toBe('Medium, 50 units')
      })

      it('renders "Medium, 50 units, assumed" when boxSizeAssumed is true', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: {
            ...sampleEurDelivery,
            boxSize: 'MEDIUM',
            boxUnits: 50,
            boxSizeAssumed: true,
          },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const orderCard = screen.getByText('Order', { selector: 'h2' }).closest('.bg-card')
        const scope = within(orderCard as HTMLElement)
        expect(scope.getByText('Box size').nextElementSibling?.textContent).toBe('Medium, 50 units, assumed')
      })

      it('renders em dash when delivery has no boxSize', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: sampleEurDelivery,
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const orderCard = screen.getByText('Order', { selector: 'h2' }).closest('.bg-card')
        const scope = within(orderCard as HTMLElement)
        expect(scope.getByText('Box size').nextElementSibling?.textContent).toBe('—')
      })
    })

    // Spec 0046 (row 10, AC-6, cross check 5): the leg label and the order's legs on the delivery page.
    // Tests by a Fable subagent standing in for agy (decision R.25).
    describe('Multi leg orders (spec 0046, AC-6)', () => {
      const orderCardScope = () =>
        within(screen.getByText('Order', { selector: 'h2' }).closest('.bg-card') as HTMLElement)
      const legOne = { id: 'd100', legNumber: 1, status: 'DISPATCHED', courierId: 'c1', courierName: 'Ana Papadopoulou' }
      const legTwo = { id: 'd200-leg-222222', legNumber: 2, status: 'ASSIGNING_COURIER', courierId: null, courierName: null }

      it('the Order card says "Leg 1 of 2" on a leg', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, legNumber: 1, legCount: 2, orderLegs: [legOne, legTwo], missingLegNumbers: [] },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        expect(orderCardScope().getByText('Leg').nextElementSibling?.textContent).toBe('Leg 1 of 2')
      })

      it('lists the sibling legs with their status and rider, linking to the other leg', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, legNumber: 1, legCount: 2, orderLegs: [legOne, legTwo], missingLegNumbers: [] },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        const card = within(screen.getByTestId('order-legs'))
        expect(card.getByText('Order in 2 legs')).toBeInTheDocument()
        const rows = card.getAllByRole('listitem') as [HTMLElement, HTMLElement]
        expect(rows).toHaveLength(2)
        expect(rows[0]).toHaveTextContent('Leg 1 of 2')
        expect(rows[0]).toHaveTextContent('Ana Papadopoulou')
        expect(rows[0]).toHaveTextContent('This delivery')
        expect(rows[0].querySelector('[data-status="DISPATCHED"]')).not.toBeNull()
        expect(rows[1]).toHaveTextContent('Leg 2 of 2')
        expect(rows[1]).toHaveTextContent('No rider yet')
        expect(rows[1].querySelector('[data-status="ASSIGNING_COURIER"]')).not.toBeNull()
        expect(within(rows[1]).getByRole('link')).toHaveAttribute('href', '/deliveries/d200-leg-222222')
        expect(card.queryByText(/never (sent|created)/)).not.toBeInTheDocument()
      })

      it('cross check 5: a 3 leg order with only leg 1 says legs 2 and 3 were never created', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, legNumber: 1, legCount: 3, orderLegs: [legOne], missingLegNumbers: [2, 3] },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        expect(
          within(screen.getByTestId('order-legs')).getByText('Leg 2 of 3, Leg 3 of 3 were never created.')
        ).toBeInTheDocument()
      })

      it('a single delivery shows "—" for Leg and no legs card', () => {
        mockUseGetDeliveryQuery.mockReturnValue({
          data: { ...sampleEurDelivery, legNumber: null, legCount: null, orderLegs: [], missingLegNumbers: [] },
          isLoading: false,
        })

        render(<DeliveryDetails deliveryId="d100" />)

        expect(orderCardScope().getByText('Leg').nextElementSibling?.textContent).toBe('—')
        expect(screen.queryByTestId('order-legs')).not.toBeInTheDocument()
      })

      it('an older backend that sends no leg fields shows no legs card and does not break the page', () => {
        // sampleEurDelivery has none of the four fields.
        render(<DeliveryDetails deliveryId="d100" />)

        expect(screen.queryByTestId('order-legs')).not.toBeInTheDocument()
        expect(orderCardScope().getByText('Order reference').nextElementSibling?.textContent).toBe('ORD-EUR-1')
      })
    })

    it('renders every field in Order facts card and order items list', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      const orderCard = screen.getByText('Order', { selector: 'h2' }).closest('.bg-card')
      expect(orderCard).not.toBeNull()
      const scope = within(orderCard as HTMLElement)

      expect(scope.getByText('Order reference').nextElementSibling?.textContent).toBe('ORD-EUR-1')
      // Row 285: the Drop off card names the customer; the same two lines here would say it twice.
      expect(scope.queryByText('Customer')).toBeNull()
      expect(scope.queryByText('Customer phone')).toBeNull()
      expect(scope.getByText('Order total').nextElementSibling?.textContent).toBe('€112.04')
      expect(scope.getByText('Tips').nextElementSibling?.textContent).toBe('€1.00')
      expect(scope.getByText('Customer notes').nextElementSibling?.textContent).toBe(
        'Please do not ring bell if baby is sleeping'
      )
      expect(scope.getByText('Delivery types').nextElementSibling?.textContent).toBe('STANDARD')
      expect(scope.getByText('Pickup types').nextElementSibling?.textContent).toBe('STORE')
      expect(scope.getByText('Drop off signature required').nextElementSibling?.textContent).toBe('No')
      expect(scope.getByText('ID check required').nextElementSibling?.textContent).toBe('No')

      // Order items section
      expect(scope.getByText('Order items')).toBeInTheDocument()
      expect(scope.getByText(/Greek Salad × 2 \(Large\)/)).toBeInTheDocument()
    })

    it('renders OfferReasonsCard from the delivery offerReasons (spec 0044, AC-8)', () => {
      const deliveryWithReasons: DeliveryAdminDto = {
        ...sampleEurDelivery,
        offerReasons: [
          {
            id: 'reason-fairness-1',
            deliveryEventId: 'evt-offered-1',
            courierId: 'c1',
            strategy: 'FAIRNESS',
            weights: { roadTime: 50, earnings: 30, waiting: 20 },
            values: {
              roadSeconds: 245,
              roadEstimated: false,
              centsPerHour: 840,
              earningsAssumed: false,
              earningsEqual: false,
              waitingSeconds: 900,
            },
            score: 0.123,
            candidateCount: 5,
            ridersInRange: 8,
            candidates: [
              {
                courierId: 'c1',
                roadSeconds: 245,
                centsPerHour: 840,
                waitingSeconds: 900,
                score: 0.123,
              },
            ],
            kind: 'SINGLE',
            createdAt: '2026-11-20T10:00:00.000Z',
          },
        ],
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: deliveryWithReasons,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(screen.getByText('Why each offer went to its rider')).toBeInTheDocument()
      expect(screen.getByText(/Fairness \(co-op weights\)/)).toBeInTheDocument()
      expect(screen.getByText(/Road time 4 min 05 s/)).toBeInTheDocument()
      expect(screen.getByText(/Pay per hour today €8.40 per hour/)).toBeInTheDocument()
      expect(screen.getByText(/Waiting since the last job, or since going Online 15 min 00 s/)).toBeInTheDocument()
      expect(screen.getByText(/Matching cost 0.123, lowest of 5 compared \(8 in range\)/)).toBeInTheDocument()
    })

    it('renders all IDs in Technical details accordion once opened', () => {
      render(<DeliveryDetails deliveryId="d100" />)

      const techAccordion = screen.getByText('Technical details')
      expect(techAccordion).toBeInTheDocument()

      // Click to open the accordion (closed by default)
      fireEvent.click(techAccordion)

      // The Accordion content is rendered once opened
      expect(screen.getByText('Delivery ID').nextElementSibling?.textContent).toBe('d100')
      expect(screen.getByText('Delivery quote ID').nextElementSibling?.textContent).toBe('q-100')
      expect(screen.getByText('Partner ID').nextElementSibling?.textContent).toBe('partner-1')
      expect(screen.getByText('Courier ID').nextElementSibling?.textContent).toBe('c1')
      expect(screen.getByText('Matched courier ID').nextElementSibling?.textContent).toBe('courier-matched-77')
      expect(screen.getByText('Pickup location ID').nextElementSibling?.textContent).toBe('loc-p1')
      expect(screen.getByText('Drop off location ID').nextElementSibling?.textContent).toBe('loc-d1')
      expect(screen.getByText('External ID').nextElementSibling?.textContent).toBe('ext-order-101')
      expect(screen.getByText('External store ID').nextElementSibling?.textContent).toBe('ext-store-55')
      expect(screen.getByText('Idempotency key').nextElementSibling?.textContent).toBe('idemp-key-abc-123')
    })

    it('renders StackedOrderCard when offerGroupId is set, and omits it when null (spec 0048, AC-12)', () => {
      const stackedDelivery = {
        ...sampleEurDelivery,
        offerGroupId: 'og-123456',
        stackStops: [
          { deliveryId: 'd100', stop: 'PICKUP' },
          { deliveryId: 'd200', stop: 'PICKUP' },
        ],
        offerReasons: [
          {
            id: 'r-stack-1',
            deliveryEventId: 'evt-stack-1',
            courierId: 'c1',
            strategy: 'FAIRNESS',
            weights: null,
            values: { partnerDeliveryId: 'd200' },
            score: null,
            candidateCount: 1,
            ridersInRange: 1,
            candidates: null,
            kind: 'STACK',
            createdAt: '2026-11-22T10:00:00.000Z',
          },
        ],
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: stackedDelivery,
        currentData: stackedDelivery,
        isLoading: false,
      })

      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByTestId('stacked-order')).toBeInTheDocument()
      expect(screen.getByText('Two orders together')).toBeInTheDocument()

      const singleDelivery = {
        ...sampleEurDelivery,
        offerGroupId: null,
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: singleDelivery,
        currentData: singleDelivery,
        isLoading: false,
      })
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByTestId('stacked-order')).toBeNull()
    })

    it('renders StackedOrderCard with "One more order added" for a job joined by an add on (spec 0048, row 81, AC-12)', () => {
      const joinedJobDelivery = {
        ...sampleEurDelivery,
        offerGroupId: 'og-joined-123',
        stackStops: [
          { deliveryId: 'd100', stop: 'PICKUP' },
          { deliveryId: 'd200', stop: 'PICKUP' },
        ],
        offerReasons: [],
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: joinedJobDelivery,
        currentData: joinedJobDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByTestId('stacked-order')).toBeInTheDocument()
      expect(screen.getByText('One more order added')).toBeInTheDocument()
      expect(screen.getByText(/Offered alone\. Later another order/)).toBeInTheDocument()
    })

    it('renders StackedOrderCard for an open add on when addOn is true without offerGroupId (spec 0048, row 81, AC-12)', () => {
      const addOnDelivery = {
        ...sampleEurDelivery,
        offerGroupId: null,
        addOn: true,
        addOnExtraKm: 1.5,
        addOnExtraMinutes: 5,
        stackStops: [
          { deliveryId: 'd100', stop: 'PICKUP' },
          { deliveryId: 'd200', stop: 'PICKUP' },
        ],
        offerReasons: [
          {
            id: 'r-addon',
            deliveryEventId: 'evt-1',
            courierId: 'c1',
            strategy: 'FAIRNESS',
            weights: null,
            values: { currentDeliveryId: 'd200' },
            score: null,
            candidateCount: 1,
            ridersInRange: 1,
            candidates: null,
            kind: 'ADD_ON',
            createdAt: '2026-11-22T10:00:00.000Z',
          },
        ],
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: addOnDelivery,
        currentData: addOnDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByTestId('stacked-order')).toBeInTheDocument()
      expect(screen.getByText('One more order on the way')).toBeInTheDocument()
      expect(screen.getByText(/adding \+1\.5 km, \+5 min/)).toBeInTheDocument()
    })

    it('passes addOn to StackedOrderCard so an open add-on with no offer reasons renders "One more order on the way" (spec 0048, row 81, agy review)', () => {
      // When an add-on offer is open but offerReasons has not loaded or is empty,
      // passing addOn={delivery.addOn} ensures it is rendered as "One more order on the way".
      const openAddOnWithoutReasons = {
        ...sampleEurDelivery,
        offerGroupId: null,
        addOn: true,
        addOnExtraKm: 1.2,
        addOnExtraMinutes: 4,
        stackStops: [
          { deliveryId: 'd100', stop: 'PICKUP' },
          { deliveryId: 'd200', stop: 'PICKUP' },
        ],
        offerReasons: [],
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: openAddOnWithoutReasons,
        currentData: openAddOnWithoutReasons,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByTestId('stacked-order')).toBeInTheDocument()
      expect(screen.getByText('One more order on the way')).toBeInTheDocument()
      expect(screen.queryByText('One more order added')).toBeNull()
      expect(screen.getByText(/adding \+1\.2 km, \+4 min/)).toBeInTheDocument()
    })
  })

  describe('Mark delivered for the rider button visibility (spec 0055, AC-9)', () => {
    it.each([
      EnumDeliveryStatus.PICKED_UP,
      EnumDeliveryStatus.ON_THE_WAY,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
    ])('shows "Mark delivered for the rider" when delivery status is %s', (status) => {
      const pickedUpDelivery = { ...sampleEurDelivery, status }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: pickedUpDelivery,
        currentData: pickedUpDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByRole('button', { name: 'Mark delivered for the rider' })).toBeInTheDocument()
    })

    it.each([
      EnumDeliveryStatus.CREATED,
      EnumDeliveryStatus.ASSIGNING_COURIER,
      EnumDeliveryStatus.ACCEPTED,
      EnumDeliveryStatus.DISPATCHED,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
      EnumDeliveryStatus.DROPPED_OFF,
      EnumDeliveryStatus.CANCELED,
      EnumDeliveryStatus.FAILED,
    ])('does not show "Mark delivered for the rider" when delivery status is %s', (status) => {
      const otherDelivery = { ...sampleEurDelivery, status }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: otherDelivery,
        currentData: otherDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByRole('button', { name: 'Mark delivered for the rider' })).toBeNull()
    })
  })

  describe('Withdraw offer button visibility (spec 0058, AC-9)', () => {
    it('shows "Withdraw offer" beside the offer summary when an offer is open', () => {
      const offeredDelivery = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c-offered-1',
        matchedCourierName: 'Ana Papadopoulou',
        offeredAt: new Date('2026-12-01T10:05:00Z'),
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: offeredDelivery,
        currentData: offeredDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()
    })

    it('hides "Withdraw offer" when waiting for a rider with no open offer', () => {
      const waitingDelivery = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: null,
        offeredAt: null,
        waitingForCourierSince: new Date('2026-12-01T10:05:00Z'),
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: waitingDelivery,
        currentData: waitingDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByRole('button', { name: 'Withdraw offer' })).toBeNull()
    })

    it('hides "Withdraw offer" once a rider has accepted the delivery', () => {
      const acceptedDelivery = {
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ACCEPTED,
        courierId: 'c-offered-1',
        matchedCourierId: 'c-offered-1',
      }
      mockUseGetDeliveryQuery.mockReturnValue({
        data: acceptedDelivery,
        currentData: acceptedDelivery,
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByRole('button', { name: 'Withdraw offer' })).toBeNull()
    })
  })

  describe('Order time labels and progression (row 242)', () => {
    const pickupScope = () =>
      within(screen.getByText('Pickup', { selector: 'h2' }).closest('.bg-card') as HTMLElement)
    const dropoffScope = () =>
      within(screen.getByText('Drop off', { selector: 'h2' }).closest('.bg-card') as HTMLElement)
    const greekPickupScope = () =>
      within(screen.getByText('Παραλαβή', { selector: 'h2' }).closest('.bg-card') as HTMLElement)
    const greekDropoffScope = () =>
      within(screen.getByText('Παράδοση', { selector: 'h2' }).closest('.bg-card') as HTMLElement)

    const makeTimelineEvent = (
      id: string,
      newStatus: string | null,
      transitionSuccessful = true
    ) => ({
      id,
      type: newStatus ?? 'PICKED_UP',
      actor: 'COURIER',
      eventSource: 'COURIER_APP',
      oldStatus: null,
      newStatus,
      transitionSuccessful,
      message: null,
      createdAt: new Date('2026-07-30T10:05:00Z'),
    })

    const setDeliveryAndEvents = (
      deliveryOverrides: Partial<Omit<DeliveryAdminDto, 'status'>> & {
        status?: DeliveryAdminDto['status'] | EnumDeliveryStatus
      },
      eventsResponse: {
        currentData?: any[] | undefined
        data?: any[] | undefined
        isLoading?: boolean
        isError?: boolean
      }
    ) => {
      const delivery = { ...sampleEurDelivery, ...deliveryOverrides } as DeliveryAdminDto
      mockUseGetDeliveryQuery.mockReturnValue({
        data: delivery,
        currentData: delivery,
        isLoading: false,
        isError: false,
      })
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        data: 'data' in eventsResponse ? eventsResponse.data : eventsResponse.currentData,
        currentData: eventsResponse.currentData,
        isLoading: eventsResponse.isLoading ?? false,
        isError: eventsResponse.isError ?? false,
      })
    }

    it('labels a delivered (DROPPED_OFF) order as "Picked up" and "Delivered" with no "Ready" line, even without events', () => {
      // Events are empty so this proves DROPPED_OFF settles both labels from status alone.
      setDeliveryAndEvents(
        { status: EnumDeliveryStatus.DROPPED_OFF },
        { currentData: [], isLoading: false, isError: false }
      )

      render(<DeliveryDetails deliveryId="d100" />)

      const pickup = pickupScope()
      const dropoff = dropoffScope()
      expect(pickup.getByText('Picked up').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(pickup.queryByText('Ready')).toBeNull()
      expect(pickup.queryByText('Ready time asked')).toBeNull()
      expect(pickup.queryByText('Delivered')).toBeNull()

      expect(dropoff.getByText('Delivered').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      // Row 242 rulings (run9.51): the estimate is hidden once the delivery has ended.
      expect(dropoff.queryByText('Estimated delivery')).toBeNull()
      expect(dropoff.queryByText('Ready')).toBeNull()
      expect(dropoff.queryByText('Drop off time asked')).toBeNull()
      expect(dropoff.queryByText('ETA')).toBeNull()
    })

    it.each([
      EnumDeliveryStatus.PICKED_UP,
      EnumDeliveryStatus.ON_THE_WAY,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
    ])('labels %s as "Picked up" and "Drop off time asked" even while events are loading', (status) => {
      setDeliveryAndEvents({ status }, { currentData: undefined, isLoading: true, isError: false })

      render(<DeliveryDetails deliveryId="d100" />)

      const pickup = pickupScope()
      const dropoff = dropoffScope()
      expect(pickup.getByText('Picked up').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(pickup.queryByText('Ready time asked')).toBeNull()

      expect(dropoff.getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      expect(dropoff.getByText('Estimated delivery').nextElementSibling?.textContent).toBe('30/07/2026, 13:20')
      expect(dropoff.queryByText('Delivered')).toBeNull()
    })

    it.each([
      EnumDeliveryStatus.ASSIGNING_COURIER,
      EnumDeliveryStatus.ACCEPTED,
      EnumDeliveryStatus.DISPATCHED,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
    ])('labels %s as "Ready time asked" when no applied PICKED_UP event exists', (status) => {
      setDeliveryAndEvents(
        { status },
        { currentData: [makeTimelineEvent('e1', EnumDeliveryStatus.CREATED, true)], isError: false }
      )

      render(<DeliveryDetails deliveryId="d100" />)

      expect(pickupScope().getByText('Ready time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(pickupScope().queryByText('Picked up')).toBeNull()
      expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      expect(dropoffScope().queryByText('Delivered')).toBeNull()
    })

    it.each([EnumDeliveryStatus.ASSIGNING_COURIER, EnumDeliveryStatus.ACCEPTED])(
      'labels %s as "Picked up" after a post-pickup reassign (applied PICKED_UP event present)',
      (status) => {
        setDeliveryAndEvents(
          { status },
          {
            currentData: [
              makeTimelineEvent('e1', EnumDeliveryStatus.ACCEPTED, true),
              makeTimelineEvent('e2', EnumDeliveryStatus.PICKED_UP, true),
              makeTimelineEvent('e3', EnumDeliveryStatus.ASSIGNING_COURIER, true),
            ],
            isError: false,
          }
        )

        render(<DeliveryDetails deliveryId="d100" />)

        expect(pickupScope().getByText('Picked up').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
        expect(pickupScope().queryByText('Ready time asked')).toBeNull()
        expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      }
    )

    it.each([EnumDeliveryStatus.CANCELED, EnumDeliveryStatus.FAILED])(
      'labels %s after pickup as "Picked up" and never "Delivered"',
      (status) => {
        setDeliveryAndEvents(
          { status },
          {
            currentData: [
              makeTimelineEvent('e1', EnumDeliveryStatus.PICKED_UP, true),
              makeTimelineEvent('e2', status, true),
            ],
            isError: false,
          }
        )

        render(<DeliveryDetails deliveryId="d100" />)

        expect(pickupScope().getByText('Picked up').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
        expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
        expect(dropoffScope().queryByText('Delivered')).toBeNull()
      }
    )

    it.each([EnumDeliveryStatus.CANCELED, EnumDeliveryStatus.FAILED])(
      'labels %s before pickup as "Ready time asked" and ignores refused PICKED_UP events',
      (status) => {
        setDeliveryAndEvents(
          { status },
          {
            currentData: [
              makeTimelineEvent('e1', EnumDeliveryStatus.PICKED_UP, false),
              makeTimelineEvent('e2', status, true),
            ],
            isError: false,
          }
        )

        render(<DeliveryDetails deliveryId="d100" />)

        expect(pickupScope().getByText('Ready time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
        expect(pickupScope().queryByText('Picked up')).toBeNull()
        expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
        expect(dropoffScope().queryByText('Delivered')).toBeNull()
      }
    )

    it('leaves out the pickup time line while events are loading (and ignores stale data from another delivery)', () => {
      // Stale `data` holds a PICKED_UP event from a previous delivery, while `currentData` is undefined
      // because this delivery's events are still loading. The page must read `currentData` and omit the line.
      setDeliveryAndEvents(
        { status: EnumDeliveryStatus.ACCEPTED },
        {
          data: [makeTimelineEvent('stale-pickup', EnumDeliveryStatus.PICKED_UP, true)],
          currentData: undefined,
          isLoading: true,
          isError: false,
        }
      )

      render(<DeliveryDetails deliveryId="d100" />)

      const pickup = pickupScope()
      expect(pickup.queryByText('Ready time asked')).toBeNull()
      expect(pickup.queryByText('Picked up')).toBeNull()
      expect(pickup.queryByText('Pickup time')).toBeNull()
      // Drop off is settled by the status alone, so it still renders while events load.
      expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
    })

    it('shows neutral "Pickup time" when the events read fails on a non-proving status, while Drop off still says "Drop off time asked"', () => {
      setDeliveryAndEvents(
        { status: EnumDeliveryStatus.CANCELED },
        { currentData: undefined, isLoading: false, isError: true }
      )

      render(<DeliveryDetails deliveryId="d100" />)

      const pickup = pickupScope()
      const dropoff = dropoffScope()
      expect(pickup.getByText('Pickup time').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(pickup.queryByText('Ready time asked')).toBeNull()
      expect(pickup.queryByText('Picked up')).toBeNull()

      expect(dropoff.getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      expect(dropoff.queryByText('Drop off time')).toBeNull()
    })

    it('moves time labels with the order as status and events progress across rerenders', () => {
      // 1. Accepted before pickup -> Ready time asked / Drop off time asked
      setDeliveryAndEvents(
        {
          status: EnumDeliveryStatus.ACCEPTED,
          pickupReadyAt: new Date('2026-07-30T10:00:00Z'),
          dropoffReadyAt: new Date('2026-07-30T10:15:00Z'),
        },
        { currentData: [makeTimelineEvent('e1', EnumDeliveryStatus.ACCEPTED, true)], isError: false }
      )

      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)
      expect(pickupScope().getByText('Ready time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')

      // 2. Rider picks up -> pickupReadyAt becomes the pickup moment, label flips to Picked up
      setDeliveryAndEvents(
        {
          status: EnumDeliveryStatus.PICKED_UP,
          pickupReadyAt: new Date('2026-07-30T10:08:00Z'),
          dropoffReadyAt: new Date('2026-07-30T10:15:00Z'),
        },
        {
          currentData: [
            makeTimelineEvent('e1', EnumDeliveryStatus.ACCEPTED, true),
            makeTimelineEvent('e2', EnumDeliveryStatus.PICKED_UP, true),
          ],
          isError: false,
        }
      )

      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(pickupScope().getByText('Picked up').nextElementSibling?.textContent).toBe('30/07/2026, 13:08')
      expect(pickupScope().queryByText('Ready time asked')).toBeNull()
      expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')

      // 3. Rider delivers -> dropoffReadyAt becomes the delivered moment, label flips to Delivered
      setDeliveryAndEvents(
        {
          status: EnumDeliveryStatus.DROPPED_OFF,
          pickupReadyAt: new Date('2026-07-30T10:08:00Z'),
          dropoffReadyAt: new Date('2026-07-30T10:25:00Z'),
        },
        {
          currentData: [
            makeTimelineEvent('e1', EnumDeliveryStatus.ACCEPTED, true),
            makeTimelineEvent('e2', EnumDeliveryStatus.PICKED_UP, true),
            makeTimelineEvent('e3', EnumDeliveryStatus.DROPPED_OFF, true),
          ],
          isError: false,
        }
      )

      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(pickupScope().getByText('Picked up').nextElementSibling?.textContent).toBe('30/07/2026, 13:08')
      expect(dropoffScope().getByText('Delivered').nextElementSibling?.textContent).toBe('30/07/2026, 13:25')
      expect(dropoffScope().queryByText('Drop off time asked')).toBeNull()
      // Row 242 rulings (run9.51): delivered, so the estimate is no longer shown.
      expect(dropoffScope().queryByText('Estimated delivery')).toBeNull()
    })

    it('renders the Greek labels for before pickup, delivered, the estimated delivery, and failed events read', () => {
      // 1. Delivered order in Greek
      setDeliveryAndEvents(
        { status: EnumDeliveryStatus.DROPPED_OFF },
        { currentData: [], isError: false }
      )

      const { rerender } = render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )

      expect(greekPickupScope().getByText('Παραλήφθηκε').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(greekDropoffScope().getByText('Παραδόθηκε').nextElementSibling?.textContent).toBe('30/07/2026, 13:15')
      // Row 242 rulings (run9.51): no estimate on a delivered order.
      expect(greekDropoffScope().queryByText('Εκτιμώμενη ώρα παράδοσης')).toBeNull()

      // 2. Before pickup in Greek
      setDeliveryAndEvents(
        { status: EnumDeliveryStatus.ACCEPTED },
        { currentData: [makeTimelineEvent('e1', EnumDeliveryStatus.ACCEPTED, true)], isError: false }
      )

      rerender(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )

      expect(greekPickupScope().getByText('Ζητούμενη ώρα ετοιμότητας').nextElementSibling?.textContent).toBe(
        '30/07/2026, 13:00'
      )
      expect(greekDropoffScope().getByText('Ζητούμενη ώρα παράδοσης').nextElementSibling?.textContent).toBe(
        '30/07/2026, 13:15'
      )
      expect(greekDropoffScope().getByText('Εκτιμώμενη ώρα παράδοσης').nextElementSibling?.textContent).toBe(
        '30/07/2026, 13:20'
      )

      // 3. Events read failed in Greek -> neutral "Ώρα παραλαβής" on Pickup, "Ζητούμενη ώρα παράδοσης" on Drop off
      setDeliveryAndEvents(
        { status: EnumDeliveryStatus.CANCELED },
        { currentData: undefined, isLoading: false, isError: true }
      )

      rerender(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )

      expect(greekPickupScope().getByText('Ώρα παραλαβής').nextElementSibling?.textContent).toBe('30/07/2026, 13:00')
      expect(greekDropoffScope().getByText('Ζητούμενη ώρα παράδοσης').nextElementSibling?.textContent).toBe(
        '30/07/2026, 13:15'
      )
    })

    it('renders em dash for null time values under the right labels', () => {
      setDeliveryAndEvents(
        {
          status: EnumDeliveryStatus.ACCEPTED,
          pickupReadyAt: null as unknown as Date,
          dropoffReadyAt: null as unknown as Date,
          dropoffEta: null as unknown as Date,
        },
        { currentData: [makeTimelineEvent('e1', EnumDeliveryStatus.ACCEPTED, true)], isError: false }
      )

      render(<DeliveryDetails deliveryId="d100" />)

      expect(pickupScope().getByText('Ready time asked').nextElementSibling?.textContent).toBe('—')
      expect(dropoffScope().getByText('Drop off time asked').nextElementSibling?.textContent).toBe('—')
      expect(dropoffScope().getByText('Estimated delivery').nextElementSibling?.textContent).toBe('—')
    })
  })

  // Row 242, adminweb half after the review (decisions run9.50, run9.51): the backend keeps `dropoffEta` current, so
  // the drop off card names it "Estimated delivery" / «Εκτιμώμενη ώρα παράδοσης», shows the value the latest answer
  // holds, and leaves the line out once the delivery has ended (DROPPED_OFF, CANCELED, FAILED), as request-web does.
  describe('Estimated delivery line (row 242 rulings)', () => {
    const dropoffCard = (heading: string) =>
      within(screen.getByText(heading, { selector: 'h2' }).closest('.bg-card') as HTMLElement)

    const showDelivery = (overrides: Partial<Omit<DeliveryAdminDto, 'status'>> & { status: string }, events: any[] = []) => {
      const delivery = { ...sampleEurDelivery, ...overrides } as unknown as DeliveryAdminDto
      mockUseGetDeliveryQuery.mockReturnValue({
        data: delivery,
        currentData: delivery,
        isLoading: false,
        isError: false,
      })
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        data: events,
        currentData: events,
        isLoading: false,
        isError: false,
      })
    }

    const appliedEvent = (id: string, newStatus: string) => ({
      id,
      type: newStatus,
      actor: 'COURIER',
      eventSource: 'COURIER_APP',
      oldStatus: null,
      newStatus,
      transitionSuccessful: true,
      message: null,
      createdAt: new Date('2026-07-30T10:05:00Z'),
    })

    const renderGreek = () =>
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )

    const LIVE_STATUSES = [
      EnumDeliveryStatus.CREATED,
      EnumDeliveryStatus.ASSIGNING_COURIER,
      EnumDeliveryStatus.ACCEPTED,
      EnumDeliveryStatus.DISPATCHED,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
      EnumDeliveryStatus.PICKED_UP,
      EnumDeliveryStatus.ON_THE_WAY,
      EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
    ]
    const ENDED = [EnumDeliveryStatus.DROPPED_OFF, EnumDeliveryStatus.CANCELED, EnumDeliveryStatus.FAILED]

    it.each(LIVE_STATUSES)('shows "Estimated delivery" with dropoffEta on the Drop off card while %s', (status) => {
      showDelivery({ status })

      render(<DeliveryDetails deliveryId="d100" />)

      expect(dropoffCard('Drop off').getByText('Estimated delivery').nextElementSibling?.textContent).toBe(
        '30/07/2026, 13:20'
      )
      // Shown once, on the Drop off card only, and never under the old words.
      expect(screen.getAllByText('Estimated delivery')).toHaveLength(1)
      expect(dropoffCard('Pickup').queryByText('Estimated delivery')).toBeNull()
      expect(screen.queryByText('ETA when ordered')).toBeNull()
      expect(screen.queryByText('ETA')).toBeNull()
    })

    it.each(LIVE_STATUSES)('shows «Εκτιμώμενη ώρα παράδοσης» with dropoffEta in Greek while %s', (status) => {
      showDelivery({ status })

      renderGreek()

      expect(dropoffCard('Παράδοση').getByText('Εκτιμώμενη ώρα παράδοσης').nextElementSibling?.textContent).toBe(
        '30/07/2026, 13:20'
      )
      expect(screen.queryByText('Εκτιμώμενη άφιξη κατά την παραγγελία')).toBeNull()
    })

    it.each(ENDED)('leaves the estimate out on an ended delivery (%s), in English', (status) => {
      // A cancelled or failed one after pickup too: picked up or not, nothing is on its way any more.
      showDelivery({ status }, [appliedEvent('e1', EnumDeliveryStatus.PICKED_UP), appliedEvent('e2', status)])

      render(<DeliveryDetails deliveryId="d100" />)

      const dropoff = dropoffCard('Drop off')
      expect(screen.queryByText('Estimated delivery')).toBeNull()
      expect(screen.queryByText('ETA when ordered')).toBeNull()
      // The estimate's value is nowhere on the card, while the card's other times still show.
      expect(dropoff.queryByText('30/07/2026, 13:20')).toBeNull()
      expect(dropoff.getByText('Deadline').nextElementSibling?.textContent).toBe('30/07/2026, 13:45')
    })

    it.each(ENDED)('leaves the estimate out on an ended delivery (%s), in Greek', (status) => {
      showDelivery({ status }, [appliedEvent('e1', status)])

      renderGreek()

      expect(screen.queryByText('Εκτιμώμενη ώρα παράδοσης')).toBeNull()
      expect(screen.queryByText('Εκτιμώμενη άφιξη κατά την παραγγελία')).toBeNull()
      expect(dropoffCard('Παράδοση').queryByText('30/07/2026, 13:20')).toBeNull()
    })

    it('moves with the order: each newer answer\'s dropoffEta is what the line shows, until delivery hides it', () => {
      // 1. Ordered, no estimate yet (an older delivery, or a quote with none): the line is there, empty.
      showDelivery({ status: EnumDeliveryStatus.ACCEPTED, dropoffEta: null as unknown as Date }, [
        appliedEvent('e1', EnumDeliveryStatus.ACCEPTED),
      ])
      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)
      const line = () => dropoffCard('Drop off').getByText('Estimated delivery').nextElementSibling?.textContent
      expect(line()).toBe('—')

      // 2. The backend fills it from the ready time plus the route minutes.
      showDelivery({ status: EnumDeliveryStatus.ACCEPTED, dropoffEta: new Date('2026-07-30T10:20:00Z') }, [
        appliedEvent('e1', EnumDeliveryStatus.ACCEPTED),
      ])
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(line()).toBe('30/07/2026, 13:20')

      // 3. The restaurant taps +5: the next poll brings the moved estimate.
      showDelivery({ status: EnumDeliveryStatus.ACCEPTED, dropoffEta: new Date('2026-07-30T10:25:00Z') }, [
        appliedEvent('e1', EnumDeliveryStatus.ACCEPTED),
      ])
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(line()).toBe('30/07/2026, 13:25')
      expect(screen.queryByText('30/07/2026, 13:20')).toBeNull()

      // 4. The rider picks up late: the estimate is the pickup moment plus the route minutes.
      showDelivery(
        {
          status: EnumDeliveryStatus.ON_THE_WAY,
          pickupReadyAt: new Date('2026-07-30T10:31:00Z'),
          dropoffEta: new Date('2026-07-30T10:41:00Z'),
        },
        [appliedEvent('e1', EnumDeliveryStatus.ACCEPTED), appliedEvent('e2', EnumDeliveryStatus.PICKED_UP)]
      )
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(line()).toBe('30/07/2026, 13:41')

      // 5. Delivered: nothing is on its way, so the line goes.
      showDelivery(
        {
          status: EnumDeliveryStatus.DROPPED_OFF,
          pickupReadyAt: new Date('2026-07-30T10:31:00Z'),
          dropoffReadyAt: new Date('2026-07-30T10:39:00Z'),
          dropoffEta: new Date('2026-07-30T10:41:00Z'),
        },
        [appliedEvent('e1', EnumDeliveryStatus.ACCEPTED), appliedEvent('e2', EnumDeliveryStatus.PICKED_UP)]
      )
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(dropoffCard('Drop off').queryByText('Estimated delivery')).toBeNull()
      expect(dropoffCard('Drop off').getByText('Delivered').nextElementSibling?.textContent).toBe('30/07/2026, 13:39')
    })
  })

  // Row 255 (Done when: "durations in days and hours, dates on old times, every code worded, people named").
  describe('Row 255: words, not raw values', () => {
    const fixedNow = new Date('2026-10-26T12:00:00.000Z') // 14:00 in Athens (UTC+2 after 25 Oct)

    beforeEach(() => {
      jest.useFakeTimers()
      jest.setSystemTime(fixedNow)
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    const offered = (offeredAt: Date, offerExpiresAt: Date | null): DeliveryAdminDto =>
      ({
        ...sampleEurDelivery,
        status: EnumDeliveryStatus.ASSIGNING_COURIER,
        courierId: null,
        matchedCourierId: 'c1',
        matchedCourierName: 'Testing Courier',
        offeredAt,
        offerExpiresAt,
        waitingForCourierSince: null,
      }) as any

    const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent

    it('an offer made today shows its times alone', () => {
      const at = new Date(fixedNow.getTime() - 20_000)
      const ends = new Date(fixedNow.getTime() + 40_000)
      mockUseGetDeliveryQuery.mockReturnValue({ data: offered(at, ends), isLoading: false })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(valueOf('Offered at')).toBe(`${formatTimeSeconds(at, 'en')} (under 1 min ago)`)
      expect(valueOf('Offer ends')).toBe(formatTimeSeconds(ends, 'en'))
    })

    it('an offer from eight days ago shows its date and time, and the wait in days and hours', () => {
      const at = new Date(fixedNow.getTime() - (8 * 24 * 60 + 90) * 60_000)
      const ends = new Date(at.getTime() + 60_000)
      mockUseGetDeliveryQuery.mockReturnValue({ data: offered(at, ends), isLoading: false })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(valueOf('Offered at')).toBe(`${formatDateTimeSeconds(at, 'en')} (8 d 1 h ago)`)
      expect(valueOf('Overdue since')).toBe(formatDateTimeSeconds(ends, 'en'))
    })

    it('just after midnight Athens is today (still yesterday in UTC); just before is dated', () => {
      const afterMidnight = new Date('2026-10-25T22:30:00.000Z') // 00:30 on the 26th in Athens
      mockUseGetDeliveryQuery.mockReturnValue({ data: offered(afterMidnight, null), isLoading: false })
      const { unmount } = render(<DeliveryDetails deliveryId="d100" />)
      expect(valueOf('Offered at')).toBe(`${formatTimeSeconds(afterMidnight, 'en')} (13 h 30 min ago)`)
      unmount()

      const beforeMidnight = new Date('2026-10-25T21:30:00.000Z') // 23:30 on the 25th in Athens
      mockUseGetDeliveryQuery.mockReturnValue({ data: offered(beforeMidnight, null), isLoading: false })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(valueOf('Offered at')).toBe(`${formatDateTimeSeconds(beforeMidnight, 'en')} (14 h 30 min ago)`)
    })

    it('"No rider free since" two days ago is dated, and the wait reads in days and hours', () => {
      const since = new Date(fixedNow.getTime() - (2 * 24 * 60 + 5) * 60_000)
      mockUseGetDeliveryQuery.mockReturnValue({
        data: {
          ...sampleEurDelivery,
          status: EnumDeliveryStatus.ASSIGNING_COURIER,
          courierId: null,
          matchedCourierId: null,
          matchedCourierName: null,
          offeredAt: null,
          offerExpiresAt: null,
          waitingForCourierSince: since,
        },
        isLoading: false,
      })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(valueOf('No rider free since')).toBe(formatDateTimeSeconds(since, 'en'))
      expect(valueOf('Waiting')).toBe('2 d 0 h')
    })

    it('in Greek: an old offer dated, the wait in ημ. and ώρ.', () => {
      const at = new Date(fixedNow.getTime() - (8 * 24 * 60 + 90) * 60_000)
      mockUseGetDeliveryQuery.mockReturnValue({ data: offered(at, null), isLoading: false })
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )
      expect(valueOf('Ώρα πρότασης')).toBe(`${formatDateTimeSeconds(at, 'el')} (πριν από 8 ημ. 1 ώρ.)`)
    })

    it.each([
      ['MEET_AT_DOOR', 'RETURN', 'Hand it over at the door', 'Take it back to the restaurant'],
      ['LEAVE_AT_DOOR', 'DISCARD', 'Leave it at the door', 'Throw it away'],
      ['LEAVE_AT_DOOR', 'LEAVE_AT_DOOR', 'Leave it at the door', 'Leave it at the door'],
    ])('the door actions %s / %s read in English words', (deliverable, undeliverable, deliveredText, undeliverableText) => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleEurDelivery, deliverableAction: deliverable, undeliverableAction: undeliverable },
        isLoading: false,
      })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(valueOf('When delivered')).toBe(deliveredText)
      expect(valueOf('When undeliverable')).toBe(undeliverableText)
    })

    it('the door actions read in Greek words', () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...sampleEurDelivery, deliverableAction: 'MEET_AT_DOOR', undeliverableAction: 'RETURN' },
        isLoading: false,
      })
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )
      expect(valueOf('Όταν παραδοθεί')).toBe('Παράδοση στο χέρι, στην πόρτα')
      expect(valueOf('Όταν δεν μπορεί να παραδοθεί')).toBe('Επιστρέφει στο κατάστημα')
    })

    it('every backend door action has words in both languages', () => {
      for (const language of ['en', 'el'] as const) {
        const t = createI18n(language).t
        for (const value of Object.values(EnumDeliverableAction)) {
          expect(t(`enums.deliverableAction.${value}`, { defaultValue: '' })).not.toBe('')
        }
        for (const value of Object.values(DeliveryAdminDtoUndeliverableActionEnum)) {
          expect(t(`enums.undeliverableAction.${value}`, { defaultValue: '' })).not.toBe('')
        }
      }
    })

    it('the timeline names the restaurant by its name and the rider from the couriers list', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [{ id: 'c1', firstName: 'Nikos', lastName: 'Papadopoulos' }],
        isLoading: false,
      })
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [
          {
            id: 'e-created',
            type: 'CREATED',
            actor: 'PARTNER',
            eventSource: 'PARTNER_APP',
            oldStatus: null,
            newStatus: 'CREATED',
            transitionSuccessful: true,
            message: 'stored',
            messageCode: 'CANCELED_BY_PARTNER',
            messageParams: { deliveryId: 'd100', partnerId: 'partner-1', cancelledBy: 'RESTAURANT' },
            createdAt: new Date('2026-07-30T10:00:00Z'),
          },
          {
            id: 'e-offered',
            type: 'OFFERED',
            actor: 'ADMIN',
            eventSource: 'OPENCOURIER',
            oldStatus: 'ASSIGNING_COURIER',
            newStatus: 'ASSIGNING_COURIER',
            transitionSuccessful: true,
            message: 'stored',
            messageCode: 'ADMIN_OFFERED',
            messageParams: { courierId: 'c1' },
            createdAt: new Date('2026-07-30T10:01:00Z'),
          },
        ],
        isLoading: false,
      })
      render(<DeliveryDetails deliveryId="d100" />)
      expect(
        screen.getByText('Delivery d100 was canceled by partner Volos Kitchen Ltd (cancelled by: the restaurant)')
      ).toBeInTheDocument()
      expect(screen.getByText('Admin offered delivery to courier Nikos Papadopoulos')).toBeInTheDocument()
    })
  })

  // Spec 0078 (AC-5): once the customer is erased, one line per card says so in place of the empty fields, the
  // facts members check stay, and nothing can be done to the delivery any more.
  describe('a delivery whose customer is erased (spec 0078, AC-5)', () => {
    const customerErasedAt = new Date('2027-01-31T02:40:00.000Z')
    // The fields as the backend leaves them (its ERASED_DELIVERY_VALUES). The status still offers every action, so
    // what hides them here is the erasing and nothing else.
    const erasedDelivery = {
      ...sampleEurDelivery,
      customerErasedAt,
      customerNotes: [],
      dropoffName: '',
      dropoffPhoneNumber: '',
      dropoffBusinessName: null,
      dropoffNotes: null,
      dropoffSellerNotes: null,
      dropoffVerification: null,
      dropoffFloor: null,
      dropoffDoorbell: null,
      undeliverableReason: null,
      pickupNotes: null,
      pickupVerification: null,
      orderItems: null,
    } as unknown as DeliveryAdminDto

    function given(delivery: DeliveryAdminDto) {
      mockUseGetDeliveryQuery.mockReturnValue({ data: delivery, currentData: delivery, isLoading: false, isError: false })
    }
    function renderPage(language: 'en' | 'el' = 'en') {
      return render(
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )
    }
    const terms = () => Array.from(document.querySelectorAll('dt')).map((term) => term.textContent)
    const valueOf = (label: string) =>
      Array.from(document.querySelectorAll('dt'))
        .filter((term) => term.textContent === label)
        .map((term) => term.nextElementSibling?.textContent)

    // Labels only the customer's own fields use.
    const CUSTOMER_LABELS = [
      'Customer phone',
      'Customer notes',
      'Floor',
      'Doorbell',
      'Seller notes',
      'Verification',
      'Undeliverable reason',
    ]

    it('says it once on each card that held the details: pickup notes, drop off and order', () => {
      given(erasedDelivery)
      renderPage()
      expect(screen.getAllByText('Customer details erased')).toHaveLength(3)
      expect(valueOf('Notes')).toEqual(['Customer details erased'])
      expect(valueOf('Customer')).toEqual(['Customer details erased', 'Customer details erased'])
    })

    it('shows no empty customer field, whose dash would read as "none was given"', () => {
      // Held: every one of these labels is on the page, so the check below can fail.
      given(sampleEurDelivery)
      const { unmount } = renderPage()
      for (const label of CUSTOMER_LABELS) expect(terms()).toContain(label)
      expect(screen.queryByText('Customer details erased')).toBeNull()
      unmount()

      given(erasedDelivery)
      renderPage()
      for (const label of CUSTOMER_LABELS) expect(terms()).not.toContain(label)
      expect(screen.queryByText('Order items')).toBeNull()
    })

    it('keeps what members check: the restaurant, the order reference, the totals and the record', () => {
      given(erasedDelivery)
      renderPage()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ORD-EUR-1')
      expect(valueOf('Order total')).toEqual(['€112.04'])
      expect(valueOf('Tips')).toEqual(['€1.00'])
      expect(valueOf('Rider gets (base fee + distance fee)')).toEqual(['€3.50'])
      expect(valueOf('Business')).toEqual(['Volos Kitchen Ltd'])
      expect(screen.getByText('Delivery created')).toBeInTheDocument()
    })

    it('offers no action: no reassign, no cancel, no status change and no Add report', () => {
      given(sampleEurDelivery)
      const { unmount } = renderPage()
      const heldButtons = ['Reassign', 'Cancel delivery', 'Change status', 'Add report']
      for (const name of heldButtons) expect(screen.getAllByRole('button', { name: new RegExp(name) })).not.toHaveLength(0)
      unmount()

      given(erasedDelivery)
      renderPage()
      for (const name of heldButtons) expect(screen.queryByRole('button', { name: new RegExp(name) })).toBeNull()
    })

    it('still lets someone file a complaint about the rider, which needs no customer (decision 46.22)', () => {
      given(erasedDelivery)
      renderPage()
      expect(within(screen.getByTestId('file-complaint')).getByRole('button')).toBeEnabled()
    })

    it('words a moved pin with "(erased)" in the record', () => {
      given(erasedDelivery)
      const events = [
        {
          id: 'e-pin',
          type: 'DROPOFF_POINT_CORRECTED',
          actor: 'PARTNER',
          eventSource: 'OPENCOURIER',
          oldStatus: 'DISPATCHED',
          newStatus: 'DISPATCHED',
          transitionSuccessful: true,
          message: 'stored',
          messageCode: 'DROPOFF_MOVED_BY_RESTAURANT',
          messageParams: { metres: 42, from: '', to: '', pointErased: true },
          createdAt: new Date('2026-07-30T10:01:00Z'),
        },
      ]
      mockUseGetDeliveryEventsQuery.mockReturnValue({ data: events, currentData: events, isLoading: false, isError: false })
      renderPage()
      expect(
        screen.getByText('Drop off pin moved 42 m by the restaurant, from (erased) to (erased)')
      ).toBeInTheDocument()
    })

    it('says all three lines in Greek', () => {
      given(erasedDelivery)
      renderPage('el')
      expect(screen.getAllByText('Τα στοιχεία του πελάτη διαγράφηκαν')).toHaveLength(3)
      expect(screen.queryByText('Customer details erased')).toBeNull()
    })

    it('an older server that sends no customerErasedAt changes nothing', () => {
      given({ ...sampleEurDelivery, customerErasedAt: undefined })
      renderPage()
      expect(valueOf('Customer')).toEqual(['Giannis S.'])
      expect(screen.queryByText('Customer details erased')).toBeNull()
    })
  })

  // Row 390 (Done when: "the size is worded"): an order item's size code reads as words; a size a restaurant's own system
  // typed as free text stays as typed.
  describe('order item sizes in words (row 390)', () => {
    it.each([
      ['en', ['Souvlaki × 1 (Small)', 'Pizza × 2 (Medium)', 'Crate × 1 (Large)', 'Cake × 1 (family tray)']],
      ['el', ['Souvlaki × 1 (Μικρή)', 'Pizza × 2 (Μεσαία)', 'Crate × 1 (Μεγάλη)', 'Cake × 1 (family tray)']],
    ] as const)('in %s', (language, lines) => {
      const delivery = {
        ...sampleEurDelivery,
        orderItems: [
          { name: 'Souvlaki', quantity: 1, size: 'SMALL' },
          { name: 'Pizza', quantity: 2, size: 'MEDIUM' },
          { name: 'Crate', quantity: 1, size: 'LARGE' },
          { name: 'Cake', quantity: 1, size: 'family tray' },
        ],
      }
      mockUseGetDeliveryQuery.mockReturnValue({ data: delivery, currentData: delivery, isLoading: false, isError: false })
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )
      for (const line of lines) {
        expect(screen.getByText((_, element) => element?.tagName === 'LI' && element.textContent === line)).toBeInTheDocument()
      }
    })
  })

  // Row 285: the server sends the customer's name and phone as the drop off's. The page used to read customerName and
  // customerPhoneNumber, which no server ever fills, so the customer was always a dash.
  describe("the customer's name and phone (row 285)", () => {
    const LABELS = {
      en: { customer: 'Customer', phone: 'Customer phone', erased: 'Customer details erased' },
      el: { customer: 'Πελάτης', phone: 'Τηλέφωνο πελάτη', erased: 'Τα στοιχεία του πελάτη διαγράφηκαν' },
    }

    function renderWith(fields: Record<string, unknown>, language: 'en' | 'el') {
      const delivery = { ...sampleEurDelivery, ...fields }
      mockUseGetDeliveryQuery.mockReturnValue({ data: delivery, currentData: delivery, isLoading: false, isError: false })
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryDetails deliveryId="d100" />
        </I18nextProvider>
      )
    }
    // Every value on the page under this label, so a line shown twice is seen too.
    const valuesOf = (label: string) =>
      Array.from(document.querySelectorAll('dt'))
        .filter((term) => term.textContent === label)
        .map((term) => term.nextElementSibling?.textContent)
    const timesOnPage = (text: string) => (document.body.textContent ?? '').split(text).length - 1

    // `it.each` runs the same test once per entry of the list.
    it.each(['en', 'el'] as const)('come from the drop off, and each shows once on the whole page (%s)', (language) => {
      // The two old fields, filled on purpose: nothing may read them.
      renderWith({ customerName: 'Old Field', customerPhoneNumber: '+300000000000' }, language)

      expect(valuesOf(LABELS[language].customer)).toEqual(['Giannis S.'])
      expect(valuesOf(LABELS[language].phone)).toEqual(['+306911111111'])
      expect(timesOnPage('Giannis S.')).toBe(1)
      expect(timesOnPage('+306911111111')).toBe(1)
      expect(timesOnPage('Old Field')).toBe(0)
      expect(timesOnPage('+300000000000')).toBe(0)
    })

    it.each(['en', 'el'] as const)('give way to the erased wording once erased, with no phone line (%s)', (language) => {
      renderWith(
        { dropoffName: '', dropoffPhoneNumber: '', customerErasedAt: new Date('2027-01-31T02:40:00.000Z') },
        language
      )

      const { customer, phone, erased } = LABELS[language]
      // The Drop off card and the Order card each say it.
      expect(valuesOf(customer)).toEqual([erased, erased])
      expect(valuesOf(phone)).toEqual([])
    })

    it.each([
      ['empty', ''],
      ['null', null],
      ['missing', undefined],
    ])('a name and phone that are %s show a dash, never "undefined" or "null"', (_case, nothing) => {
      renderWith({ dropoffName: nothing, dropoffPhoneNumber: nothing }, 'en')

      expect(valuesOf('Customer')).toEqual(['—'])
      expect(valuesOf('Customer phone')).toEqual(['—'])
      expect(document.body.textContent).not.toMatch(/undefined|null/)
    })

    it.each(['en', 'el'] as const)('a name of only spaces shows the dash, not a blank (%s)', (language) => {
      renderWith({ dropoffName: '   ' }, language)
      expect(valuesOf(LABELS[language].customer)).toEqual(['—'])
    })
  })

  describe('cancelled food outcome wiring on DeliveryDetails (spec 0081, AC-11, AC-12)', () => {
    const cancelledAfterPickup = {
      ...sampleEurDelivery,
      status: EnumDeliveryStatus.CANCELED,
      courierId: 'c-deactivated',
      cancelledAt: new Date('2026-12-22T10:00:00.000Z'),
      cancelledBy: 'CUSTOMER',
      cancelledFromStatus: 'PICKED_UP',
      foodOutcome: null,
    } as unknown as DeliveryAdminDto

    it('shows "Record what happened" even when customer details were erased, and names the rider from courierNameById', async () => {
      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...cancelledAfterPickup, customerErasedAt: new Date('2026-12-23T00:00:00.000Z') },
        isLoading: false,
      })
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [{ id: 'c-deactivated', firstName: 'Eleni', lastName: 'K.', deactivatedAt: new Date('2026-12-23T00:00:00Z') }],
        isLoading: false,
      })

      render(<DeliveryDetails deliveryId="d100" />)
      const button = screen.getByRole('button', { name: 'Record what happened' })
      expect(button).toBeInTheDocument()

      fireEvent.click(button)
      expect(await screen.findByText('You record it for Eleni K..')).toBeInTheDocument()
    })

    it('passes events to CancellationCard when loaded, and keeps them through a failed refresh; with no answer ever it names nobody', () => {
      const recordedAt = new Date('2026-12-22T12:15:00.000Z')
      const foodEvent = {
        id: 'ev-food-1',
        type: 'FOOD_RETURNED',
        actor: 'ADMIN',
        eventSource: 'OPENCOURIER',
        oldStatus: 'CANCELED',
        newStatus: 'CANCELED',
        transitionSuccessful: true,
        message: 'Admin marked the food returned: Phone died',
        createdAt: recordedAt,
      }

      mockUseGetDeliveryQuery.mockReturnValue({
        data: { ...cancelledAfterPickup, foodOutcome: 'RETURNED', foodOutcomeAt: recordedAt },
        isLoading: false,
      })
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        data: [foodEvent],
        currentData: [foodEvent],
        isLoading: false,
        isError: false,
      })

      const { rerender } = render(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByText(/Recorded by dispatch,/)).toBeInTheDocument()

      // Spec 0100 (AC-8): a failed refresh leaves the events on screen, and the card still reads them.
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        data: [foodEvent],
        currentData: [foodEvent],
        error: { statusCode: 500 },
        refetch: jest.fn(),
        isError: true,
      })
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(screen.getByText(/Recorded by dispatch,/)).toBeInTheDocument()

      // With no answer ever, the card must not name anyone.
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: undefined,
        error: { statusCode: 500 },
        refetch: jest.fn(),
        isError: true,
      })
      rerender(<DeliveryDetails deliveryId="d100" />)
      expect(screen.queryByText(/Recorded by dispatch,/)).toBeNull()
      expect(screen.getByText(/^Recorded /)).toBeInTheDocument()
    })
  })
})
