import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../test-utils/machineIds'
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { formatDateTime } from '@/i18n/format'
import { AttentionList } from './AttentionList'
import type { DeliveryAdminDto, DispatchAttentionRowDto } from '@/backend-admin-sdk'
import { DeliveryAdminDtoStatusEnum } from '@/backend-admin-sdk'
import {
  useLazyGetDeliveryQuery,
  useMarkDeliveryIssueHandledMutation,
  useWithdrawOfferMutation,
} from '../../api/deliveriesApi'
import { useToast } from '../../admin-web-components'

const mockMarkHandledUnwrap = jest.fn()
const mockMarkHandled = jest.fn(() => ({ unwrap: mockMarkHandledUnwrap }))
const mockToast = jest.fn()
const mockLoadDelivery = jest.fn()
const mockWithdrawOffer = jest.fn()

// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../api/deliveriesApi', () => ({
  useMarkDeliveryIssueHandledMutation: jest.fn(),
  useAssignDeliveryToCourierMutation: jest.fn(() => [jest.fn(), { isLoading: false }]),
  useLazyGetDeliveryQuery: jest.fn(),
  useWithdrawOfferMutation: jest.fn(),
}))

jest.mock('../../api/couriersApi', () => ({
  useGetAllCouriersQuery: jest.fn(() => ({ data: [], isLoading: false })),
}))

jest.mock('../../api/removalRequestApi', () => ({
  useApproveRemovalRequestMutation: jest.fn(() => [jest.fn(), { isLoading: false }]),
  useDeclineRemovalRequestMutation: jest.fn(() => [jest.fn(), { isLoading: false }]),
}))

jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return {
    ...actual,
    useToast: jest.fn(),
  }
})

const mockUseMarkDeliveryIssueHandledMutation = useMarkDeliveryIssueHandledMutation as jest.Mock
const mockUseLazyGetDeliveryQuery = useLazyGetDeliveryQuery as jest.Mock
const mockUseWithdrawOfferMutation = useWithdrawOfferMutation as jest.Mock
const mockUseToast = useToast as jest.Mock

describe('AttentionList (spec 0034, AC-3 to AC-9)', () => {
  const nowMs = new Date('2026-11-09T14:30:00.000Z').getTime()

  beforeEach(() => {
    jest.clearAllMocks()
    mockMarkHandledUnwrap.mockResolvedValue({})
    mockUseMarkDeliveryIssueHandledMutation.mockReturnValue([mockMarkHandled, { isLoading: false }])
    mockUseLazyGetDeliveryQuery.mockReturnValue([mockLoadDelivery, { isFetching: false }])
    mockUseWithdrawOfferMutation.mockReturnValue([mockWithdrawOffer, { isLoading: false }])
    mockUseToast.mockReturnValue({ toast: mockToast })
  })

  // Row 369: during a dispatch stop a waiting order says so, instead of that no rider accepted it.
  it.each([
    ['en', 'Waiting, dispatch is stopped'],
    ['el', 'Περιμένει, οι διανομές έχουν σταματήσει'],
  ] as const)('%s: a waiting row says dispatch is stopped (row 369)', (language, words) => {
    const row: DispatchAttentionRowDto = {
      id: 'r-stopped',
      kind: 'WAITING_FOR_RIDER',
      since: '2026-11-09T14:20:00.000Z',
      deliveryId: 'del-s',
      sosId: null,
      issueId: null,
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
      orderReference: 'S1',
      restaurantName: 'Pizza Mia',
      riderName: null,
      customerLabel: 'Maria',
      detail: 'Stored English of the row',
      detailCode: 'WAITING_DISPATCH_STOPPED',
      held: false,
    }

    render(
      <I18nextProvider i18n={createI18n(language)}>
        <AttentionList rows={[row]} more={0} nowMs={nowMs} />
      </I18nextProvider>
    )

    expect(screen.getByText(words, { exact: false })).toBeInTheDocument()
    expect(screen.queryByText(/Stored English of the row/)).toBeNull()
  })

  it('renders "Nothing needs attention" when rows list is empty (AC-15 empty state)', () => {
    render(<AttentionList rows={[]} more={0} nowMs={nowMs} />)

    expect(screen.getByText('Needs attention · 0')).toBeInTheDocument()
    expect(screen.getByText('Nothing needs attention')).toBeInTheDocument()
  })

  it('displays total count in title as rows.length + more, and renders "and N more" when more > 0 (AC-3)', () => {
    const rows: DispatchAttentionRowDto[] = [
      {
        id: 'r1',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'REF1',
        restaurantName: 'Souvlaki Bar',
        riderName: null,
        customerLabel: 'Nikos P.',
        detail: 'Looking for a courier',
        held: false,
      },
    ]

    const { rerender } = render(<AttentionList rows={rows} more={4} nowMs={nowMs} />)

    // 1 row + 4 more = 5 total
    expect(screen.getByText('Needs attention · 5')).toBeInTheDocument()
    expect(screen.getByText('and 4 more')).toBeInTheDocument()

    // When more is 0, the "and N more" text is absent
    rerender(<AttentionList rows={rows} more={0} nowMs={nowMs} />)
    expect(screen.getByText('Needs attention · 1')).toBeInTheDocument()
    expect(screen.queryByText(/and \d+ more/)).toBeNull()
  })

  // Spec 0101 (AC-5): the dot became an icon in a round ground; the SOS row is red all over instead.
  it('marks SOS and WAITING_FOR_RIDER red, other kinds yellow (AC-3)', () => {
    const rows: DispatchAttentionRowDto[] = [
      {
        id: 'r-sos',
        kind: 'SOS',
        since: '2026-11-09T14:25:00.000Z',
        deliveryId: null,
        sosId: 'sos-1',
        issueId: null,
        threadId: null,
        status: null,
        courierId: 'c-1',
        orderReference: null,
        restaurantName: null,
        riderName: 'Giorgos',
        customerLabel: null,
        detail: 'SOS: Giorgos pressed SOS',
        held: false,
      },
      {
        id: 'r-waiting',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-w',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'W1',
        restaurantName: 'Pizza Mia',
        riderName: null,
        customerLabel: 'Maria',
        detail: 'Waiting for rider',
        held: false,
      },
      {
        id: 'r-late',
        kind: 'RESTAURANT_LATE',
        since: '2026-11-09T14:15:00.000Z',
        deliveryId: 'del-late',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.CourierArrivedAtPickupLocation,
        courierId: 'c-2',
        orderReference: 'L1',
        restaurantName: 'Burger House',
        riderName: 'Dimitris',
        customerLabel: 'John',
        detail: 'Dimitris waiting at Burger House, food was due 16:15',
        held: false,
      },
      {
        id: 'r-report',
        kind: 'RIDER_REPORT',
        since: '2026-11-09T14:22:00.000Z',
        deliveryId: 'del-rep',
        sosId: null,
        issueId: 'iss-1',
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.Dispatched,
        courierId: 'c-3',
        orderReference: 'REP1',
        restaurantName: 'Creperie',
        riderName: 'Kostas',
        customerLabel: 'Anna',
        detail: 'Kostas reported: Wrong address\nFlat 3C not found',
        held: false,
      },
    ]

    render(<AttentionList rows={rows} more={0} nowMs={nowMs} />)

    const renderedRows = screen.getAllByTestId('attention-row')
    expect(renderedRows).toHaveLength(4)

    const iconOf = (index: number) => renderedRows[index]?.querySelector('[data-testid="attention-icon"]')

    // SOS: the whole row is red, its icon has no ground of its own
    expect(renderedRows[0]).toHaveClass('bg-destructive')
    expect(iconOf(0)).not.toHaveClass('bg-destructive-soft', 'bg-warning-soft')

    // WAITING_FOR_RIDER is red
    expect(iconOf(1)).toHaveClass('bg-destructive-soft')

    // RESTAURANT_LATE and RIDER_REPORT are yellow
    expect(iconOf(2)).toHaveClass('bg-warning-soft')
    expect(iconOf(3)).toHaveClass('bg-warning-soft')
  })

  it('renders hidden text "Nobody has taken this." for each red row and "Running." for each yellow row', () => {
    const rows: DispatchAttentionRowDto[] = [
      {
        id: 'r-sos',
        kind: 'SOS',
        since: '2026-11-09T14:25:00.000Z',
        deliveryId: null,
        sosId: 'sos-1',
        issueId: null,
        threadId: null,
        status: null,
        courierId: 'c-1',
        orderReference: null,
        restaurantName: null,
        riderName: 'Giorgos',
        customerLabel: null,
        detail: 'SOS: Giorgos pressed SOS',
        held: false,
      },
      {
        id: 'r-waiting',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-w',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'W1',
        restaurantName: 'Pizza Mia',
        riderName: null,
        customerLabel: 'Maria',
        detail: 'Waiting for rider',
        held: false,
      },
      {
        id: 'r-late',
        kind: 'RESTAURANT_LATE',
        since: '2026-11-09T14:15:00.000Z',
        deliveryId: 'del-late',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.CourierArrivedAtPickupLocation,
        courierId: 'c-2',
        orderReference: 'L1',
        restaurantName: 'Burger House',
        riderName: 'Dimitris',
        customerLabel: 'John',
        detail: 'Dimitris waiting at Burger House, food was due 16:15',
        held: false,
      },
      {
        id: 'r-report',
        kind: 'RIDER_REPORT',
        since: '2026-11-09T14:22:00.000Z',
        deliveryId: 'del-rep',
        sosId: null,
        issueId: 'iss-1',
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.Dispatched,
        courierId: 'c-3',
        orderReference: 'REP1',
        restaurantName: 'Creperie',
        riderName: 'Kostas',
        customerLabel: 'Anna',
        detail: 'Kostas reported: Wrong address\nFlat 3C not found',
        held: false,
      },
    ]

    render(<AttentionList rows={rows} more={0} nowMs={nowMs} />)

    const renderedRows = screen.getAllByTestId('attention-row')
    expect(renderedRows).toHaveLength(4)

    // Red rows (SOS, WAITING_FOR_RIDER) have hidden text "Nobody has taken this."
    const sosRow = renderedRows[0] as HTMLElement
    const waitingRow = renderedRows[1] as HTMLElement
    expect(sosRow.querySelector('.sr-only')).toHaveTextContent('Nobody has taken this.')
    expect(waitingRow.querySelector('.sr-only')).toHaveTextContent('Nobody has taken this.')

    // Yellow rows (RESTAURANT_LATE, RIDER_REPORT) have hidden text "Running."
    const lateRow = renderedRows[2] as HTMLElement
    const reportRow = renderedRows[3] as HTMLElement
    expect(lateRow.querySelector('.sr-only')).toHaveTextContent('Running.')
    expect(reportRow.querySelector('.sr-only')).toHaveTextContent('Running.')
  })

  it('calculates and shows minutes from since for every row with since (AC-3)', () => {
    // nowMs is 14:30:00. 14:18:00 is 12 minutes ago.
    const row: DispatchAttentionRowDto = {
      id: 'r-minutes',
      kind: 'WAITING_FOR_RIDER',
      since: '2026-11-09T14:18:00.000Z',
      deliveryId: 'del-m',
      sosId: null,
      issueId: null,
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
      orderReference: 'M1',
      restaurantName: 'Taverna',
      riderName: null,
      customerLabel: 'Petros',
      detail: 'Waiting for rider',
      held: false,
    }

    render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

    expect(screen.getByText('· 12 min')).toBeInTheDocument()
  })

  describe('WAITING_FOR_RIDER and held deliveries (AC-4)', () => {
    it('renders customer and restaurant on second line, and provides Assign Courier button', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-waiting-detail',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-w1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'ORD99',
        restaurantName: 'Gyros King',
        riderName: null,
        customerLabel: 'Yannis K.',
        detail: 'Looking for a courier',
        held: false,
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      // Reference and headline link
      const link = screen.getByRole('link', { name: /#ORD99 · Looking for a courier/ })
      expect(link).toHaveAttribute('href', '/deliveries/del-w1')

      // Second line with customer and restaurant
      expect(screen.getByText('Yannis K. · from Gyros King')).toBeInTheDocument()

      // Assign Courier button
      expect(screen.getByRole('button', { name: /Assign Courier/i })).toBeInTheDocument()
    })

    it('displays held delivery wording "Not offered yet, food ready HH:mm" (AC-4)', () => {
      const heldRow: DispatchAttentionRowDto = {
        id: 'r-held',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-held',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'HELD1',
        restaurantName: 'Bakery',
        riderName: null,
        customerLabel: 'Eleni',
        detail: 'Not offered yet, food ready 16:45',
        held: true,
      }

      render(<AttentionList rows={[heldRow]} more={0} nowMs={nowMs} />)

      expect(screen.getByText(/#HELD1 · Not offered yet, food ready 16:45/)).toBeInTheDocument()
      expect(screen.getByText('Eleni · from Bakery')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Assign Courier/i })).toBeInTheDocument()
    })
  })

  describe('OFFER_UNANSWERED (AC-5)', () => {
    it('shows no minutes when since is null (running deadline / not timed)', () => {
      const rowNoMinutes: DispatchAttentionRowDto = {
        id: 'r-offer-null-since',
        kind: 'OFFER_UNANSWERED',
        since: null, // Spec AC-5: null since means offer deadline running -> no minutes shown
        deliveryId: 'del-off-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'OFF1',
        restaurantName: 'Grill',
        riderName: 'Stefanos',
        customerLabel: 'Takis',
        detail: 'Offered to Stefanos, unanswered',
        held: false,
      }

      render(<AttentionList rows={[rowNoMinutes]} more={0} nowMs={nowMs} />)

      expect(screen.getByText(/#OFF1 · Offered to Stefanos, unanswered/)).toBeInTheDocument()
      // No minutes span rendered
      expect(screen.queryByText(/· \d+ min/)).toBeNull()
      expect(screen.getByText('Takis · from Grill')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Assign Courier/i })).toBeInTheDocument()
    })

    it('shows minutes when since is populated (expired / no deadline)', () => {
      // 10 minutes ago
      const rowWithMinutes: DispatchAttentionRowDto = {
        id: 'r-offer-with-since',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-off-2',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'OFF2',
        restaurantName: 'Grill',
        riderName: 'Stefanos',
        customerLabel: 'Takis',
        detail: 'Offered to Stefanos, unanswered',
        held: false,
      }

      render(<AttentionList rows={[rowWithMinutes]} more={0} nowMs={nowMs} />)

      expect(screen.getByText('· 10 min')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Assign Courier/i })).toBeInTheDocument()
    })
  })

  describe('RIDER_REPORT (AC-7)', () => {
    const reportRow: DispatchAttentionRowDto = {
      id: 'r-report-1',
      kind: 'RIDER_REPORT',
      since: '2026-11-09T14:25:00.000Z',
      deliveryId: 'del-rep-1',
      sosId: null,
      issueId: 'iss-99',
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.Dispatched,
      courierId: 'c-5',
      orderReference: 'REP99',
      restaurantName: 'Cafe',
      riderName: 'Kostas',
      customerLabel: 'Maria',
      detail: 'Kostas reported: Wrong address\nDoorbell broken, customer not answering',
      held: false,
    }

    it('displays headline on first line and report note on its own second line', () => {
      render(<AttentionList rows={[reportRow]} more={0} nowMs={nowMs} />)

      // First line headline
      expect(screen.getByText(/#REP99 · Kostas reported: Wrong address/)).toBeInTheDocument()

      // Second line note
      const note = screen.getByText('Doorbell broken, customer not answering')
      expect(note).toBeInTheDocument()
      expect(note).toHaveClass('whitespace-pre-wrap')

      // Has both Open button and Mark Handled button
      expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/deliveries/del-rep-1')
      expect(screen.getByRole('button', { name: 'Mark Handled' })).toBeInTheDocument()
    })

    it('clicking Mark Handled sends deliveryId and issueId once', async () => {
      render(<AttentionList rows={[reportRow]} more={0} nowMs={nowMs} />)

      const markHandledBtn = screen.getByRole('button', { name: 'Mark Handled' })
      await act(async () => {
        fireEvent.click(markHandledBtn)
        await Promise.resolve()
      })

      expect(mockMarkHandled).toHaveBeenCalledTimes(1)
      expect(mockMarkHandled).toHaveBeenCalledWith({
        deliveryId: 'del-rep-1',
        issueId: 'iss-99',
      })
      expect(mockMarkHandledUnwrap).toHaveBeenCalledTimes(1)
    })

    it('after a successful Mark Handled the button is disabled while the row stays, and a second click sends nothing', async () => {
      mockMarkHandledUnwrap.mockResolvedValueOnce({})

      render(<AttentionList rows={[reportRow]} more={0} nowMs={nowMs} />)

      const markHandledBtn = screen.getByRole('button', { name: 'Mark Handled' })
      expect(markHandledBtn).toBeEnabled()

      // First click: triggers markHandled mutation and sets saved state
      await act(async () => {
        fireEvent.click(markHandledBtn)
        await Promise.resolve()
      })

      expect(mockMarkHandled).toHaveBeenCalledTimes(1)
      expect(mockMarkHandled).toHaveBeenCalledWith({
        deliveryId: 'del-rep-1',
        issueId: 'iss-99',
      })

      // The button is disabled while the row stays on screen
      expect(markHandledBtn).toBeDisabled()
      expect(screen.getByText(/#REP99 · Kostas reported: Wrong address/)).toBeInTheDocument()

      // A second click sends nothing
      await act(async () => {
        fireEvent.click(markHandledBtn)
        await Promise.resolve()
      })

      expect(mockMarkHandled).toHaveBeenCalledTimes(1)
    })

    it('after a failed Mark Handled the button is enabled again', async () => {
      mockMarkHandledUnwrap.mockRejectedValueOnce(new Error('Server error'))

      render(<AttentionList rows={[reportRow]} more={0} nowMs={nowMs} />)

      const markHandledBtn = screen.getByRole('button', { name: 'Mark Handled' })
      expect(markHandledBtn).toBeEnabled()

      await act(async () => {
        fireEvent.click(markHandledBtn)
        await Promise.resolve()
      })

      expect(mockToast).toHaveBeenCalledWith({
        title: 'Could not mark the report handled',
        variant: 'destructive',
      })

      // Button is enabled again after failure
      expect(markHandledBtn).toBeEnabled()
    })

    it('disables Mark Handled button while mutation isLoading is true', () => {
      mockUseMarkDeliveryIssueHandledMutation.mockReturnValue([mockMarkHandled, { isLoading: true }])

      render(<AttentionList rows={[reportRow]} more={0} nowMs={nowMs} />)

      const markHandledBtn = screen.getByRole('button', { name: 'Mark Handled' })
      expect(markHandledBtn).toBeDisabled()
    })

    it('shows destructive toast when markHandled fails', async () => {
      mockMarkHandledUnwrap.mockRejectedValueOnce(new Error('Server error'))

      render(<AttentionList rows={[reportRow]} more={0} nowMs={nowMs} />)

      const markHandledBtn = screen.getByRole('button', { name: 'Mark Handled' })
      await act(async () => {
        fireEvent.click(markHandledBtn)
        await Promise.resolve()
      })

      expect(mockToast).toHaveBeenCalledWith({
        title: 'Could not mark the report handled',
        variant: 'destructive',
      })
    })
  })

  describe('SOS row (AC-8)', () => {
    it('links headline and Open button to /sos/<sosId>', () => {
      const sosRow: DispatchAttentionRowDto = {
        id: 'r-sos-row',
        kind: 'SOS',
        since: '2026-11-09T14:26:00.000Z',
        deliveryId: null,
        sosId: 'sos-incident-7',
        issueId: null,
        threadId: null,
        status: null,
        courierId: 'c-sos',
        orderReference: null,
        restaurantName: null,
        riderName: 'Giannis',
        customerLabel: null,
        detail: 'SOS: Giannis',
        held: false,
      }

      render(<AttentionList rows={[sosRow]} more={0} nowMs={nowMs} />)

      const headlineLink = screen.getByRole('link', { name: /SOS: Giannis/ })
      expect(headlineLink).toHaveAttribute('href', '/sos/sos-incident-7')

      const openBtn = screen.getByRole('link', { name: 'Open' })
      expect(openBtn).toHaveAttribute('href', '/sos/sos-incident-7')
    })
  })

  describe('Unknown kind (AC-9)', () => {
    it('draws a plain row with an Open button and does not throw', () => {
      const unknownRow: DispatchAttentionRowDto = {
        id: 'r-future',
        kind: 'FUTURE_UNKNOWN_KIND' as any,
        since: '2026-11-09T14:27:00.000Z',
        deliveryId: 'del-chat-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.Dispatched,
        courierId: 'c-chat',
        orderReference: 'CHAT1',
        restaurantName: 'Grill',
        riderName: 'Petros',
        customerLabel: 'Maria',
        detail: 'Future event occurred',
        held: false,
      }

      expect(() => {
        render(<AttentionList rows={[unknownRow]} more={0} nowMs={nowMs} />)
      }).not.toThrow()

      expect(screen.getByText(/#CHAT1 · Future event occurred/)).toBeInTheDocument()
      const openBtn = screen.getByRole('link', { name: 'Open' })
      expect(openBtn).toHaveAttribute('href', '/deliveries/del-chat-1')
    })
  })

  describe('UNREAD_MESSAGE row (spec 0034, AC-17)', () => {
    const unreadMessageRow: DispatchAttentionRowDto = {
      id: 'r-chat-unread-1',
      kind: 'UNREAD_MESSAGE',
      since: '2026-11-09T14:20:00.000Z',
      deliveryId: 'del-chat-1',
      sosId: null,
      issueId: null,
      threadId: 'thread-xyz-789',
      status: DeliveryAdminDtoStatusEnum.Dispatched,
      courierId: 'c-chat',
      orderReference: 'CHAT42',
      restaurantName: 'Souvlaki House',
      riderName: 'Petros',
      customerLabel: 'Maria',
      detail: 'Petros sent: Running 5 min late',
      held: false,
    }

    it('draws the icon ground yellow (sr-only "Running.", never red or "Nobody has taken this.")', () => {
      render(<AttentionList rows={[unreadMessageRow]} more={0} nowMs={nowMs} />)

      const rowElement = screen.getByTestId('attention-row')
      const icon = within(rowElement).getByTestId('attention-icon')
      expect(icon).toHaveClass('bg-warning-soft')
      expect(icon).not.toHaveClass('bg-destructive-soft')

      expect(rowElement).toHaveTextContent('Running.')
      expect(rowElement).not.toHaveTextContent('Nobody has taken this.')
    })

    it('draws an "Open Chat" link to /chat/<threadId>', () => {
      render(<AttentionList rows={[unreadMessageRow]} more={0} nowMs={nowMs} />)

      const openChatLink = screen.getByRole('link', { name: 'Open Chat' })
      expect(openChatLink).toBeInTheDocument()
      expect(openChatLink).toHaveAttribute('href', '/chat/thread-xyz-789')
    })

    it('rowHref and headline link go to /chat/<threadId> when threadId is set', () => {
      render(<AttentionList rows={[unreadMessageRow]} more={0} nowMs={nowMs} />)

      const headlineLink = screen.getByRole('link', {
        name: /#CHAT42 · Petros sent: Running 5 min late/,
      })
      expect(headlineLink).toHaveAttribute('href', '/chat/thread-xyz-789')
    })
  })

  describe('Removal request row (spec 0035, AC-6)', () => {
    const removalRow: DispatchAttentionRowDto = {
      id: 'r-removal-1',
      kind: 'REMOVAL_REQUEST',
      since: '2026-11-09T14:25:00.000Z',
      deliveryId: 'del-rem-1',
      sosId: null,
      issueId: null,
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.Dispatched,
      courierId: 'courier-42',
      orderReference: 'REM42',
      restaurantName: 'Souvlaki Bar',
      riderName: 'Giorgos K.',
      customerLabel: 'Eleni P.',
      detail: 'Food already picked up: approving cancels the order\nMoped broke down, cannot finish the delivery',
      held: false,
      removalRequestId: 'rem-req-1',
      pickedUp: true,
    }

    it('draws the row icon ground yellow (words "Running.", never red)', () => {
      render(<AttentionList rows={[removalRow]} more={0} nowMs={nowMs} />)

      const rowElement = screen.getByTestId('attention-row')
      const icon = within(rowElement).getByTestId('attention-icon')
      expect(icon).toHaveClass('bg-warning-soft')
      expect(icon).not.toHaveClass('bg-destructive-soft')

      expect(rowElement).toHaveTextContent('Running.')
      expect(rowElement).not.toHaveTextContent('Nobody has taken this.')
    })

    it('draws detail whole: first line as headline, rider note as second line, including approving cancels order wording', () => {
      render(<AttentionList rows={[removalRow]} more={0} nowMs={nowMs} />)

      // First line / headline inside link
      expect(
        screen.getByRole('link', {
          name: /#REM42 · Food already picked up: approving cancels the order/,
        })
      ).toBeInTheDocument()

      // Second line with rider's note
      expect(
        screen.getByText('Moped broke down, cannot finish the delivery')
      ).toBeInTheDocument()
    })

    it('offers Open, Decline and Approve buttons on REMOVAL_REQUEST', () => {
      render(<AttentionList rows={[removalRow]} more={0} nowMs={nowMs} />)

      expect(screen.getByRole('link', { name: 'Open' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Decline' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    })

    it('no other kind offers Approve or Decline buttons', () => {
      const otherRows: DispatchAttentionRowDto[] = [
        {
          id: 'r-waiting',
          kind: 'WAITING_FOR_RIDER',
          since: '2026-11-09T14:20:00.000Z',
          deliveryId: 'del-1',
          sosId: null,
          issueId: null,
          threadId: null,
          status: DeliveryAdminDtoStatusEnum.AssigningCourier,
          courierId: null,
          orderReference: 'W1',
          restaurantName: 'Grill',
          riderName: null,
          customerLabel: 'Cust',
          detail: 'No courier',
          held: false,
        },
        {
          id: 'r-report',
          kind: 'RIDER_REPORT',
          since: '2026-11-09T14:22:00.000Z',
          deliveryId: 'del-2',
          sosId: null,
          issueId: 'iss-1',
          threadId: null,
          status: DeliveryAdminDtoStatusEnum.Dispatched,
          courierId: 'c1',
          orderReference: 'REP1',
          restaurantName: 'Pizza',
          riderName: 'Rider',
          customerLabel: 'Cust2',
          detail: 'Wrong item reported',
          held: false,
        },
        {
          id: 'r-sos',
          kind: 'SOS',
          since: '2026-11-09T14:24:00.000Z',
          deliveryId: null,
          sosId: 'sos-1',
          issueId: null,
          threadId: null,
          status: null,
          courierId: 'c2',
          orderReference: null,
          restaurantName: null,
          riderName: 'Rider2',
          customerLabel: null,
          detail: 'SOS alert',
          held: false,
        },
      ]

      render(<AttentionList rows={otherRows} more={0} nowMs={nowMs} />)

      expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull()
    })
  })

  describe('Paired delivery indication (spec 0048, AC-12)', () => {
    const pairedDeliveryId = 'del-partner-222222'

    it('renders "Two orders together, with #REF · shortId" when pairedDeliveryId and pairedOrderReference are present', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-paired',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: 'c1',
        orderReference: 'REF1',
        restaurantName: 'Souvlaki Bar',
        riderName: 'Nikos',
        customerLabel: 'Maria P.',
        detail: 'Offered to Nikos',
        held: false,
        pairedDeliveryId,
        pairedOrderReference: 'REF2',
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      const pairNotice = screen.getByTestId('attention-pair')
      expect(pairNotice).toBeInTheDocument()
      expect(pairNotice).toHaveTextContent('Two orders together, with #REF2 · 222222')

      const link = within(pairNotice).getByRole('link', { name: '#REF2 · 222222' })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', `/deliveries/${pairedDeliveryId}`)
      expect(link).toHaveAttribute('title', pairedDeliveryId)
    })

    it('renders "Two orders together, with delivery shortId" when pairedOrderReference is null', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-paired-noref',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: 'c1',
        orderReference: 'REF1',
        restaurantName: 'Souvlaki Bar',
        riderName: 'Nikos',
        customerLabel: 'Maria P.',
        detail: 'Offered to Nikos',
        held: false,
        pairedDeliveryId,
        pairedOrderReference: null,
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      const pairNotice = screen.getByTestId('attention-pair')
      expect(pairNotice).toBeInTheDocument()
      expect(pairNotice).toHaveTextContent('Two orders together, with delivery 222222')

      const link = within(pairNotice).getByRole('link', { name: 'delivery 222222' })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', `/deliveries/${pairedDeliveryId}`)
      expect(link).toHaveAttribute('title', pairedDeliveryId)
    })

    it('renders "Two orders together, with delivery shortId" when pairedOrderReference is empty string', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-paired-emptyref',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: 'c1',
        orderReference: 'REF1',
        restaurantName: 'Souvlaki Bar',
        riderName: 'Nikos',
        customerLabel: 'Maria P.',
        detail: 'Offered to Nikos',
        held: false,
        pairedDeliveryId,
        pairedOrderReference: '',
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      const pairNotice = screen.getByTestId('attention-pair')
      expect(pairNotice).toBeInTheDocument()
      expect(pairNotice).toHaveTextContent('Two orders together, with delivery 222222')

      const link = within(pairNotice).getByRole('link', { name: 'delivery 222222' })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', `/deliveries/${pairedDeliveryId}`)
      expect(link).toHaveAttribute('title', pairedDeliveryId)
    })

    it('does not render attention-pair when pairedDeliveryId is absent or null', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-single',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: 'c1',
        orderReference: 'REF1',
        restaurantName: 'Souvlaki Bar',
        riderName: 'Nikos',
        customerLabel: 'Maria P.',
        detail: 'Offered to Nikos',
        held: false,
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      expect(screen.queryByTestId('attention-pair')).toBeNull()
    })

    it('renders "One more order on the way, added to the job #REF · shortId" when row.addOn is true and pairedOrderReference is present (spec 0048, row 81, AC-12)', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-addon',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-addon-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: 'c1',
        orderReference: 'REF-ADDON',
        restaurantName: 'Souvlaki Bar',
        riderName: 'Nikos',
        customerLabel: 'Maria P.',
        detail: 'Offered to Nikos',
        held: false,
        pairedDeliveryId,
        pairedOrderReference: 'REF-JOB',
        addOn: true,
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      const pairNotice = screen.getByTestId('attention-pair')
      expect(pairNotice).toBeInTheDocument()
      expect(pairNotice).toHaveTextContent('One more order on the way, added to the job #REF-JOB · 222222')

      const link = within(pairNotice).getByRole('link', { name: '#REF-JOB · 222222' })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', `/deliveries/${pairedDeliveryId}`)
      expect(link).toHaveAttribute('title', pairedDeliveryId)
    })

    it('renders "One more order on the way, added to the job delivery shortId" when row.addOn is true and pairedOrderReference is null (spec 0048, row 81, AC-12)', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-addon-noref',
        kind: 'OFFER_UNANSWERED',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-addon-2',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: 'c1',
        orderReference: null,
        restaurantName: 'Souvlaki Bar',
        riderName: 'Nikos',
        customerLabel: 'Maria P.',
        detail: 'Offered to Nikos',
        held: false,
        pairedDeliveryId,
        pairedOrderReference: null,
        addOn: true,
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      const pairNotice = screen.getByTestId('attention-pair')
      expect(pairNotice).toBeInTheDocument()
      expect(pairNotice).toHaveTextContent('One more order on the way, added to the job delivery 222222')

      const link = within(pairNotice).getByRole('link', { name: 'delivery 222222' })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', `/deliveries/${pairedDeliveryId}`)
      expect(link).toHaveAttribute('title', pairedDeliveryId)
    })
  })

  describe('Stuck offers and Withdraw button (spec 0069, AC-2, AC-3)', () => {
    const baseOfferRow: DispatchAttentionRowDto = {
      id: 'r-offer-69',
      kind: 'OFFER_UNANSWERED',
      since: '2026-11-09T14:15:00.000Z', // 15 min before nowMs
      deliveryId: 'del-stuck-1',
      sosId: null,
      issueId: null,
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
      offeredCourierId: 'c-offered-1',
      offeredRiderHasJob: false,
      stuck: false,
      orderReference: 'STK1',
      restaurantName: 'Souvlaki Bar',
      riderName: 'Nikos',
      customerLabel: 'Maria P.',
      detail: 'Offered to Nikos, unanswered',
      detailCode: 'OFFERED',
      detailParams: { rider: 'Nikos' },
      held: false,
    }

    it('renders Withdraw beside Assign on single, pair, and add-on OFFER_UNANSWERED rows, and never on other kinds (AC-3)', () => {
      const rows: DispatchAttentionRowDto[] = [
        { ...baseOfferRow, id: 'r-single', deliveryId: 'del-single' },
        {
          ...baseOfferRow,
          id: 'r-pair',
          deliveryId: 'del-pair',
          stuck: true,
          pairedDeliveryId: 'del-pair-other',
          pairedOrderReference: 'P2',
          detailCode: 'STUCK_OFFER_PAIR',
          detailParams: { rider: 'Nikos', otherOrder: '#P2' },
        },
        {
          ...baseOfferRow,
          id: 'r-addon',
          deliveryId: 'del-addon',
          stuck: true,
          addOn: true,
          pairedDeliveryId: 'del-job',
          pairedOrderReference: 'J1',
          detailCode: 'STUCK_OFFER_ADD_ON',
          detailParams: { rider: 'Nikos', job: '#J1' },
        },
        {
          id: 'r-waiting',
          kind: 'WAITING_FOR_RIDER',
          since: '2026-11-09T14:20:00.000Z',
          deliveryId: 'del-wait',
          sosId: null,
          issueId: null,
          threadId: null,
          status: DeliveryAdminDtoStatusEnum.AssigningCourier,
          courierId: null,
          orderReference: 'W1',
          restaurantName: 'Grill',
          riderName: null,
          customerLabel: 'Kostas',
          detail: 'Waiting for rider',
          held: false,
        },
        {
          id: 'r-sos',
          kind: 'SOS',
          since: '2026-11-09T14:25:00.000Z',
          deliveryId: null,
          sosId: 'sos-1',
          issueId: null,
          threadId: null,
          status: null,
          courierId: 'c-1',
          orderReference: null,
          restaurantName: null,
          riderName: 'Giorgos',
          customerLabel: null,
          detail: 'SOS: Giorgos',
          held: false,
        },
      ]

      render(<AttentionList rows={rows} more={0} nowMs={nowMs} />)
      const renderedRows = screen.getAllByTestId('attention-row')
      expect(renderedRows).toHaveLength(5)

      // Single, pair, and add-on OFFER_UNANSWERED rows all have Assign Courier and Withdraw offer.
      for (const idx of [0, 1, 2]) {
        const rowEl = renderedRows[idx] as HTMLElement
        expect(within(rowEl).getByRole('button', { name: /Assign Courier/i })).toBeInTheDocument()
        expect(within(rowEl).getByRole('button', { name: 'Withdraw offer' })).toBeInTheDocument()
      }

      // WAITING_FOR_RIDER and SOS rows do NOT have Withdraw offer.
      expect(within(renderedRows[3] as HTMLElement).queryByRole('button', { name: 'Withdraw offer' })).toBeNull()
      expect(within(renderedRows[4] as HTMLElement).queryByRole('button', { name: 'Withdraw offer' })).toBeNull()
    })

    it('passes offeredCourierId as expectedCourierId to WithdrawOfferDialog: allows matching offer and refuses if offer went to another rider (AC-3, review Major)', async () => {
      // 1. Happy path: loaded delivery's open offer is still to row.offeredCourierId
      mockLoadDelivery.mockReturnValueOnce({
        unwrap: () =>
          Promise.resolve({
            id: 'del-stuck-1',
            status: 'ASSIGNING_COURIER',
            courierId: null,
            matchedCourierId: 'c-offered-1',
            offeredAt: new Date('2026-11-09T14:15:00.000Z'),
            offerGroupId: 'og-1',
            offeredRiderHasJob: false,
          } as unknown as DeliveryAdminDto),
      })
      mockWithdrawOffer.mockReturnValueOnce({
        unwrap: () => Promise.resolve({ id: 'del-stuck-1', matchedCourierId: null, offeredAt: null }),
      })

      const { unmount } = render(<AttentionList rows={[baseOfferRow]} more={0} nowMs={nowMs} />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      await waitFor(() => {
        expect(mockLoadDelivery).toHaveBeenCalledWith({ id: 'del-stuck-1' })
      })
      const withdrawBtn = await screen.findByRole('button', { name: 'Withdraw' })
      await waitFor(() => expect(withdrawBtn).toBeEnabled())
      // Pair note shown because loaded delivery has offerGroupId
      expect(screen.getByRole('note')).toHaveTextContent(
        'The other order of this offer stays offered to the rider alone.'
      )

      fireEvent.click(withdrawBtn)
      await waitFor(() => {
        expect(mockWithdrawOffer).toHaveBeenCalledWith({
          deliveryId: 'del-stuck-1',
          courierId: 'c-offered-1',
          offeredAt: '2026-11-09T14:15:00.000Z',
        })
      })
      unmount()

      // 2. Failure / race path: loaded delivery is now offered to a DIFFERENT rider
      mockLoadDelivery.mockReturnValueOnce({
        unwrap: () =>
          Promise.resolve({
            id: 'del-stuck-1',
            status: 'ASSIGNING_COURIER',
            courierId: null,
            matchedCourierId: 'c-different-rider',
            offeredAt: new Date('2026-11-09T14:29:55.000Z'),
            offerGroupId: null,
            offeredRiderHasJob: false,
          } as unknown as DeliveryAdminDto),
      })

      render(<AttentionList rows={[baseOfferRow]} more={0} nowMs={nowMs} />)
      fireEvent.click(screen.getByRole('button', { name: 'Withdraw offer' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This offer is no longer open, or it went to another rider. Look at the order again.'
      )
      expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
      expect(mockWithdrawOffer).toHaveBeenCalledTimes(1)
    })

    it('marks a stuck offer row red (red icon ground, sr-only red, data-stuck="true") and keeps a non-stuck offer yellow (AC-2)', () => {
      const stuckRow: DispatchAttentionRowDto = {
        ...baseOfferRow,
        id: 'r-stuck',
        stuck: true,
        detail: 'Stuck offer: Nikos has not answered',
        detailCode: 'STUCK_OFFER',
        detailParams: { rider: 'Nikos' },
      }
      const normalOfferRow: DispatchAttentionRowDto = {
        ...baseOfferRow,
        id: 'r-normal-offer',
        stuck: false,
      }

      render(<AttentionList rows={[stuckRow, normalOfferRow]} more={0} nowMs={nowMs} />)
      const renderedRows = screen.getAllByTestId('attention-row')
      expect(renderedRows).toHaveLength(2)

      // Stuck row is red with data-stuck="true"
      const stuckEl = renderedRows[0] as HTMLElement
      expect(stuckEl).toHaveAttribute('data-stuck', 'true')
      const stuckIcon = stuckEl.querySelector('[data-testid="attention-icon"]')
      expect(stuckIcon).toHaveClass('bg-destructive-soft')
      expect(stuckIcon).not.toHaveClass('bg-warning-soft')
      expect(stuckEl.querySelector('.sr-only')).toHaveTextContent('Nobody has taken this.')
      expect(stuckEl).toHaveTextContent('Stuck offer: Nikos has not answered')

      // Non-stuck OFFER_UNANSWERED row stays yellow with no data-stuck
      const normalEl = renderedRows[1] as HTMLElement
      expect(normalEl).not.toHaveAttribute('data-stuck')
      const normalIcon = normalEl.querySelector('[data-testid="attention-icon"]')
      expect(normalIcon).toHaveClass('bg-warning-soft')
      expect(normalIcon).not.toHaveClass('bg-destructive-soft')
      expect(normalEl.querySelector('.sr-only')).toHaveTextContent('Running.')
    })

    it('renders stuck row headlines in Greek using STUCK_OFFER, STUCK_OFFER_PAIR, and STUCK_OFFER_ADD_ON codes (AC-2, AC-7)', () => {
      const rows: DispatchAttentionRowDto[] = [
        {
          ...baseOfferRow,
          id: 'r-el-1',
          stuck: true,
          detailCode: 'STUCK_OFFER',
          detailParams: { rider: 'Νίκος' },
        },
        {
          ...baseOfferRow,
          id: 'r-el-2',
          stuck: true,
          detailCode: 'STUCK_OFFER_PAIR',
          detailParams: { rider: 'Νίκος', otherOrder: '#ORD2' },
        },
        {
          ...baseOfferRow,
          id: 'r-el-3',
          stuck: true,
          detailCode: 'STUCK_OFFER_ADD_ON',
          detailParams: { rider: 'Νίκος', job: '#JOB1' },
        },
      ]

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <AttentionList rows={rows} more={0} nowMs={nowMs} />
        </I18nextProvider>
      )

      const renderedRows = screen.getAllByTestId('attention-row')
      expect(renderedRows[0]).toHaveTextContent('Κολλημένη πρόταση: Νίκος, χωρίς απάντηση')
      expect(renderedRows[0]?.querySelector('.sr-only')).toHaveTextContent('Δεν το έχει αναλάβει κανείς.')
      expect(renderedRows[1]).toHaveTextContent('Κολλημένη πρόταση: Νίκος, μαζί με την παραγγελία #ORD2, χωρίς απάντηση')
      expect(renderedRows[2]).toHaveTextContent('Κολλημένη πρόταση: Νίκος, μία ακόμα παραγγελία με την παραγγελία #JOB1, χωρίς απάντηση')
    })

    it('shows minutes on a stuck row under 24 hours and "since <date>" (EN / EL) when 24 hours or older (AC-2)', () => {
      // 1. Stuck row 23h59m (1439 min) ago -> still shows minutes
      const almostDaySince = new Date(nowMs - 1439 * 60_000).toISOString()
      const almostDayRow: DispatchAttentionRowDto = {
        ...baseOfferRow,
        id: 'r-stuck-under-day',
        stuck: true,
        since: almostDaySince,
      }

      // 2. Stuck row 8 days ago -> shows "· since <formatted date>", NOT raw minutes
      const eightDaysSince = new Date(nowMs - 8 * 24 * 60 * 60_000).toISOString()
      const eightDaysRow: DispatchAttentionRowDto = {
        ...baseOfferRow,
        id: 'r-stuck-8-days',
        stuck: true,
        since: eightDaysSince,
      }

      // 3. Non-stuck row 8 days ago -> shows raw minutes, not "since"
      const nonStuckOldRow: DispatchAttentionRowDto = {
        ...baseOfferRow,
        id: 'r-not-stuck-8-days',
        stuck: false,
        since: eightDaysSince,
      }

      const { unmount } = render(
        <AttentionList rows={[almostDayRow, eightDaysRow, nonStuckOldRow]} more={0} nowMs={nowMs} />
      )
      const renderedRows = screen.getAllByTestId('attention-row')

      // Row 255: a wait over an hour reads in hours and minutes, not "1439 min".
      expect(renderedRows[0]).toHaveTextContent('· 23 h 59 min')
      expect(renderedRows[0]).not.toHaveTextContent('1439')
      expect(renderedRows[0]).not.toHaveTextContent('since')

      const expectedEnDate = formatDateTime(eightDaysSince, 'en')
      expect(renderedRows[1]).toHaveTextContent(`· since ${expectedEnDate}`)
      expect(renderedRows[1]).not.toHaveTextContent('11520 min')

      // Row 255: past a day, in days and hours.
      expect(renderedRows[2]).toHaveTextContent('· 8 d 0 h')
      expect(renderedRows[2]).not.toHaveTextContent('11520')
      expect(renderedRows[2]).not.toHaveTextContent('since')
      unmount()

      // Greek reader for the 8-day stuck row
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <AttentionList rows={[eightDaysRow]} more={0} nowMs={nowMs} />
        </I18nextProvider>
      )
      const expectedElDate = formatDateTime(eightDaysSince, 'el')
      expect(screen.getByTestId('attention-row')).toHaveTextContent(`· από ${expectedElDate}`)
    })
  })

  describe('Row 264: attention row keeps words readable before wrapping actions', () => {
    // Spec 0101 (AC-5): the buttons now stand under the words, from the left, so they cannot squeeze them at all.
    it('puts the words over the action buttons in one column, so buttons never squeeze the words', () => {
      const row: DispatchAttentionRowDto = {
        id: 'r-wrap',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:20:00.000Z',
        deliveryId: 'del-wrap-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'ORD-9',
        restaurantName: 'Souvlaki Bar',
        riderName: null,
        customerLabel: 'Nikos P.',
        detail: 'Offer stuck without answer for a long time',
        held: false,
      }

      render(<AttentionList rows={[row]} more={0} nowMs={nowMs} />)

      // The row is the icon and, beside it, one column: [0] the words, [1] the buttons.
      const column = screen.getByTestId('attention-icon').nextElementSibling as HTMLElement
      expect(column).toHaveClass('min-w-0', 'flex-1')
      expect(column).not.toHaveClass('flex')

      const children = Array.from(column.children)
      expect(children).toHaveLength(2)

      const wordsBlock = children[0] as HTMLElement
      const actionsBlock = children[1] as HTMLElement

      expect(wordsBlock).toHaveClass('min-w-0')
      expect(within(wordsBlock).getByText(/Offer stuck without answer/i)).toBeInTheDocument()

      expect(actionsBlock).toHaveClass('flex', 'flex-wrap')
      expect(actionsBlock).not.toHaveClass('ml-auto', 'justify-end')
      expect(within(actionsBlock).getByRole('button', { name: 'Assign courier' })).toBeInTheDocument()
    })
  })

  // Row 255 (Done when: "durations in days and hours"): a row's wait reads in hours past an hour, in both languages.
  describe('Row 255: a row wait in hours and days', () => {
    const waitingRow = (minutesAgo: number): DispatchAttentionRowDto => ({
      id: `r-wait-${minutesAgo}`,
      kind: 'WAITING_FOR_RIDER',
      since: new Date(nowMs - minutesAgo * 60_000).toISOString(),
      deliveryId: 'del-1',
      sosId: null,
      issueId: null,
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
      orderReference: 'REF1',
      restaurantName: 'Souvlaki Bar',
      riderName: null,
      customerLabel: 'Nikos P.',
      detail: 'Looking for a courier',
      held: false,
    })

    it('in English: "· 45 min", "· 5 h 07 min", "· 2 d 3 h"', () => {
      render(<AttentionList rows={[waitingRow(45), waitingRow(307), waitingRow(2 * 1440 + 180)]} more={0} nowMs={nowMs} />)
      const rows = screen.getAllByTestId('attention-row')
      expect(rows[0]).toHaveTextContent('· 45 min')
      expect(rows[1]).toHaveTextContent('· 5 h 07 min')
      expect(rows[1]).not.toHaveTextContent('307')
      expect(rows[2]).toHaveTextContent('· 2 d 3 h')
    })

    it('in Greek: "· 5 ώρ. 07 λεπ."', () => {
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <AttentionList rows={[waitingRow(307)]} more={0} nowMs={nowMs} />
        </I18nextProvider>
      )
      expect(screen.getByTestId('attention-row')).toHaveTextContent('· 5 ώρ. 07 λεπ.')
    })
  })
})

// Row 397: the prefix, the link to the other order, and the sentence that names it.
describe('AttentionList names orders as every screen does (row 397)', () => {
  beforeEach(() => {
    jest.mocked(useMarkDeliveryIssueHandledMutation).mockReturnValue([jest.fn(), { isLoading: false }] as any)
    jest.mocked(useLazyGetDeliveryQuery).mockReturnValue([jest.fn(), { isFetching: false }] as any)
    jest.mocked(useWithdrawOfferMutation).mockReturnValue([jest.fn(), { isLoading: false }] as any)
    jest.mocked(useToast).mockReturnValue({ toast: jest.fn() } as any)
  })

  const nowMs = new Date('2026-11-09T14:30:00.000Z').getTime()
  const show = (language: 'en' | 'el', overrides: Record<string, unknown>) => {
    const row = {
      id: 'r-pair',
      kind: 'OFFERED_UNANSWERED',
      since: '2026-11-09T14:20:00.000Z',
      deliveryId: 'del-first-000001',
      sosId: null,
      issueId: null,
      threadId: null,
      status: DeliveryAdminDtoStatusEnum.AssigningCourier,
      courierId: null,
      orderReference: 'ORD-1',
      restaurantName: 'Pizza Mia',
      riderName: 'Ana',
      customerLabel: 'Maria',
      detail: 'Stored English',
      held: false,
      ...overrides,
    } as unknown as DispatchAttentionRowDto
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <AttentionList rows={[row]} more={0} nowMs={nowMs} />
      </I18nextProvider>,
    )
  }

  it.each([
    ['OFFERED_PAIR', 'otherOrder'],
    ['OFFERED_ADD_ON', 'job'],
    ['OFFERED_ADD_ON_NO_FIGURES', 'job'],
  ])('%s names the other order by its number and short code, in both languages', (detailCode, param) => {
    for (const language of ['en', 'el'] as const) {
      const { container, unmount } = show(language, {
        detailCode,
        detailParams: { rider: 'Ana', [param]: SPLIT_REFERENCE, extraKm: 1, extraMinutes: 3 },
        pairedDeliveryId: LEG_ID,
        pairedOrderReference: SPLIT_REFERENCE,
      })
      expect(container).toHaveTextContent(createI18n(language).t(`server.board.${detailCode}`, {
        rider: 'Ana', [param]: 'T358-B · nxykvk', extraKm: 1, extraMinutes: 3,
      }))
      expect(screen.getByRole('link', { name: '#T358-B · nxykvk' })).toHaveAttribute('href', `/deliveries/${LEG_ID}`)
      expectNoMachineId(container.textContent)
      unmount()
    }
  })

  it('the prefix of a split leg has its short code; a paired bare id is named by the short code alone', () => {
    const { container } = show('en', {
      deliveryId: LEG_ID,
      orderReference: SPLIT_REFERENCE,
      detailCode: 'OFFERED_PAIR',
      detailParams: { rider: 'Ana', otherOrder: QUOTE_ID },
      pairedDeliveryId: BARE_ID,
      pairedOrderReference: QUOTE_ID,
    })
    expect(container).toHaveTextContent('#T358-B · nxykvk · ')
    expect(container).toHaveTextContent('together with q2w3er')
    expectNoMachineId(container.textContent)
  })

  it('an ordinary reference reads as before', () => {
    const { container } = show('en', {
      detailCode: 'OFFERED_PAIR',
      detailParams: { rider: 'Ana', otherOrder: 'ORD-2' },
      pairedDeliveryId: 'del-second-000002',
      pairedOrderReference: 'ORD-2',
    })
    expect(container).toHaveTextContent('#ORD-1 · ')
    expect(container).toHaveTextContent('together with ORD-2')
    expect(screen.getByRole('link', { name: '#ORD-2 · 000002' })).toBeInTheDocument()
  })
})
