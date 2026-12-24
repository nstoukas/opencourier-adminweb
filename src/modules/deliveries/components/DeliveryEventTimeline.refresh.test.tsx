import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { DeliveryEventTimeline } from './DeliveryEventTimeline'
import { useGetDeliveryEventsQuery } from '@/api/deliveriesApi'
import type { DeliveryEventAdminDto } from '@/backend-admin-sdk'

// Spec 0100: AC-8 (a failed refresh keeps the events and says so) and AC-7 (a delivery's history loses nothing).
// Times are UTC in the data and Athens time on the page (UTC+2 in December).

jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))
// Row 390: the timeline reads the policies' names from the dispatch settings; here none are saved.
jest.mock('../../../api/configApi', () => ({ useGetDispatchSettingsQuery: () => ({}) }))
jest.mock('../../../api/deliveriesApi', () => ({ useGetDeliveryEventsQuery: jest.fn() }))

const mockQuery = useGetDeliveryEventsQuery as jest.Mock

const event = (id: string, overrides: Record<string, unknown> = {}): DeliveryEventAdminDto =>
  ({
    id,
    type: 'CREATED',
    actor: 'PARTNER',
    eventSource: 'PARTNER_APP',
    oldStatus: null,
    newStatus: 'CREATED',
    transitionSuccessful: true,
    message: null,
    createdAt: new Date('2026-12-01T08:00:00Z'),
    ...overrides,
  }) as unknown as DeliveryEventAdminDto

const refetch = jest.fn()
// What the RTK Query hook answers: `error` stays undefined while all is well.
const answer = (overrides: Record<string, unknown>) =>
  mockQuery.mockReturnValue({ currentData: undefined, error: undefined, isFetching: false, refetch, ...overrides })

const show = () => render(<DeliveryEventTimeline deliveryId="d1" />)

beforeEach(() => jest.clearAllMocks())

describe('a failed refresh of the history (spec 0100, AC-8)', () => {
  const failedRefresh = () =>
    answer({
      currentData: [event('e1'), event('e2', { type: 'CONFIRMED', actor: 'ADMIN' })],
      error: { statusCode: 500 },
      // The answer on screen is from today, so only its time is named.
      fulfilledTimeStamp: Date.now(),
    })

  it('keeps every event on screen, with the footnote', () => {
    failedRefresh()
    show()

    expect(screen.getAllByTestId('delivery-event-row')).toHaveLength(2)
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText(/^Recorded DeliveryEvents/)).toBeInTheDocument()
    expect(screen.queryByText('Could not load the event history.')).toBeNull()
  })

  it('says so in a quiet line with the time of what is shown, and Try again asks again', () => {
    failedRefresh()
    show()

    const line = screen.getByRole('status')
    expect(line).toHaveTextContent(/Could not refresh\. Shown as of \d{2}:\d{2}\./)
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(within(line).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('with no answer ever, says the history could not be loaded, with Try again and no events', () => {
    answer({ error: { statusCode: 500 } })
    show()

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Could not load the event history.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('delivery-event-row')).toBeNull()
    expect(screen.queryByText('No DeliveryEvents recorded for this Delivery.')).toBeNull()
    expect(screen.queryByText(/^Recorded DeliveryEvents/)).toBeNull()
  })

  it("never shows another delivery's events while this one has no answer", () => {
    // `data` is the last answer for any delivery; `currentData` is this one's.
    answer({ data: [event('other', { type: 'CONFIRMED' })] })
    show()

    expect(screen.queryByTestId('delivery-event-row')).toBeNull()
    expect(screen.getByText('Loading delivery events.')).toBeInTheDocument()
  })
})

describe('each part of an event is still there (spec 0100, AC-7)', () => {
  const only = (one: DeliveryEventAdminDto, names?: Map<string, string>) => {
    answer({ currentData: [one] })
    render(<DeliveryEventTimeline deliveryId="d1" courierNameById={names} />)
    return screen.getByTestId('delivery-event-row')
  }

  it('name, day, time, late arrival, actor, source, rider, transition and message with its "recorded in English" note', () => {
    const row = only(
      event('e1', {
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        eventSource: 'OPENCOURIER',
        courierId: 'c-ana',
        oldStatus: 'ON_THE_WAY',
        newStatus: 'DROPPED_OFF',
        message: 'Left at the door',
        occurredAt: new Date('2026-12-01T08:00:00Z'),
        createdAt: new Date('2026-12-01T08:12:00Z'),
      }),
      new Map([['c-ana', 'Ana P.']]),
    )

    expect(within(row).getByText('Dropped off')).toBeInTheDocument()
    expect(row).toHaveTextContent('01/12/2026')
    expect(row.querySelector('time')).toHaveTextContent('10:00')
    expect(within(row).getByTestId('late-step')).toHaveTextContent('arrived 10:12, 12 min later')
    expect(row).toHaveTextContent('Courier · OpenCourier')
    expect(row).toHaveTextContent('Rider Ana P.')
    expect(within(row).getByText('On the Way → Dropped Off')).toBeInTheDocument()
    expect(within(row).getByText('Left at the door')).toBeInTheDocument()
  })

  it('a step an admin wrote down later reads "recorded"', () => {
    const row = only(
      event('e1', {
        actor: 'ADMIN',
        eventSource: 'OPENCOURIER',
        occurredAt: new Date('2026-12-01T08:00:00Z'),
        createdAt: new Date('2026-12-01T08:30:00Z'),
      }),
    )

    expect(within(row).getByTestId('late-step')).toHaveTextContent('recorded 10:30')
    expect(row).not.toHaveTextContent('arrived')
  })

  it('an old English message is marked "(recorded in English)" for a Greek reader', () => {
    answer({ currentData: [event('e1', { eventSource: 'OPENCOURIER', message: 'Left at the door' })] })
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <DeliveryEventTimeline deliveryId="d1" />
      </I18nextProvider>,
    )

    expect(screen.getByTestId('delivery-event-row')).toHaveTextContent('Left at the door (καταγράφηκε στα αγγλικά)')
  })

  it('a step that failed has a red dot and its words, never colour alone', () => {
    const row = only(event('e1', { type: 'DISPATCHED', transitionSuccessful: false }))

    expect(row.querySelector('[aria-hidden="true"] .bg-destructive')).not.toBeNull()
    expect(within(row).getByText('Did not take effect')).toBeInTheDocument()
    expect(within(row).getByText('No status change')).toBeInTheDocument()
  })

  it('a late step that could not be applied says "not applied"', () => {
    const row = only(
      event('e1', {
        type: 'DROPPED_OFF',
        actor: 'COURIER',
        transitionSuccessful: false,
        newStatus: null,
        occurredAt: new Date('2026-12-01T08:00:00Z'),
        createdAt: new Date('2026-12-01T08:05:00Z'),
      }),
    )

    expect(row).toHaveTextContent('Not applied: the delivery had already changed')
    expect(row).not.toHaveTextContent('Did not take effect')
    expect(row.querySelector('[aria-hidden="true"] .bg-destructive')).not.toBeNull()
  })

  it('the riders left out for no recent position are still counted under the no rider record', () => {
    const row = only(
      event('e1', { type: 'NO_COURIER_AVAILABLE', actor: 'SYSTEM', messageParams: { leftOutNoRecentPosition: 2 } }),
    )

    expect(row).toHaveTextContent('No recent position: 2 riders in range left out')
  })

  it('keeps oldest first, and the footnote under the list', () => {
    answer({
      currentData: [event('e1'), event('e2', { type: 'CONFIRMED', createdAt: new Date('2026-12-01T09:00:00Z') })],
    })
    show()

    const rows = screen.getAllByTestId('delivery-event-row')
    expect(rows[0]).toHaveTextContent('Created')
    expect(rows[1]).toHaveTextContent('Confirmed')
    expect(screen.getByRole('list').tagName).toBe('OL')
    expect(screen.getByText(/^Recorded DeliveryEvents, in the order the server received them\./)).toBeInTheDocument()
  })
})
