import { LEG_ID, BARE_ID, expectNoMachineId } from '../../../test-utils/machineIds'
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { DeliveryEventTimeline } from './DeliveryEventTimeline'
import { useGetDeliveryEventsQuery } from '../../../api/deliveriesApi'
import type { DeliveryEventAdminDto } from '../../../backend-admin-sdk'
import { DeliveryEventAdminDtoFromJSON } from '../../../backend-admin-sdk'

// Row 255: the admin labels hook asks the backend through RTK Query; here no admin is named, so ids show as before.
jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))
// Row 390: the timeline reads the policies' names from the dispatch settings; here none are saved.
jest.mock('../../../api/configApi', () => ({ useGetDispatchSettingsQuery: () => ({}) }))

jest.mock('../../../api/deliveriesApi', () => ({
  useGetDeliveryEventsQuery: jest.fn(),
}))

const mockUseGetDeliveryEventsQuery = useGetDeliveryEventsQuery as jest.Mock

const sampleEvents: DeliveryEventAdminDto[] = [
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
  {
    id: 'e2',
    type: 'CONFIRMED',
    actor: 'ADMIN',
    eventSource: 'OPENCOURIER',
    oldStatus: 'ASSIGNING_COURIER',
    newStatus: 'ACCEPTED',
    transitionSuccessful: true,
    message: null,
    createdAt: new Date('2026-07-30T10:05:00Z'),
  },
  {
    id: 'e3',
    type: 'DISPATCHED',
    actor: 'ADMIN',
    eventSource: 'OPENCOURIER',
    oldStatus: 'DISPATCHED',
    newStatus: 'ASSIGNING_COURIER',
    transitionSuccessful: false,
    message: 'Courier ID is required for dispatching',
    createdAt: new Date('2026-07-30T10:10:00Z'),
  },
  {
    id: 'e4',
    type: 'REJECTED',
    actor: 'COURIER',
    eventSource: 'OPENCOURIER',
    oldStatus: 'ASSIGNING_COURIER',
    newStatus: 'ASSIGNING_COURIER',
    transitionSuccessful: false,
    message: 'Courier declined',
    createdAt: new Date('2026-07-30T10:15:00Z'),
  },
  {
    id: 'e5',
    type: 'REASSIGNED',
    actor: 'ADMIN',
    eventSource: 'OPENCOURIER',
    oldStatus: 'DISPATCHED',
    newStatus: 'ASSIGNING_COURIER',
    transitionSuccessful: true,
    message: 'payout policy FULL_COMPENSATION awards 10185 USD (cents) to the dropped courier: Moped broke down',
    createdAt: new Date('2026-07-30T10:20:00Z'),
  },
]

describe('DeliveryEventTimeline component', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: sampleEvents,
      isLoading: false,
      isError: false,
      error: undefined,
    })
  })

  it('renders card title "What happened"', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)
    expect(screen.getByText('What happened')).toBeInTheDocument()
  })

  it('renders all event headlines humanized in sentence case', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    expect(screen.getByText('Created')).toBeInTheDocument()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText('Dispatched')).toBeInTheDocument()
    expect(screen.getByText('Rejected')).toBeInTheDocument()
    expect(screen.getByText('Reassigned')).toBeInTheDocument()
  })

  it('displays failed events with "Did not take effect" badge for non-late failed transitions', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    expect(screen.getByText('Courier ID is required for dispatching')).toBeInTheDocument()

    // Exactly 2 failed events in the fixture, neither is late
    const failedBadges = screen.getAllByText('Did not take effect')
    expect(failedBadges).toHaveLength(2)
    expect(screen.queryByText(/Not applied: the delivery had already changed/)).toBeNull()
  })

  it('gives a failed event a red dot beside its words, and no other event one (spec 0100, AC-7)', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    const rows = screen.getAllByTestId('delivery-event-row')
    // e3 and e4 did not take effect. The words say it too, so colour is never alone.
    for (const row of [rows[2], rows[3]]) {
      expect(row?.querySelector('[aria-hidden="true"] .bg-destructive')).not.toBeNull()
      expect(row).toHaveTextContent('Did not take effect')
    }
    for (const row of [rows[0], rows[1], rows[4]]) {
      expect(row?.querySelector('[aria-hidden="true"] .bg-destructive')).toBeNull()
    }
  })

  it('renders every event without filtering any out', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    const rows = screen.getAllByTestId('delivery-event-row')
    expect(rows).toHaveLength(5)
  })

  it('renders status transitions correctly and displays "No status change" for failed events', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    // Successful transition e2
    expect(screen.getByText('Assigning Courier → Accepted')).toBeInTheDocument()

    // Failed transition e3: renders 'No status change' and never a misleading arrow
    expect(screen.getAllByText('No status change')).toHaveLength(2)

    const failedRow = screen.getByText('Courier ID is required for dispatching').closest('[data-testid="delivery-event-row"]')
    expect(failedRow?.textContent).not.toContain('Dispatched →')
    expect(failedRow?.textContent).not.toContain('→ Dispatched')
  })

  it('renders verbatim message text including embedded payout amounts', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    expect(
      screen.getByText(/payout policy FULL_COMPENSATION awards 10185 USD \(cents\)/)
    ).toBeInTheDocument()
  })

  it('renders events in oldest-first order as received', () => {
    render(<DeliveryEventTimeline deliveryId="d100" />)

    const rows = screen.getAllByTestId('delivery-event-row')
    expect(rows[0]).toHaveTextContent('Created')
    expect(rows[4]).toHaveTextContent('Reassigned')
  })

  it('handles loading, error, and empty states cleanly with distinct messages', () => {
    // Loading state
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: undefined,
      isLoading: true,
      isError: false,
      error: undefined,
    })
    const { rerender } = render(<DeliveryEventTimeline deliveryId="d100" />)
    expect(screen.getByText('Loading delivery events.')).toBeInTheDocument()

    // Error state
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: undefined,
      isLoading: false,
      isError: true,
      error: { status: 500 },
    })
    rerender(<DeliveryEventTimeline deliveryId="d100" />)
    expect(screen.getByText('Could not load the event history.')).toBeInTheDocument()

    // Empty array state
    mockUseGetDeliveryEventsQuery.mockReturnValue({
      currentData: [],
      isLoading: false,
      isError: false,
      error: undefined,
    })
    rerender(<DeliveryEventTimeline deliveryId="d100" />)
    expect(screen.getByText('No DeliveryEvents recorded for this Delivery.')).toBeInTheDocument()

    // Assert error and empty state texts are strictly different
    expect('Could not load the event history.').not.toEqual(
      'No DeliveryEvents recorded for this Delivery.'
    )
  })

  it('includes honest copy footnote and avoids claiming to be a complete record (spec 0011, AC-4)', () => {
    const { container } = render(<DeliveryEventTimeline deliveryId="d100" />)

    expect(
      screen.getByText(
        /Recorded DeliveryEvents, in the order the server received them\. A step a rider sent late shows the time it happened, and when it arrived\. An event the state machine rejects outright is not written, except a rider's late step, which is kept as not applied\./
      )
    ).toBeInTheDocument()

    expect(container.textContent).not.toMatch(/complete record/i)
  })

  describe('Tap time & late event handling (spec 0011, AC-4)', () => {
    it('shows occurredAt time and "arrived HH:mm, N min later" for same-day late event', () => {
      // Event happened at 12:00:00Z and was received 2 minutes later at 12:02:00Z
      const lateEvent: DeliveryEventAdminDto = {
        id: 'ev-late-same-day',
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ON_THE_WAY',
        newStatus: 'DELIVERED',
        transitionSuccessful: true,
        message: 'Dropped off order',
        createdAt: new Date('2026-10-30T12:02:00Z'),
        occurredAt: new Date('2026-10-30T12:00:00Z'),
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [lateEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      // Shows occurredAt time, not createdAt
      const row = screen.getByTestId('delivery-event-row')
      // The day stands above the first event, its time beside the dot: 12:00Z is 14:00 in Athens.
      expect(row).toHaveTextContent('30/10/2026')
      const time = row.querySelector('time')
      expect(time).toHaveTextContent('14:00')
      expect(time).not.toHaveTextContent('14:02')
      expect(time).toHaveAttribute('datetime', '2026-10-30T12:00:00.000Z')
      // Must contain late step note with arrived HH:mm and N min later
      const lateStepNote = screen.getByTestId('late-step')
      expect(lateStepNote).toHaveTextContent(/arrived \d{2}:\d{2}, 2 min later/)
      expect(row).toHaveTextContent('Dropped off')
    })

    it('shows full date when arrival occurred on another calendar day', () => {
      // Event tapped at 21:59:00Z (23:59 local in UTC+2) on Oct 30,
      // arrived at 22:01:00Z (00:01 local in UTC+2) on Oct 31 (2 min later)
      const crossDayLateEvent: DeliveryEventAdminDto = {
        id: 'ev-cross-day',
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ON_THE_WAY',
        newStatus: 'DELIVERED',
        transitionSuccessful: true,
        message: 'Late arrival cross day',
        createdAt: new Date('2026-10-30T22:01:00Z'),
        occurredAt: new Date('2026-10-30T21:59:00Z'),
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [crossDayLateEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      const lateStepNote = screen.getByTestId('late-step')
      // When on another day, the arrival note includes the full date and "2 min later"
      expect(lateStepNote).toHaveTextContent(/arrived \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}, 2 min later/)
    })

    it('displays "Not applied: the delivery had already changed" for a failed late event with empty newStatus', () => {
      const failedLateEvent: DeliveryEventAdminDto = {
        id: 'ev-failed-late',
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ON_THE_WAY',
        newStatus: null, // empty newStatus for no transition path
        transitionSuccessful: false,
        message: 'Order already canceled by dispatcher',
        createdAt: new Date('2026-10-30T12:05:00Z'),
        occurredAt: new Date('2026-10-30T12:00:00Z'), // 5 min earlier (> 60 s)
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [failedLateEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      expect(screen.getByText('Not applied: the delivery had already changed')).toBeInTheDocument()
      expect(screen.queryByText('Did not take effect')).toBeNull()
    })

    it('pins Fix 2: a failed late event WITH a newStatus shows "Did not take effect", not "Not applied"', () => {
      const failedLateEventWithStatus: DeliveryEventAdminDto = {
        id: 'ev-failed-with-status',
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ON_THE_WAY',
        newStatus: 'DROPPED_OFF', // has newStatus (e.g. backend catch path)
        transitionSuccessful: false,
        message: 'Database connection failed during state update',
        createdAt: new Date('2026-10-30T12:05:00Z'),
        occurredAt: new Date('2026-10-30T12:00:00Z'), // 5 min earlier (> 60 s)
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [failedLateEventWithStatus],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      // Must show "Did not take effect", NOT "Not applied: the delivery had already changed"
      expect(screen.getByText('Did not take effect')).toBeInTheDocument()
      expect(screen.queryByText(/Not applied/)).toBeNull()
      expect(screen.getByText('Database connection failed during state update')).toBeInTheDocument()
    })

    it('pins Fix 7: compares same day by calendar day (cross midnight shows arrival date, within same day shows only time)', () => {
      // Case A: Within same calendar day (e.g. 14:00 to 14:05 on same day) -> shows only time
      const sameDayEvent: DeliveryEventAdminDto = {
        id: 'ev-same-day-cal',
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ON_THE_WAY',
        newStatus: 'DROPPED_OFF',
        transitionSuccessful: true,
        message: null,
        createdAt: new Date('2026-10-30T14:05:00'),
        occurredAt: new Date('2026-10-30T14:00:00'),
      }

      // Case B: Cross midnight (e.g. 23:58 on Oct 30 to 00:03 on Oct 31, 5 min later) -> shows arrival date
      const crossMidnightEvent: DeliveryEventAdminDto = {
        id: 'ev-cross-midnight-cal',
        type: 'PICKED_UP',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ACCEPTED',
        newStatus: 'PICKED_UP',
        transitionSuccessful: true,
        message: null,
        createdAt: new Date('2026-10-31T00:03:00'),
        occurredAt: new Date('2026-10-30T23:58:00'),
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [sameDayEvent, crossMidnightEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      const lateNotes = screen.getAllByTestId('late-step')
      expect(lateNotes).toHaveLength(2)

      const note0 = lateNotes[0] as HTMLElement
      const note1 = lateNotes[1] as HTMLElement

      // Same day event note: only time (no slash in date)
      expect(note0).toHaveTextContent(/arrived \d{2}:\d{2}, 5 min later/)
      expect(note0.textContent).not.toMatch(/\d{2}\/\d{2}\/\d{4}/)

      // Cross midnight event note: includes full arrival date DD/MM/YYYY
      expect(note1).toHaveTextContent(/arrived \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}, 5 min later/)
    })

    it('shows createdAt without late note when event has no occurredAt or gap is exactly 60 seconds', () => {
      const normalEvent: DeliveryEventAdminDto = {
        id: 'ev-normal',
        type: 'ACCEPTED',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ACCEPTED',
        transitionSuccessful: true,
        message: null,
        createdAt: new Date('2026-10-30T12:00:00Z'),
      }

      const exactlySixtySecEvent: DeliveryEventAdminDto = {
        id: 'ev-sixty-sec',
        type: 'ARRIVED_AT_PICKUP_LOCATION',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ACCEPTED',
        newStatus: 'COURIER_ARRIVED_AT_PICKUP_LOCATION',
        transitionSuccessful: true,
        message: null,
        createdAt: new Date('2026-10-30T12:01:00Z'),
        occurredAt: new Date('2026-10-30T12:00:00Z'), // exactly 60 s gap
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [normalEvent, exactlySixtySecEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      expect(screen.queryByTestId('late-step')).toBeNull()
      expect(screen.queryByText(/later/)).toBeNull()
    })
  })

  describe('Actor, source, and rider formatting in words (spec 0002, AC-11)', () => {
    it('shows actor and source in words (e.g. "System · OpenCourier"), never raw enum text', () => {
      const systemEvent: DeliveryEventAdminDto = {
        id: 'e-sys',
        type: 'OFFERED',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'Delivery offered',
        createdAt: new Date('2026-10-26T10:00:00Z'),
        courierId: 'c1',
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [systemEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      const { container } = render(<DeliveryEventTimeline deliveryId="d100" />)

      expect(screen.getByText('System · OpenCourier')).toBeInTheDocument()
      expect(container.textContent).not.toContain('SYSTEM · OPENCOURIER')
    })

    it('names the rider of an OFFERED or OFFER_EXPIRED event when courierNameById contains the rider', () => {
      const offerEvents: DeliveryEventAdminDto[] = [
        {
          id: 'e-offered',
          type: 'OFFERED',
          actor: 'SYSTEM',
          eventSource: 'OPENCOURIER',
          oldStatus: 'ASSIGNING_COURIER',
          newStatus: 'ASSIGNING_COURIER',
          transitionSuccessful: true,
          message: null,
          createdAt: new Date('2026-10-26T10:00:00Z'),
          courierId: 'c-ana',
        },
        {
          id: 'e-expired',
          type: 'OFFER_EXPIRED',
          actor: 'SYSTEM',
          eventSource: 'OPENCOURIER',
          oldStatus: 'ASSIGNING_COURIER',
          newStatus: 'ASSIGNING_COURIER',
          transitionSuccessful: true,
          message: 'Offer expired after 60 s',
          createdAt: new Date('2026-10-26T10:01:00Z'),
          courierId: 'c-ana',
        },
      ]

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: offerEvents,
        isLoading: false,
        isError: false,
        error: undefined,
      })

      const courierMap = new Map([['c-ana', 'Ana Papadopoulou']])
      render(<DeliveryEventTimeline deliveryId="d100" courierNameById={courierMap} />)

      // Both events render headlines in sentence case
      expect(screen.getByText('Offered')).toBeInTheDocument()
      expect(screen.getByText('Offer expired')).toBeInTheDocument()

      // The rider is named from the map
      const riderElements = screen.getAllByText('Ana Papadopoulou')
      expect(riderElements.length).toBe(2)
      expect(screen.getAllByText('Rider').length).toBe(2)
    })

    it('falls back to courierId when courierNameById does not contain the rider or is omitted', () => {
      const event: DeliveryEventAdminDto = {
        id: 'e-offered-unknown',
        type: 'OFFERED',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: null,
        createdAt: new Date('2026-10-26T10:00:00Z'),
        courierId: 'courier-unmapped-999',
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [event],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      expect(screen.getByText('Rider')).toBeInTheDocument()
      expect(screen.getByText('courier-unmapped-999')).toBeInTheDocument()
    })

    it('renders NO_COURIER_AVAILABLE headline without Rider section', () => {
      const event: DeliveryEventAdminDto = {
        id: 'e-no-courier',
        type: 'NO_COURIER_AVAILABLE',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'No couriers available',
        createdAt: new Date('2026-10-26T10:00:00Z'),
        courierId: null,
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [event],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      expect(screen.getByText('No courier available')).toBeInTheDocument()
      expect(screen.queryByText('Rider')).toBeNull()
    })

    it('renders the timeline row for a HANDED_BACK event as "Handed back" (spec 0020, AC-8)', () => {
      const handedBackEvent: DeliveryEventAdminDto = {
        id: 'e-hb',
        type: 'HANDED_BACK',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ACCEPTED',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'Handed back within the free window',
        createdAt: new Date('2026-11-02T10:05:00Z'),
        courierId: 'c-rider-1',
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [handedBackEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      const courierMap = new Map([['c-rider-1', 'Nikos Kazantzakis']])
      render(<DeliveryEventTimeline deliveryId="d100" courierNameById={courierMap} />)

      expect(screen.getByText('Handed back')).toBeInTheDocument()
      expect(screen.getByText('Handed back within the free window')).toBeInTheDocument()
      expect(screen.getByText('Nikos Kazantzakis')).toBeInTheDocument()
    })

    it('names a DROPOFF_POINT_CORRECTED event "Dropoff point corrected" in the timeline (row 99, spec 0016)', () => {
      const correctedEvent: DeliveryEventAdminDto = {
        id: 'e-dpc',
        type: 'DROPOFF_POINT_CORRECTED',
        actor: 'COURIER',
        eventSource: 'COURIER_APP',
        oldStatus: 'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
        newStatus: 'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
        transitionSuccessful: true,
        message: 'Drop off point moved 35 m by the rider',
        createdAt: new Date('2026-11-03T12:32:00Z'),
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [correctedEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      const row = screen.getByTestId('delivery-event-row')
      expect(row).toHaveTextContent('Dropoff point corrected')
      expect(screen.getByText('Dropoff point corrected')).toBeInTheDocument()
      expect(screen.queryByText('DROPOFF_POINT_CORRECTED')).toBeNull()
      expect(screen.getByText('Drop off point moved 35 m by the rider')).toBeInTheDocument()
      // Not a status change, so no "Did not take effect" badge either.
      expect(screen.queryByText('Did not take effect')).toBeNull()
    })

    it('renders removal request event in words through humanizeEventType (spec 0035, AC-21)', () => {
      const removalEvent: DeliveryEventAdminDto = {
        id: 'rev-1',
        type: 'REMOVAL_REQUESTED',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        oldStatus: 'DISPATCHED',
        newStatus: 'DISPATCHED',
        transitionSuccessful: true,
        message: 'Moped breakdown or accident',
        createdAt: new Date('2026-11-09T15:00:00Z'),
      }

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [removalEvent],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      const row = screen.getByTestId('delivery-event-row')
      expect(row).toHaveTextContent('Removal requested')
      expect(screen.getByText('Removal requested')).toBeInTheDocument()
      expect(screen.queryByText('REMOVAL_REQUESTED')).toBeNull()
      expect(screen.getByText('Moped breakdown or accident')).toBeInTheDocument()
      expect(screen.queryByText('Did not take effect')).toBeNull()
    })

    // Spec 0038 (AC-4): REVIEW_REQUESTED, REVIEW_ANSWERED, COURIER_PAID_FOR_REVIEW
    it('shows REVIEW_REQUESTED, REVIEW_ANSWERED and COURIER_PAID_FOR_REVIEW as "No status change" (spec 0038, AC-4)', () => {
      const reviewEvents: DeliveryEventAdminDto[] = [
        {
          id: 'rev-1',
          type: 'REVIEW_REQUESTED',
          actor: 'COURIER',
          courierId: 'c-rider-1',
          eventSource: 'OPENCOURIER',
          oldStatus: null,
          newStatus: null,
          transitionSuccessful: true,
          message: 'Review requested: PAY',
          createdAt: new Date('2026-11-19T10:00:00Z'),
        },
        {
          id: 'rev-2',
          type: 'REVIEW_ANSWERED',
          actor: 'ADMIN',
          courierId: 'c-rider-1',
          eventSource: 'OPENCOURIER',
          oldStatus: null,
          newStatus: null,
          transitionSuccessful: true,
          message: 'Review answered: CHANGED',
          createdAt: new Date('2026-11-19T11:00:00Z'),
        },
        {
          id: 'rev-3',
          type: 'COURIER_PAID_FOR_REVIEW',
          actor: 'ADMIN',
          courierId: 'c-rider-1',
          eventSource: 'OPENCOURIER',
          oldStatus: null,
          newStatus: null,
          transitionSuccessful: true,
          message: 'Review correction: 150 cents',
          createdAt: new Date('2026-11-19T11:00:00Z'),
        },
      ]

      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: reviewEvents,
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      const rows = screen.getAllByTestId('delivery-event-row')
      expect(rows).toHaveLength(3)

      expect(screen.getByText('Review requested')).toBeInTheDocument()
      expect(screen.getByText('Review answered')).toBeInTheDocument()
      expect(screen.getByText('Courier paid for review')).toBeInTheDocument()

      const transitions = screen.getAllByText('No status change')
      expect(transitions).toHaveLength(3)

      expect(screen.getByText('Review requested: PAY')).toBeInTheDocument()
      expect(screen.getByText('Review answered: CHANGED')).toBeInTheDocument()
      expect(screen.getByText('Review correction: 150 cents')).toBeInTheDocument()
    })

    it('polls for delivery events every 30 seconds via pollingInterval (spec 0002, AC-11)', () => {
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      // Timeline must poll every 30 s so new OFFERED, OFFER_EXPIRED or NO_COURIER_AVAILABLE events appear
      expect(mockUseGetDeliveryEventsQuery).toHaveBeenCalledWith(
        { deliveryId: 'd100' },
        expect.objectContaining({ pollingInterval: 30_000 })
      )
    })

    it('pauses polling (pollingInterval: 0) when the tab is hidden / in background (F6, decision 61.52)', () => {
      const visibilitySpy = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [],
        isLoading: false,
        isError: false,
        error: undefined,
      })

      render(<DeliveryEventTimeline deliveryId="d100" />)

      expect(mockUseGetDeliveryEventsQuery).toHaveBeenCalledWith(
        { deliveryId: 'd100' },
        expect.objectContaining({ pollingInterval: 0 })
      )

      visibilitySpy.mockRestore()
    })

    describe('spec 0054 AC-4: message codes and recorded in English fallback', () => {
      it('renders known messageCode in reader language without recorded in English note', () => {
        const codedEvent: DeliveryEventAdminDto = {
          id: 'ev-coded-1',
          type: 'CREATED',
          actor: 'PARTNER',
          eventSource: 'OPENCOURIER',
          oldStatus: null,
          newStatus: 'CREATED',
          transitionSuccessful: true,
          message: 'Delivery was created delivery del-100 from partner p-1, ready at 12:00',
          messageCode: 'CREATED',
          messageParams: { deliveryId: 'del-100', partnerId: 'p-1', readyAt: '2026-11-20T10:00:00Z' },
          createdAt: new Date('2026-11-20T10:00:00Z'),
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [codedEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        // In Greek
        const i18nEl = createI18n('el')
        const { unmount } = render(
          <I18nextProvider i18n={i18nEl}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )
        expect(screen.getByText(/δημιουργήθηκε/)).toBeInTheDocument()
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
        unmount()

        // In English
        const i18nEn = createI18n('en')
        render(
          <I18nextProvider i18n={i18nEn}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )
        expect(screen.getByText(/Delivery was created/)).toBeInTheDocument()
        expect(screen.queryByText(/recorded in English/)).toBeNull()
      })

      it('renders stored English message with "(recorded in English)" note for old rows when reading in Greek', () => {
        const legacyEvent: DeliveryEventAdminDto = {
          id: 'ev-legacy-1',
          type: 'CONFIRMED',
          actor: 'ADMIN',
          eventSource: 'OPENCOURIER',
          oldStatus: 'CREATED',
          newStatus: 'ACCEPTED',
          transitionSuccessful: true,
          message: 'Order confirmed by telephone by admin user',
          createdAt: new Date('2026-07-30T10:05:00Z'),
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [legacyEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        // In Greek: shows stored message and note
        const i18nEl = createI18n('el')
        const { unmount } = render(
          <I18nextProvider i18n={i18nEl}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )
        expect(screen.getByText('Order confirmed by telephone by admin user')).toBeInTheDocument()
        expect(screen.getByText('(καταγράφηκε στα αγγλικά)')).toBeInTheDocument()
        unmount()

        // In English: shows stored message without note
        const i18nEn = createI18n('en')
        render(
          <I18nextProvider i18n={i18nEn}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )
        expect(screen.getByText('Order confirmed by telephone by admin user')).toBeInTheDocument()
        expect(screen.queryByText(/recorded in English|καταγράφηκε στα αγγλικά/)).toBeNull()
      })

      it('omits "(recorded in English)" note for partner integrations (eventSource other than OPENCOURIER)', () => {
        const partnerEvent: DeliveryEventAdminDto = {
          id: 'ev-partner-1',
          type: 'CREATED',
          actor: 'PARTNER',
          eventSource: 'PARTNER_APP',
          oldStatus: null,
          newStatus: 'CREATED',
          transitionSuccessful: true,
          message: 'Custom note from POS: order #4492 placed',
          createdAt: new Date('2026-07-30T10:00:00Z'),
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [partnerEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        // In Greek: shows partner's own words with NO note (cross check 5)
        const i18nEl = createI18n('el')
        render(
          <I18nextProvider i18n={i18nEl}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )
        expect(screen.getByText('Custom note from POS: order #4492 placed')).toBeInTheDocument()
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
      })
    })

    describe('Row 146: ADD_ON_JOINED on the delivery trail', () => {
      const addOnJoinedEvent: DeliveryEventAdminDto = {
        id: 'ev-addon-1',
        type: 'ADD_ON_JOINED',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        courierId: 'c-88',
        oldStatus: 'DISPATCHED',
        newStatus: 'DISPATCHED',
        transitionSuccessful: true,
        message: 'Stored English message from backend that must be ignored',
        messageCode: 'ADD_ON_JOINED',
        messageParams: { addOnId: 'cm0000000000000000del456', courierId: 'c-88' },
        createdAt: new Date('2026-11-24T10:00:00Z'),
      }

      it('renders ADD_ON_JOINED headline and message in Greek without recorded-in-English note', () => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [addOnJoinedEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const i18nEl = createI18n('el')
        render(
          <I18nextProvider i18n={i18nEl}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )

        // Type label in Greek
        expect(screen.getByText('Προστέθηκε μία ακόμα παραγγελία')).toBeInTheDocument()

        // Message rendered from messageCode + messageParams in Greek, naming addOnId and courierId
        const messageEl = screen.getByText(/del456/)
        expect(messageEl).toBeInTheDocument()
        expect(messageEl.textContent).toContain('del456')
        expect(messageEl.textContent).toContain('c-88')
        expect(messageEl.textContent).toMatch(/[\u0370-\u03ff]/)
        expect(messageEl.textContent).not.toContain(addOnJoinedEvent.message)
        expect(screen.queryByText('Stored English message from backend that must be ignored')).toBeNull()

        // No note about recorded in English
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
      })

      it('renders ADD_ON_JOINED headline and message in English, preferring reader language over stored English message', () => {
        const eventWithStoredLegacyMessage: DeliveryEventAdminDto = {
          ...addOnJoinedEvent,
          message: 'Some older stored English message that should be ignored by the reader language renderer',
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [eventWithStoredLegacyMessage],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const i18nEn = createI18n('en')
        render(
          <I18nextProvider i18n={i18nEn}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )

        // Type label in English
        expect(screen.getByText('One more order added')).toBeInTheDocument()

        // Message rendered from template in English, naming addOnId and courierId
        const messageEl = screen.getByText(/del456/)
        expect(messageEl).toBeInTheDocument()
        expect(messageEl.textContent).toContain('del456')
        expect(messageEl.textContent).toContain('c-88')
        expect(messageEl.textContent).not.toMatch(/[\u0370-\u03ff]/)
        expect(messageEl.textContent).not.toContain(eventWithStoredLegacyMessage.message)

        // Does NOT render the stored message
        expect(
          screen.queryByText('Some older stored English message that should be ignored by the reader language renderer')
        ).toBeNull()

        // No note about recorded in English
        expect(screen.queryByText(/recorded in English/)).toBeNull()
      })

      it('renders Greek message and ignores stored English message for Greek reader', () => {
        const eventWithStoredEnglish: DeliveryEventAdminDto = {
          ...addOnJoinedEvent,
          message: 'Stored English text from backend',
        }
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [eventWithStoredEnglish],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const i18nEl = createI18n('el')
        render(
          <I18nextProvider i18n={i18nEl}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )

        const messageEl = screen.getByText(/del456/)
        expect(messageEl).toBeInTheDocument()
        expect(messageEl.textContent).toContain('del456')
        expect(messageEl.textContent).toContain('c-88')
        expect(messageEl.textContent).toMatch(/[\u0370-\u03ff]/)
        expect(messageEl.textContent).not.toContain('Stored English text from backend')
        expect(screen.queryByText('Stored English text from backend')).toBeNull()
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
      })

      it('shows rider name and stayed transition for ADD_ON_JOINED event', () => {
        const courierMap = new Map([['c-88', 'Maria Kourieri']])
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [addOnJoinedEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const i18nEn = createI18n('en')
        render(
          <I18nextProvider i18n={i18nEn}>
            <DeliveryEventTimeline deliveryId="d100" courierNameById={courierMap} />
          </I18nextProvider>
        )

        expect(screen.getByText('Maria Kourieri')).toBeInTheDocument()
        expect(screen.getByText('Stayed Dispatched')).toBeInTheDocument()
      })
    })

    describe('Spec 0058: OFFER_WITHDRAWN on the delivery trail (AC-9, AC-10)', () => {
      const withdrawnWithoutReason: DeliveryEventAdminDto = {
        id: 'ev-withdrawn-1',
        type: 'OFFER_WITHDRAWN',
        actor: 'ADMIN',
        eventSource: 'OPENCOURIER',
        courierId: 'c-ana',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'Admin dispatch@coop.gr withdrew the offer to courier c-ana',
        messageCode: 'OFFER_WITHDRAWN_BY_ADMIN',
        messageParams: { admin: 'dispatch@coop.gr', courierId: 'c-ana' },
        createdAt: new Date('2026-12-01T10:10:00Z'),
      }

      const withdrawnWithReason: DeliveryEventAdminDto = {
        id: 'ev-withdrawn-2',
        type: 'OFFER_WITHDRAWN',
        actor: 'ADMIN',
        eventSource: 'OPENCOURIER',
        courierId: 'c-unmapped-77',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'Admin dispatch@coop.gr withdrew the offer to courier c-unmapped-77: Phone died',
        messageCode: 'OFFER_WITHDRAWN_BY_ADMIN_WITH_REASON',
        messageParams: { admin: 'dispatch@coop.gr', courierId: 'c-unmapped-77', note: 'Phone died' },
        createdAt: new Date('2026-12-01T10:12:00Z'),
      }

      it('renders OFFER_WITHDRAWN with label "Offer withdrawn", names the rider like OFFER_EXPIRED, and renders English messages', () => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [withdrawnWithoutReason, withdrawnWithReason],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const courierMap = new Map([['c-ana', 'Ana Papadopoulou']])
        render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d100" courierNameById={courierMap} />
          </I18nextProvider>
        )

        expect(screen.getAllByText('Offer withdrawn')).toHaveLength(2)
        expect(screen.getAllByText('Rider')).toHaveLength(2)
        // Mapped rider shows full name; unmapped rider falls back to courierId
        expect(screen.getByText('Ana Papadopoulou')).toBeInTheDocument()
        expect(screen.getByText('c-unmapped-77')).toBeInTheDocument()
        expect(screen.getAllByText('Stayed Assigning Courier')).toHaveLength(2)
        expect(screen.getAllByText('Admin · OpenCourier')).toHaveLength(2)
        // Row 255: the line names the rider it knows; an unknown rider stays by id.
        expect(
          screen.getByText('Admin dispatch@coop.gr withdrew the offer to courier Ana Papadopoulou')
        ).toBeInTheDocument()
        expect(
          screen.getByText('Admin dispatch@coop.gr withdrew the offer to courier c-unmapped-77: Phone died')
        ).toBeInTheDocument()
        expect(screen.queryByText(/recorded in English/)).toBeNull()
      })

      it('renders OFFER_WITHDRAWN headline and messages in Greek without recorded-in-English note', () => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [withdrawnWithoutReason, withdrawnWithReason],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const courierMap = new Map([['c-ana', 'Ana Papadopoulou']])
        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryEventTimeline deliveryId="d100" courierNameById={courierMap} />
          </I18nextProvider>
        )

        expect(screen.getAllByText('Απόσυρση πρότασης')).toHaveLength(2)
        expect(screen.getByText('Ana Papadopoulou')).toBeInTheDocument()
        expect(
          screen.getByText('Ο διαχειριστής dispatch@coop.gr απέσυρε την πρόταση προς τον διανομέα Ana Papadopoulou')
        ).toBeInTheDocument()
        expect(
          screen.getByText(
            'Ο διαχειριστής dispatch@coop.gr απέσυρε την πρόταση προς τον διανομέα c-unmapped-77: Phone died'
          )
        ).toBeInTheDocument()
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
      })
    })

    // Spec 0066 (row 209, AC-4, Value 5): show the left-out count line under a
    // NO_COURIER_AVAILABLE row only, reading messageParams.leftOutNoRecentPosition by name.
    describe('Spec 0066: leftOutNoRecentPosition under NO_COURIER_AVAILABLE (AC-4, Value 5)', () => {
      const makeNoCourierEvent = (
        id: string,
        messageParams?: DeliveryEventAdminDto['messageParams']
      ): DeliveryEventAdminDto => ({
        id,
        type: 'NO_COURIER_AVAILABLE',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'No couriers available',
        messageCode: 'NO_COURIER_AVAILABLE',
        messageParams,
        createdAt: new Date('2026-12-04T10:15:00Z'),
        courierId: null,
      })

      it('shows the English plural and singular lines under NO_COURIER_AVAILABLE while keeping the event message', () => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [
            makeNoCourierEvent('ev-nc-2', { leftOutNoRecentPosition: 2 }),
            makeNoCourierEvent('ev-nc-1', { leftOutNoRecentPosition: 1 }),
          ],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )

        const rows = screen.getAllByTestId('delivery-event-row')
        expect(rows).toHaveLength(2)

        // AC-4: keeps today's NO_COURIER_AVAILABLE sentence unchanged on both rows.
        expect(
          screen.getAllByText('No rider free; the delivery waits and is matched again when one is')
        ).toHaveLength(2)

        const pluralLine = screen.getByText('No recent position: 2 riders in range left out')
        const singularLine = screen.getByText('No recent position: 1 rider in range left out')
        expect(rows[0]).toContainElement(pluralLine)
        expect(rows[1]).toContainElement(singularLine)

        // Value 5: the line states only the count — no rider name, courier id, or timestamp.
        expect(pluralLine.textContent).toBe('No recent position: 2 riders in range left out')
        expect(singularLine.textContent).toBe('No recent position: 1 rider in range left out')
        expect(pluralLine.textContent).not.toMatch(/\d{2}:\d{2}/)
      })

      it('shows the Greek plural and singular lines under NO_COURIER_AVAILABLE', () => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [
            makeNoCourierEvent('ev-nc-el-2', { leftOutNoRecentPosition: 2 }),
            makeNoCourierEvent('ev-nc-el-1', { leftOutNoRecentPosition: 1 }),
          ],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )

        expect(
          screen.getByText('Χωρίς πρόσφατη θέση: 2 διανομείς εντός εμβέλειας παραλείφθηκαν')
        ).toBeInTheDocument()
        expect(
          screen.getByText('Χωρίς πρόσφατη θέση: 1 διανομέας εντός εμβέλειας παραλείφθηκε')
        ).toBeInTheDocument()
      })

      it('omits the line when count is 0, missing, a string, or attached to another event type', () => {
        const offeredWithParam: DeliveryEventAdminDto = {
          id: 'ev-offered-with-param',
          type: 'OFFERED',
          actor: 'SYSTEM',
          eventSource: 'OPENCOURIER',
          oldStatus: 'ASSIGNING_COURIER',
          newStatus: 'ASSIGNING_COURIER',
          transitionSuccessful: true,
          message: 'Delivery offered',
          messageParams: { leftOutNoRecentPosition: 3 },
          createdAt: new Date('2026-12-04T10:16:00Z'),
          courierId: 'c-ana',
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [
            makeNoCourierEvent('ev-nc-0', { leftOutNoRecentPosition: 0 }),
            makeNoCourierEvent('ev-nc-missing', undefined),
            makeNoCourierEvent('ev-nc-string', { leftOutNoRecentPosition: '2' }),
            offeredWithParam,
          ],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d100" />
          </I18nextProvider>
        )

        expect(screen.getAllByTestId('delivery-event-row')).toHaveLength(4)
        expect(screen.queryByText(/No recent position/i)).toBeNull()
      })

      it('Value 5: ignores any extra rider name, id, or time in messageParams on the stale position line', () => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [
            makeNoCourierEvent('ev-nc-v5', {
              leftOutNoRecentPosition: 2,
              courierId: 'c-secret-42',
              courierName: 'Nikos S.',
              lastSeenAt: '2026-12-04T09:50:00Z',
            }),
          ],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const courierMap = new Map([['c-secret-42', 'Nikos S.']])
        render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d100" courierNameById={courierMap} />
          </I18nextProvider>
        )

        const line = screen.getByText('No recent position: 2 riders in range left out')
        expect(line.textContent).not.toContain('Nikos')
        expect(line.textContent).not.toContain('c-secret-42')
        expect(line.textContent).not.toContain('09:50')
        expect(line.textContent).not.toContain('2026')
      })
    })

    // Row 369: when an admin withdrew the offer from every rider left out, no time passes, and the record says so.
    describe('Row 369: the no rider record after a withdrawn offer', () => {
      const withdrawnEvent = DeliveryEventAdminDtoFromJSON({
        id: 'ev-369',
        type: 'NO_COURIER_AVAILABLE',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: 'Stored English of the record',
        messageCode: 'NO_COURIER_AVAILABLE_WITHDRAWN',
        messageParams: {
          skipped: [
            { part: 'SKIPPED_FOR_GOOD', params: { courierId: 'c-ana' } },
            { part: 'SKIPPED_FOR_GOOD', params: { courierId: 'c-bob' } },
          ],
        },
        createdAt: '2026-12-13T12:10:00.000Z',
        courierId: null,
      })

      it.each([
        [
          'en',
          'No other rider free; not offered again to courier Ana P. (offer withdrawn) and courier Bob K. (offer withdrawn). It is matched again when another rider is free',
        ],
        [
          'el',
          'Κανένας άλλος διανομέας διαθέσιμος· δεν προτείνεται ξανά στον διανομέα Ana P. (η πρόταση αποσύρθηκε) και στον διανομέα Bob K. (η πρόταση αποσύρθηκε). Θα προταθεί ξανά μόλις βρεθεί άλλος διανομέας',
        ],
      ] as const)('%s: names each rider and gives no time', (language, sentence) => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [withdrawnEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        render(
          <I18nextProvider i18n={createI18n(language)}>
            <DeliveryEventTimeline
              deliveryId="d369"
              courierNameById={new Map([['c-ana', 'Ana P.'], ['c-bob', 'Bob K.']])}
            />
          </I18nextProvider>
        )

        expect(screen.getByText(sentence)).toBeInTheDocument()
        expect(screen.queryByText(/Stored English of the record/)).toBeNull()
      })
    })

    // Row 262: after a hand back (or a decline, or a missed offer) the no rider record says who is skipped
    // for the order and until when. The event type stays NO_COURIER_AVAILABLE; only its message code is new.
    // Each event is built from the JSON the admin route sends, through the SDK's own parser, as the page gets it.
    describe('Row 262: the no rider record names the skipped rider and until when', () => {
      const ENGLISH_ONE =
        'No other rider free; not offered again to courier c-ana until 14:20. It is matched again when a rider is free or that time passes'
      const GREEK_ONE =
        'Κανένας άλλος διανομέας διαθέσιμος· δεν προτείνεται ξανά στον διανομέα c-ana έως τις 14:20. Θα προταθεί ξανά μόλις βρεθεί διανομέας ή περάσει αυτή η ώρα'

      // The backend writes one SKIPPED_UNTIL part per rider, `until` an ISO time (12:20 UTC = 14:20 in Athens).
      const skippingEventFromApi = (
        id: string,
        skipped: { courierId: string; until: string }[],
        extraParams: Record<string, unknown> = {}
      ): DeliveryEventAdminDto =>
        DeliveryEventAdminDtoFromJSON({
          id,
          type: 'NO_COURIER_AVAILABLE',
          actor: 'SYSTEM',
          eventSource: 'OPENCOURIER',
          oldStatus: 'ASSIGNING_COURIER',
          newStatus: 'ASSIGNING_COURIER',
          transitionSuccessful: true,
          // The backend stores its English beside the code; the page words the code instead.
          message: 'Stored English of the record',
          messageCode: 'NO_COURIER_AVAILABLE_SKIPPING',
          messageParams: {
            skipped: skipped.map((params) => ({ part: 'SKIPPED_UNTIL', params })),
            ...extraParams,
          },
          createdAt: '2026-12-13T12:10:00.000Z',
          courierId: null,
        })

      const renderTimeline = (language: 'en' | 'el', events: DeliveryEventAdminDto[]) => {
        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: events,
          isLoading: false,
          isError: false,
          error: undefined,
        })
        return render(
          <I18nextProvider i18n={createI18n(language)}>
            <DeliveryEventTimeline deliveryId="d262" />
          </I18nextProvider>
        )
      }

      it('English: the row says the rider is skipped and until when, on Athens time, under the usual headline', () => {
        renderTimeline('en', [
          skippingEventFromApi('ev-262-en', [{ courierId: 'c-ana', until: '2026-12-13T12:20:00.000Z' }]),
        ])

        const row = screen.getByTestId('delivery-event-row')
        const line = screen.getByText(ENGLISH_ONE)
        expect(row).toContainElement(line)
        // Same event type, so the same headline as any no rider record.
        expect(row).toHaveTextContent('No courier available')
        // Not the stored English, not the plain sentence that hid the skip, not UTC.
        expect(row).not.toHaveTextContent('Stored English of the record')
        expect(row).not.toHaveTextContent('No rider free; the delivery waits')
        expect(row).not.toHaveTextContent('12:20')
      })

      it('Greek: the row says the rider is skipped and until when, in Greek, with no "recorded in English" note', () => {
        renderTimeline('el', [
          skippingEventFromApi('ev-262-el', [{ courierId: 'c-ana', until: '2026-12-13T12:20:00.000Z' }]),
        ])

        const row = screen.getByTestId('delivery-event-row')
        expect(row).toContainElement(screen.getByText(GREEK_ONE))
        expect(row).toHaveTextContent('Κανένας διαθέσιμος διανομέας')
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
        expect(row).not.toHaveTextContent('Stored English of the record')
      })

      it('two skipped riders: each is named with their own time, joined by "and" / "και"', () => {
        const twoSkipped = [
          { courierId: 'c-ana', until: '2026-12-13T12:20:00.000Z' },
          { courierId: 'c-bob', until: '2026-12-13T12:35:00.000Z' },
        ]
        const { unmount } = renderTimeline('en', [skippingEventFromApi('ev-262-two-en', twoSkipped)])
        expect(
          screen.getByText(
            'No other rider free; not offered again to courier c-ana until 14:20 and courier c-bob until 14:35. It is matched again when a rider is free or that time passes'
          )
        ).toBeInTheDocument()
        unmount()

        renderTimeline('el', [skippingEventFromApi('ev-262-two-el', twoSkipped)])
        expect(
          screen.getByText(
            'Κανένας άλλος διανομέας διαθέσιμος· δεν προτείνεται ξανά στον διανομέα c-ana έως τις 14:20 και στον διανομέα c-bob έως τις 14:35. Θα προταθεί ξανά μόλις βρεθεί διανομέας ή περάσει αυτή η ώρα'
          )
        ).toBeInTheDocument()
      })

      it('keeps row 209\'s left out count under the new sentence, in English and Greek', () => {
        const event = skippingEventFromApi(
          'ev-262-left-out',
          [{ courierId: 'c-ana', until: '2026-12-13T12:20:00.000Z' }],
          { leftOutNoRecentPosition: 2 }
        )
        const { unmount } = renderTimeline('en', [event])
        const row = screen.getByTestId('delivery-event-row')
        expect(row).toContainElement(screen.getByText(ENGLISH_ONE))
        expect(row).toContainElement(screen.getByText('No recent position: 2 riders in range left out'))
        unmount()

        renderTimeline('el', [event])
        const rowEl = screen.getByTestId('delivery-event-row')
        expect(rowEl).toContainElement(screen.getByText(GREEK_ONE))
        expect(rowEl).toContainElement(
          screen.getByText('Χωρίς πρόσφατη θέση: 2 διανομείς εντός εμβέλειας παραλείφθηκαν')
        )
      })
    })

    describe('Spec 0081 (AC-15): admin late record reads "recorded" in muted colour, rider late step reads "arrived" in warning colour', () => {
      it('renders an ADMIN event saved > 1 minute after occurredAt as "recorded" in ordinary colour (same day and later day, English and Greek)', () => {
        // Same day: occurred at 10:00Z (12:00 Athens winter), saved 40 min later at 10:40Z (12:40 Athens winter)
        const sameDayAdminFood: DeliveryEventAdminDto = {
          id: 'ev-admin-food-same',
          type: 'FOOD_RETURNED',
          actor: 'ADMIN',
          eventSource: 'OPENCOURIER',
          oldStatus: 'CANCELED',
          newStatus: 'CANCELED',
          transitionSuccessful: true,
          message: 'Anna marked the food returned: Phone died',
          messageCode: 'FOOD_RETURNED_BY_ADMIN',
          messageParams: { admin: 'Anna', note: 'Phone died' },
          occurredAt: new Date('2026-01-15T10:00:00.000Z'),
          createdAt: new Date('2026-01-15T10:40:00.000Z'),
        }

        // Later calendar day (3 days later): finish for the rider (spec 0055) also uses "recorded"
        const laterDayAdminFinish: DeliveryEventAdminDto = {
          id: 'ev-admin-finish-later',
          type: 'DROPPED_OFF',
          actor: 'ADMIN',
          eventSource: 'OPENCOURIER',
          oldStatus: 'ON_THE_WAY',
          newStatus: 'DROPPED_OFF',
          transitionSuccessful: true,
          message: null,
          occurredAt: new Date('2026-01-15T10:20:00.000Z'),
          createdAt: new Date('2026-01-18T11:05:00.000Z'),
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [sameDayAdminFood, laterDayAdminFinish],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        // 1. English
        const { unmount } = render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d81" />
          </I18nextProvider>
        )
        const enNotes = screen.getAllByTestId('late-step')
        expect(enNotes).toHaveLength(2)
        expect(enNotes[0]).toHaveTextContent('recorded 12:40')
        expect(enNotes[0]?.textContent).not.toMatch(/arrived|later/)
        expect(enNotes[0]?.className).toContain('text-muted-foreground')
        expect(enNotes[0]?.className).not.toContain('text-warning-foreground')

        expect(enNotes[1]).toHaveTextContent('recorded 18/01/2026, 13:05')
        expect(enNotes[1]?.className).toContain('text-muted-foreground')
        expect(enNotes[1]?.className).not.toContain('text-warning-foreground')
        expect(screen.getByText('Anna marked the food returned: Phone died')).toBeInTheDocument()
        unmount()

        // 2. Greek
        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryEventTimeline deliveryId="d81" />
          </I18nextProvider>
        )
        const elNotes = screen.getAllByTestId('late-step')
        expect(elNotes).toHaveLength(2)
        expect(elNotes[0]).toHaveTextContent('καταγράφηκε 12:40')
        expect(elNotes[0]?.textContent).not.toMatch(/έφτασε|αργότερα/)
        expect(elNotes[0]?.className).toContain('text-muted-foreground')
        expect(elNotes[0]?.className).not.toContain('text-warning-foreground')

        expect(elNotes[1]).toHaveTextContent('καταγράφηκε 18/01/2026, 13:05')
        expect(elNotes[1]?.className).toContain('text-muted-foreground')
        expect(screen.getByText('Anna σημείωσε ότι το φαγητό επιστράφηκε: Phone died')).toBeInTheDocument()
      })

      it('keeps "arrived" and the warning colour for a rider (COURIER) event saved > 1 minute after occurredAt (English and Greek)', () => {
        const riderLate: DeliveryEventAdminDto = {
          id: 'ev-rider-late-81',
          type: 'DROPPED_OFF',
          actor: 'COURIER',
          eventSource: 'COURIER_APP',
          oldStatus: 'ON_THE_WAY',
          newStatus: 'DROPPED_OFF',
          transitionSuccessful: true,
          message: null,
          occurredAt: new Date('2026-01-15T10:00:00.000Z'),
          createdAt: new Date('2026-01-15T10:12:00.000Z'),
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [riderLate],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        // English
        const { unmount } = render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d81" />
          </I18nextProvider>
        )
        const enNote = screen.getByTestId('late-step')
        expect(enNote).toHaveTextContent('arrived 12:12, 12 min later')
        expect(enNote.className).toContain('text-warning-foreground')
        unmount()

        // Greek
        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryEventTimeline deliveryId="d81" />
          </I18nextProvider>
        )
        const elNote = screen.getByTestId('late-step')
        expect(elNote).toHaveTextContent('έφτασε 12:12, 12 λεπτά αργότερα')
        expect(elNote.className).toContain('text-warning-foreground')
      })

      it('renders FOOD_NOT_RETURNED_BY_ADMIN message code in English and Greek without "recorded in English"', () => {
        const notReturnedEvent: DeliveryEventAdminDto = {
          id: 'ev-admin-food-not-returned',
          type: 'FOOD_NOT_RETURNED',
          actor: 'ADMIN',
          eventSource: 'OPENCOURIER',
          oldStatus: 'CANCELED',
          newStatus: 'CANCELED',
          transitionSuccessful: true,
          message: 'Stored English fallback',
          messageCode: 'FOOD_NOT_RETURNED_BY_ADMIN',
          messageParams: { admin: 'Kostas', note: 'Shop was already closed' },
          createdAt: new Date('2026-01-15T10:40:00.000Z'),
        }

        mockUseGetDeliveryEventsQuery.mockReturnValue({
          currentData: [notReturnedEvent],
          isLoading: false,
          isError: false,
          error: undefined,
        })

        const { unmount } = render(
          <I18nextProvider i18n={createI18n('en')}>
            <DeliveryEventTimeline deliveryId="d81" />
          </I18nextProvider>
        )
        expect(screen.getByText('Kostas marked the food not returned: Shop was already closed')).toBeInTheDocument()
        unmount()

        render(
          <I18nextProvider i18n={createI18n('el')}>
            <DeliveryEventTimeline deliveryId="d81" />
          </I18nextProvider>
        )
        expect(
          screen.getByText('Kostas σημείωσε ότι το φαγητό δεν επιστράφηκε: Shop was already closed')
        ).toBeInTheDocument()
        expect(screen.queryByText(/καταγράφηκε στα αγγλικά/)).toBeNull()
      })
    })
  })
})

// Row 397: the sentences show the short code of every order they name, in both languages.
describe('timeline sentences have no full order id (row 397)', () => {
  const RIDER = 'cour-ana'
  const CASES: [string, Record<string, unknown>, string[]][] = [
    ['CREATED', { deliveryId: LEG_ID, partnerId: 'part-1', readyAt: '2026-11-24T10:00:00Z' }, ['nxykvk']],
    ['ACCEPTED', { courierId: RIDER, deliveryId: LEG_ID }, ['nxykvk']],
    ['ACCEPTED_TOGETHER', { courierId: RIDER, deliveryId: LEG_ID, otherDeliveryId: BARE_ID }, ['nxykvk', 'q2w3er']],
    ['ADD_ON_JOINED', { addOnId: BARE_ID, courierId: RIDER }, ['q2w3er']],
    [
      'ACCEPTED',
      { courierId: RIDER, deliveryId: LEG_ID, note: { part: 'STACK_PAIRED', params: { otherDeliveryId: BARE_ID, stops: [] } } },
      ['nxykvk'],
    ],
    [
      'SPLIT_CONFIRMED',
      { adminId: 'adm-1', splitId: 's-1', count: 2, sizes: [], legNumber: 1, legCount: 2, newLegIds: `${LEG_ID}, ${BARE_ID}` },
      ['nxykvk, q2w3er'],
    ],
  ]

  it.each(CASES.flatMap(([code, params, codes]) => (['en', 'el'] as const).map((language) => [code, language, params, codes] as const)))(
    '%s (%s)',
    (code, language, params, codes) => {
      mockUseGetDeliveryEventsQuery.mockReturnValue({
        currentData: [
          {
            id: 'ev-1',
            type: 'ACCEPTED',
            actor: 'SYSTEM',
            eventSource: 'OPENCOURIER',
            transitionSuccessful: true,
            message: `Stored ${LEG_ID}`,
            messageCode: code,
            messageParams: params,
            createdAt: new Date('2026-11-24T10:00:00Z'),
          },
        ],
        isLoading: false,
        isError: false,
      })
      const { container } = render(
        <I18nextProvider i18n={createI18n(language)}>
          <DeliveryEventTimeline deliveryId="d100" />
        </I18nextProvider>,
      )
      for (const short of codes) expect(container).toHaveTextContent(short)
      expect(container).not.toHaveTextContent('Stored')
      expectNoMachineId(container.textContent)
    },
  )
})
