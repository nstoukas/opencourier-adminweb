import React from 'react'
import { act, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { DispatchPage } from './DispatchPage'
import { useGetDispatchBoardQuery } from '../../api/dispatchBoardApi'
import { useGetInstanceConfigQuery } from '../../api/configApi'
import { usePageVisible } from '../../hooks/usePageVisible'
import type { DispatchBoardDto } from '@/backend-admin-sdk'
import { DeliveryAdminDtoStatusEnum } from '@/backend-admin-sdk'

jest.mock('next/dynamic', () => () => {
  return function MockDispatchMap({ map }: any) {
    return <div data-testid="dispatch-map" data-couriers-count={map?.couriers?.length} />
  }
})

jest.mock('../../api/dispatchBoardApi', () => ({
  useGetDispatchBoardQuery: jest.fn(),
}))

jest.mock('../../api/deliveriesApi', () => ({
  useMarkDeliveryIssueHandledMutation: jest.fn(() => [jest.fn(), { isLoading: false }]),
  useAssignDeliveryToCourierMutation: jest.fn(() => [jest.fn(), { isLoading: false }]),
}))

jest.mock('../../api/couriersApi', () => ({
  useGetAllCouriersQuery: jest.fn(() => ({ data: [], isLoading: false })),
}))

jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigQuery: jest.fn(),
}))

jest.mock('../../hooks/usePageVisible', () => ({
  usePageVisible: jest.fn(),
}))

const mockUseGetDispatchBoardQuery = useGetDispatchBoardQuery as jest.Mock
const mockUseGetInstanceConfigQuery = useGetInstanceConfigQuery as jest.Mock
const mockUsePageVisible = usePageVisible as jest.Mock

describe('DispatchPage (spec 0034, AC-1, AC-2, AC-11, AC-15, AC-16)', () => {
  const mockRefetch = jest.fn()

  const defaultBoardData: DispatchBoardDto = {
    generatedAt: '2026-11-09T14:30:00.000Z',
    cards: {
      active: { total: 5, toPickup: 3, toDropoff: 2 },
      waiting: { total: 2, oldestWaitingMinutes: 14 },
      couriers: { total: 6, busy: 4, free: 2, lastCall: 0 },
      deliveredToday: { total: 18, medianMinutes: 28 },
    },
    attention: [
      {
        id: 'row-1',
        kind: 'WAITING_FOR_RIDER',
        since: '2026-11-09T14:16:00.000Z',
        deliveryId: 'del-1',
        sosId: null,
        issueId: null,
        threadId: null,
        status: DeliveryAdminDtoStatusEnum.AssigningCourier,
        courierId: null,
        orderReference: 'ORD1',
        restaurantName: 'Grill',
        riderName: null,
        customerLabel: 'Maria',
        detail: 'Looking for a courier',
        held: false,
      },
    ],
    attentionMore: 0,
    map: {
      couriers: [
        {
          id: 'c1',
          name: 'Courier 1',
          latitude: 39.36,
          longitude: 22.94,
          state: 'BUSY',
          carrying: [],
        },
      ],
      waitingDeliveries: [],
    },
    dispatchStop: { active: false, until: null },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockUsePageVisible.mockReturnValue(true)
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: { details: { region: { type: 'Polygon', coordinates: [] } } },
    })
    mockUseGetDispatchBoardQuery.mockReturnValue({
      data: defaultBoardData,
      isError: false,
      refetch: mockRefetch,
      fulfilledTimeStamp: Date.now(),
    })
  })

  describe('AC-1: Page header, title, and navigation', () => {
    it('renders exactly one h1 "Dispatch", the "live, updated N s ago" subtitle, and All Deliveries link', () => {
      render(<DispatchPage />)

      // Exactly one h1 with text Dispatch
      const headings = screen.getAllByRole('heading', { level: 1 })
      expect(headings).toHaveLength(1)
      expect(headings[0]).toHaveTextContent('Dispatch')

      // Subtitle line
      expect(screen.getByText(/live, updated \d+ s ago/)).toBeInTheDocument()

      // "All Deliveries" button links to /deliveries
      const allDeliveriesLink = screen.getByRole('link', { name: 'All Deliveries' })
      expect(allDeliveriesLink).toHaveAttribute('href', '/deliveries')
    })

    it('reads "live, updated 40 s ago" on the very first render when fulfilledTimeStamp is 40 seconds in the past', () => {
      jest.useFakeTimers()
      const baseTime = new Date('2026-11-09T14:30:40.000Z').getTime()
      jest.setSystemTime(baseTime)

      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: defaultBoardData,
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: baseTime - 40_000,
      })

      render(<DispatchPage />)

      // Must read 40 s ago on the very first render, never 0 s
      expect(screen.getByText('live, updated 40 s ago')).toBeInTheDocument()
      expect(screen.queryByText('live, updated 0 s ago')).toBeNull()

      jest.useRealTimers()
    })
  })

  describe('AC-2: Four totals cards', () => {
    it('renders server figures for all 4 cards correctly with waiting card tinted when waiting > 0', () => {
      render(<DispatchPage />)

      // 1. Active deliveries card
      const activeCard = screen.getByTestId('stat-Active deliveries')
      expect(activeCard).toHaveTextContent('5')
      expect(activeCard).toHaveTextContent('3 to pickup · 2 to dropoff')

      // 2. Waiting for a courier card (total 2 > 0 -> tinted with bg-warning-soft)
      const waitingCard = screen.getByTestId('stat-Waiting for a courier')
      expect(waitingCard).toHaveTextContent('2')
      expect(waitingCard).toHaveTextContent('Oldest waiting 14 min')
      expect(waitingCard).toHaveClass('bg-warning-soft')

      // 3. Couriers online card
      const couriersCard = screen.getByTestId('stat-Couriers online')
      expect(couriersCard).toHaveTextContent('6')
      expect(couriersCard).toHaveTextContent('4 busy · 2 free · 0 on Last Call')

      // 4. Delivered today card
      const deliveredCard = screen.getByTestId('stat-Delivered today')
      expect(deliveredCard).toHaveTextContent('18')
      expect(deliveredCard).toHaveTextContent('Median 28 min door to door')
    })

    it('waiting card has NO warning tint and shows "Nothing waiting" when waiting is 0', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            waiting: { total: 0, oldestWaitingMinutes: null },
          },
        },
        isError: false,
        refetch: mockRefetch,
      })

      render(<DispatchPage />)

      const waitingCard = screen.getByTestId('stat-Waiting for a courier')
      expect(waitingCard).toHaveTextContent('0')
      expect(waitingCard).toHaveTextContent('Nothing waiting')
      expect(waitingCard).not.toHaveClass('bg-warning-soft')
    })

    it('delivered today card shows "No deliveries yet" when medianMinutes is null', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            deliveredToday: { total: 0, medianMinutes: null },
          },
        },
        isError: false,
        refetch: mockRefetch,
      })

      render(<DispatchPage />)

      const deliveredCard = screen.getByTestId('stat-Delivered today')
      expect(deliveredCard).toHaveTextContent('0')
      expect(deliveredCard).toHaveTextContent('No deliveries yet')
    })
  })

  describe('AC-11: Map legend and Live map card', () => {
    it('renders Live map card header with Free, Busy, and Waiting legend items', () => {
      render(<DispatchPage />)

      expect(screen.getByText('Live map')).toBeInTheDocument()

      const legend = screen.getByRole('list', { name: 'Map legend' })
      expect(legend).toBeInTheDocument()
      expect(legend).toHaveTextContent('Free')
      expect(legend).toHaveTextContent('Busy')
      expect(legend).toHaveTextContent('Waiting')
    })
  })

  describe('AC-15: Polling, visibility, and empty/error states', () => {
    it('shows skeleton and no alert when there is no data and no error', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: undefined,
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: undefined,
      })

      render(<DispatchPage />)

      expect(screen.getByTestId('dispatch-skeleton')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByText("Can't reach the server")).toBeNull()
    })

    it('shows alert reading "Can\'t reach the server" and no skeleton when there is no data and isError is true', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: undefined,
        isError: true,
        refetch: mockRefetch,
        fulfilledTimeStamp: undefined,
      })

      render(<DispatchPage />)

      const alert = screen.getByRole('alert')
      expect(alert).toBeInTheDocument()
      expect(alert).toHaveTextContent("Can't reach the server")
      expect(alert).toHaveTextContent('Trying again every 10 seconds.')
      expect(screen.queryByTestId('dispatch-skeleton')).toBeNull()
    })

    it('passes pollingInterval of 10000 ms when page is visible, and 0 ms when hidden', () => {
      // 1. Tab visible
      mockUsePageVisible.mockReturnValue(true)
      const { rerender } = render(<DispatchPage />)

      expect(mockUseGetDispatchBoardQuery).toHaveBeenCalledWith(undefined, {
        pollingInterval: 10_000,
        refetchOnMountOrArgChange: true,
      })

      // 2. Tab hidden
      mockUsePageVisible.mockReturnValue(false)
      rerender(<DispatchPage />)

      expect(mockUseGetDispatchBoardQuery).toHaveBeenCalledWith(undefined, {
        pollingInterval: 0,
        refetchOnMountOrArgChange: true,
      })
    })

    it('calls useGetDispatchBoardQuery with refetchOnMountOrArgChange: true', () => {
      render(<DispatchPage />)
      expect(mockUseGetDispatchBoardQuery).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ refetchOnMountOrArgChange: true }),
      )
    })

    it('triggers immediate refetch when tab comes back from background', () => {
      // Initially tab is visible and loads data
      mockUsePageVisible.mockReturnValue(true)
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: defaultBoardData,
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: undefined,
      })
      const { rerender } = render(<DispatchPage />)

      expect(mockRefetch).not.toHaveBeenCalled()

      // Data arrives with fulfilledTimeStamp
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: defaultBoardData,
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })
      rerender(<DispatchPage />)

      expect(mockRefetch).not.toHaveBeenCalled()

      // User hides tab
      mockUsePageVisible.mockReturnValue(false)
      rerender(<DispatchPage />)

      // User returns to tab: immediately refetches rather than waiting 10 s
      mockUsePageVisible.mockReturnValue(true)
      rerender(<DispatchPage />)

      expect(mockRefetch).toHaveBeenCalledTimes(1)
    })

    it('renders "No riders working right now" when map.couriers is empty', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          map: { couriers: [], waitingDeliveries: [] },
        },
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      render(<DispatchPage />)

      expect(screen.getByText('No riders working right now')).toBeInTheDocument()
    })

    it('keeps last good data on poll error and turns to "Can\'t reach the server" past 30 s', () => {
      jest.useFakeTimers()
      const baseTime = new Date('2026-11-09T14:30:00.000Z').getTime()
      jest.setSystemTime(baseTime)

      // Initial successful load
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: defaultBoardData,
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: baseTime,
      })

      const { rerender } = render(<DispatchPage />)

      expect(screen.getByText('live, updated 0 s ago')).toBeInTheDocument()
      expect(screen.getByTestId('stat-Active deliveries')).toHaveTextContent('5')

      // Subsequent poll fails: RTK Query keeps previous data, but sets isError: true
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: defaultBoardData,
        isError: true,
        refetch: mockRefetch,
        fulfilledTimeStamp: baseTime,
      })

      rerender(<DispatchPage />)

      // Data is still on screen (not replaced by error screen or blank)
      expect(screen.getByTestId('stat-Active deliveries')).toHaveTextContent('5')

      // Advance 10 seconds: error has lasted 10s <= 30s -> keeps counting seconds
      act(() => {
        jest.advanceTimersByTime(10_000)
      })

      expect(screen.getByText('live, updated 10 s ago')).toBeInTheDocument()

      // Advance past 30 seconds (total 35s): reads "Can't reach the server"
      act(() => {
        jest.advanceTimersByTime(25_000)
      })

      expect(screen.getByText("Can't reach the server")).toBeInTheDocument()

      // Data still remains on screen!
      expect(screen.getByTestId('stat-Active deliveries')).toHaveTextContent('5')

      jest.useRealTimers()
    })
  })

  describe('AC-16: Dispatch stop alert', () => {
    it('renders Alert "Dispatch is stopped" with formatted Athens until time when stop is active', () => {
      // 14:00 UTC generatedAt, 16:00 UTC until. In November (EET, UTC+2), 16:00 UTC is 18:00 in Athens.
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          generatedAt: '2026-11-09T14:00:00.000Z',
          dispatchStop: {
            active: true,
            until: '2026-11-09T16:00:00.000Z',
          },
        },
        isError: false,
        refetch: mockRefetch,
      })

      render(<DispatchPage />)

      expect(screen.getByText('Dispatch is stopped')).toBeInTheDocument()
      expect(screen.getByText('Until 18:00.')).toBeInTheDocument()
    })

    it('renders Alert with "Until an admin restarts it." when until is null', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          dispatchStop: {
            active: true,
            until: null,
          },
        },
        isError: false,
        refetch: mockRefetch,
      })

      render(<DispatchPage />)

      expect(screen.getByText('Dispatch is stopped')).toBeInTheDocument()
      expect(screen.getByText('Until an admin restarts it.')).toBeInTheDocument()
    })

    it('does not render dispatch stop Alert when active is false', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          dispatchStop: {
            active: false,
            until: null,
          },
        },
        isError: false,
        refetch: mockRefetch,
      })

      render(<DispatchPage />)

      expect(screen.queryByText('Dispatch is stopped')).toBeNull()
    })
  })

  describe('Row 221: Couriers card shows unreachable online riders (noPosition) and backend free count', () => {
    it('shows the no recent position count joined with " · " in English when noPosition > 0, and shows the backend free number as sent', () => {
      // Backend counts only reachable riders as free (4) and reports the other 7 online riders in noPosition (4 + 7 = 11 total).
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            couriers: { total: 11, busy: 0, free: 4, lastCall: 0, noPosition: 7 },
          },
        },
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      render(<DispatchPage />)

      const couriersCard = screen.getByTestId('stat-Couriers online')
      expect(within(couriersCard).getByText('11')).toBeInTheDocument()
      expect(
        within(couriersCard).getByText('0 busy · 4 free · 0 on Last Call · 7 with no recent position'),
      ).toBeInTheDocument()
    })

    it('shows the no recent position count joined with " · " in Greek when noPosition > 0', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            couriers: { total: 11, busy: 2, free: 3, lastCall: 1, noPosition: 5 },
          },
        },
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      // Wrap in I18nextProvider with a Greek instance; Jest's shared test instance defaults to English.
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPage />
        </I18nextProvider>,
      )

      const couriersCard = screen.getByTestId('stat-Διανομείς σε σύνδεση')
      expect(within(couriersCard).getByText('11')).toBeInTheDocument()
      expect(
        within(couriersCard).getByText(
          '2 απασχολημένοι · 3 ελεύθεροι · 1 σε «Τελευταία παραγγελία» · 5 χωρίς πρόσφατη θέση',
        ),
      ).toBeInTheDocument()
    })

    it('shows the no recent position part when noPosition is 1 and free is 0 (all idle online riders unreachable)', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            couriers: { total: 3, busy: 2, free: 0, lastCall: 0, noPosition: 1 },
          },
        },
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      render(<DispatchPage />)

      const couriersCard = screen.getByTestId('stat-Couriers online')
      expect(within(couriersCard).getByText('3')).toBeInTheDocument()
      expect(
        within(couriersCard).getByText('2 busy · 0 free · 0 on Last Call · 1 with no recent position'),
      ).toBeInTheDocument()
    })

    it('leaves out the no recent position part in English and Greek when noPosition is 0', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            couriers: { total: 6, busy: 2, free: 3, lastCall: 1, noPosition: 0 },
          },
        },
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      // 1. English
      const { unmount } = render(<DispatchPage />)
      const englishCard = screen.getByTestId('stat-Couriers online')
      expect(within(englishCard).getByText('2 busy · 3 free · 1 on Last Call')).toBeInTheDocument()
      expect(englishCard).not.toHaveTextContent(/no recent position/i)
      unmount()

      // 2. Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPage />
        </I18nextProvider>,
      )
      const greekCard = screen.getByTestId('stat-Διανομείς σε σύνδεση')
      expect(
        within(greekCard).getByText('2 απασχολημένοι · 3 ελεύθεροι · 1 σε «Τελευταία παραγγελία»'),
      ).toBeInTheDocument()
      expect(greekCard).not.toHaveTextContent(/χωρίς πρόσφατη θέση/i)
    })

    it('leaves out the no recent position part in English and Greek when noPosition is missing (older backend)', () => {
      // Simulate an older backend answer where the optional `noPosition` field is omitted.
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            couriers: { total: 6, busy: 4, free: 2, lastCall: 0 },
          },
        },
        isError: false,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      // 1. English
      const { unmount } = render(<DispatchPage />)
      const englishCard = screen.getByTestId('stat-Couriers online')
      expect(within(englishCard).getByText('4 busy · 2 free · 0 on Last Call')).toBeInTheDocument()
      expect(englishCard).not.toHaveTextContent(/no recent position/i)
      expect(englishCard).not.toHaveTextContent(/undefined/i)
      unmount()

      // 2. Greek
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPage />
        </I18nextProvider>,
      )
      const greekCard = screen.getByTestId('stat-Διανομείς σε σύνδεση')
      expect(
        within(greekCard).getByText('4 απασχολημένοι · 2 ελεύθεροι · 0 σε «Τελευταία παραγγελία»'),
      ).toBeInTheDocument()
      expect(greekCard).not.toHaveTextContent(/χωρίς πρόσφατη θέση/i)
      expect(greekCard).not.toHaveTextContent(/undefined/i)
    })

    it('keeps showing the last good couriers noPosition line when a later poll fails', () => {
      // Failure case: RTK Query retains the last good board data while isError is true.
      mockUseGetDispatchBoardQuery.mockReturnValue({
        data: {
          ...defaultBoardData,
          cards: {
            ...defaultBoardData.cards,
            couriers: { total: 7, busy: 4, free: 0, lastCall: 0, noPosition: 3 },
          },
        },
        isError: true,
        refetch: mockRefetch,
        fulfilledTimeStamp: Date.now(),
      })

      render(<DispatchPage />)

      const couriersCard = screen.getByTestId('stat-Couriers online')
      expect(
        within(couriersCard).getByText('4 busy · 0 free · 0 on Last Call · 3 with no recent position'),
      ).toBeInTheDocument()
    })
  })
  // Row 255 (Done when: "durations in days and hours"): the board's cards word a long wait, never "57117 min".
  describe('Row 255: card durations in hours and days', () => {
    const longBoard = (oldestWaitingMinutes: number, medianMinutes: number) => ({
      data: {
        ...defaultBoardData,
        cards: {
          ...defaultBoardData.cards,
          waiting: { total: 2, oldestWaitingMinutes },
          deliveredToday: { total: 18, medianMinutes },
        },
      },
      isError: false,
      refetch: mockRefetch,
    })

    it('in English: "Oldest waiting 39 d 15 h" and "Median 1 h 05 min door to door"', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue(longBoard(57117, 65))
      render(<DispatchPage />)
      const waitingCard = screen.getByTestId('stat-Waiting for a courier')
      expect(waitingCard).toHaveTextContent('Oldest waiting 39 d 15 h')
      expect(waitingCard).not.toHaveTextContent('57117')
      expect(screen.getByTestId('stat-Delivered today')).toHaveTextContent('Median 1 h 05 min door to door')
    })

    it('in Greek: «Η παλαιότερη περιμένει 5 ώρ. 07 λεπ.» and «Διάμεσος 45 λεπτά από πόρτα σε πόρτα»', () => {
      mockUseGetDispatchBoardQuery.mockReturnValue(longBoard(307, 45))
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <DispatchPage />
        </I18nextProvider>
      )
      expect(screen.getByText('Η παλαιότερη περιμένει 5 ώρ. 07 λεπ.')).toBeInTheDocument()
      expect(screen.getByText('Διάμεσος 45 λεπτά από πόρτα σε πόρτα')).toBeInTheDocument()
    })
  })
})
