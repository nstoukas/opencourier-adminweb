// Spec 0101, the board in the new design: AC-1, AC-4, AC-5, AC-6 (what jsdom can see of it), AC-8's legend and AC-9.
// jsdom lays nothing out, so widths and places are checked by the classes that decide them.
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { DispatchAttentionRowDto, DispatchBoardDto } from '@/backend-admin-sdk'
import { DeliveryAdminDtoStatusEnum } from '@/backend-admin-sdk'
import { AttentionList } from './AttentionList'
import { DispatchPage } from './DispatchPage'
import { BUSY_COLOR, FREE_COLOR, WAITING_COLOR } from './dispatchDisplay'

// Spec 0112: the harsh weather panel has its own tests; it needs the store, which these leave out.
jest.mock('../weather-supplement/WeatherSupplementPanel', () => ({ WeatherSupplementPanel: () => null }))
jest.mock('next/dynamic', () => () => function MockDispatchMap() {
  return <div data-testid="dispatch-map" />
})

const mockBoardQuery = jest.fn()
jest.mock('../../api/dispatchBoardApi', () => ({ useGetDispatchBoardQuery: () => mockBoardQuery() }))
jest.mock('../../api/configApi', () => ({ useGetDispatchSettingsQuery: () => ({ data: undefined }) }))
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))
// The stop panel has its own tests; here it is one line under the head.
jest.mock('../dispatch-stop/DispatchPanel', () => ({ DispatchPanel: () => <div data-testid="stop-panel" /> }))
// Row 369: the Assign and Reassign dialogs ask whether dispatch is stopped. No stop here.
jest.mock('../../api/dispatchStopApi', () => ({ useGetDispatchStopsQuery: () => ({ data: undefined }) }))

jest.mock('../../api/deliveriesApi', () => ({
  useMarkDeliveryIssueHandledMutation: () => [jest.fn(), { isLoading: false }],
  useAssignDeliveryToCourierMutation: () => [jest.fn(), { isLoading: false }],
  useLazyGetDeliveryQuery: () => [jest.fn(), { isFetching: false }],
  useWithdrawOfferMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../api/couriersApi', () => ({ useGetAllCouriersQuery: () => ({ data: [], isFetching: false }) }))
jest.mock('../../api/removalRequestApi', () => ({
  useApproveRemovalRequestMutation: () => [jest.fn(), { isLoading: false }],
  useDeclineRemovalRequestMutation: () => [jest.fn(), { isLoading: false }],
}))

const nowMs = new Date('2026-11-09T14:30:00.000Z').getTime()

function row(kind: string, over: Partial<DispatchAttentionRowDto> = {}): DispatchAttentionRowDto {
  return {
    id: kind,
    kind,
    since: '2026-11-09T14:20:00.000Z',
    deliveryId: `del-${kind}`,
    sosId: kind === 'SOS' ? 'sos-1' : null,
    issueId: kind === 'RIDER_REPORT' ? 'iss-1' : null,
    threadId: kind === 'UNREAD_MESSAGE' ? 'thread-1' : null,
    status: DeliveryAdminDtoStatusEnum.AssigningCourier,
    courierId: null,
    orderReference: null,
    restaurantName: null,
    riderName: null,
    customerLabel: null,
    detail: `About ${kind}`,
    held: false,
    removalRequestId: kind === 'REMOVAL_REQUEST' ? 'rr-1' : undefined,
    ...over,
  } as DispatchAttentionRowDto
}

const board: DispatchBoardDto = {
  generatedAt: '2026-11-09T14:30:00.000Z',
  cards: {
    active: { total: 5, toPickup: 3, toDropoff: 2 },
    waiting: { total: 2, oldestWaitingMinutes: 14 },
    couriers: { total: 6, busy: 4, free: 2, lastCall: 0 },
    deliveredToday: { total: 18, medianMinutes: 28 },
  },
  attention: [row('SOS'), row('WAITING_FOR_RIDER')],
  attentionMore: 3,
  map: { couriers: [], waitingDeliveries: [] },
  dispatchStop: { active: false, until: null },
}

const refetch = jest.fn()
// An answer shaped as RTK Query's.
const answer = (over: Record<string, unknown> = {}) => ({
  data: board,
  currentData: board,
  error: undefined,
  isError: false,
  isFetching: false,
  isLoading: false,
  fulfilledTimeStamp: Date.now(),
  refetch,
  ...over,
})
const fetchError = { status: 'FETCH_ERROR' }
// A first load that failed, with nothing to show yet.
const noData = { data: undefined, currentData: undefined, fulfilledTimeStamp: undefined }

beforeEach(() => {
  jest.clearAllMocks()
  mockBoardQuery.mockReturnValue(answer())
})

describe('the head (AC-1)', () => {
  it('keeps saying the server cannot be reached while the next try runs, so it does not blink', () => {
    // During a retry RTK Query drops isError but keeps the last error.
    mockBoardQuery.mockReturnValue(
      answer({ error: fetchError, isError: false, isFetching: true, fulfilledTimeStamp: Date.now() - 40_000 })
    )
    render(<DispatchPage />)
    expect(screen.getByText("Can't reach the server")).toBeInTheDocument()
    expect(screen.queryByText(/live, updated/)).toBeNull()
  })

  it('still counts the seconds while the failure is younger than 30 s', () => {
    mockBoardQuery.mockReturnValue(
      answer({ error: fetchError, isError: true, fulfilledTimeStamp: Date.now() - 12_000 })
    )
    render(<DispatchPage />)
    expect(screen.getByText(/live, updated 1[23] s ago/)).toBeInTheDocument()
  })
})

describe('the four figures (AC-4)', () => {
  it('are one list of terms and values, between two lines, 2 by 2 and 4 beside each other from 1280 px', () => {
    render(<DispatchPage />)
    const terms = screen.getAllByRole('term')
    expect(terms.map((term) => term.textContent)).toEqual([
      'Active deliveries',
      'Waiting for a courier',
      'Couriers online',
      'Delivered today',
    ])
    const list = terms[0]?.closest('dl') as HTMLElement
    expect(terms.every((term) => term.closest('dl') === list)).toBe(true)
    expect(list).toHaveClass('grid', 'grid-cols-2', 'xl:grid-cols-4', 'border-y')
    // Each term has its figure and its line of words as values.
    expect(within(list).getAllByRole('definition').map((value) => value.textContent)).toEqual([
      '5',
      '3 to pickup · 2 to dropoff',
      '2',
      'Oldest waiting 14 min',
      '6',
      '4 busy · 2 free · 0 on Last Call',
      '18',
      'Median 28 min door to door',
    ])
    expect(terms[1]?.parentElement).toHaveClass('bg-warning-soft')
    expect(terms[0]?.parentElement).not.toHaveClass('bg-warning-soft')
  })
})

describe('needs attention and the map (AC-5, AC-8)', () => {
  it('puts the list before the map, so a phone reads it first, and beside it from 1280 px', () => {
    render(<DispatchPage />)
    const list = screen.getByRole('region', { name: /Needs attention/ })
    const map = screen.getByRole('region', { name: 'Live map' })
    expect(list.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(list.parentElement).toBe(map.parentElement)
    expect(list.parentElement).toHaveClass('grid', 'xl:grid-cols-2')
    expect(list.parentElement).not.toHaveClass('grid-cols-2', 'lg:grid-cols-2')
  })

  it('draws the legend with the shapes of the map: a ring, a dot and a square, in the three colours', () => {
    render(<DispatchPage />)
    const items = within(screen.getByRole('list', { name: 'Map legend' })).getAllByRole('listitem')
    const shape = (index: number) => (items[index] as HTMLElement).querySelector('[aria-hidden="true"]') as HTMLElement
    expect(items.map((item) => item.textContent)).toEqual(['Free', 'Busy', 'Waiting'])

    expect(shape(0)).toHaveClass('rounded-full', 'border-2')
    expect(shape(0)).toHaveStyle({ borderColor: FREE_COLOR })
    expect(shape(0).style.backgroundColor).toBe('')

    expect(shape(1)).toHaveClass('rounded-full')
    expect(shape(1)).not.toHaveClass('border-2')
    expect(shape(1)).toHaveStyle({ backgroundColor: BUSY_COLOR })

    expect(shape(2)).not.toHaveClass('rounded-full')
    expect(shape(2)).toHaveStyle({ backgroundColor: WAITING_COLOR })
  })

  it('shows every row the server sends, and "and N more" as plain text', () => {
    const many = Array.from({ length: 30 }, (_, i) => row('RESTAURANT_LATE', { id: `r-${i}` }))
    render(<AttentionList rows={many} more={7} nowMs={nowMs} />)
    expect(screen.getAllByTestId('attention-row')).toHaveLength(30)
    const more = screen.getByText('and 7 more')
    expect(more.closest('a, button')).toBeNull()
  })

  it('parts the rows with lines, not boxes', () => {
    render(<AttentionList rows={[row('WAITING_FOR_RIDER'), row('RESTAURANT_LATE')]} more={0} nowMs={nowMs} />)
    const rows = screen.getAllByTestId('attention-row')
    expect(rows[0]?.parentElement).toHaveClass('divide-y', 'border-y')
    for (const item of rows) expect(item).not.toHaveClass('border', 'rounded-lg', 'shadow')
  })
})

describe('what each kind of row looks like (AC-5)', () => {
  const KNOWN = [
    'SOS',
    'WAITING_FOR_RIDER',
    'OFFER_UNANSWERED',
    'RESTAURANT_LATE',
    'RIDER_REPORT',
    'REMOVAL_REQUEST',
    'UNREAD_MESSAGE',
  ]
  const draw = (rows: DispatchAttentionRowDto[]) => render(<AttentionList rows={rows} more={0} nowMs={nowMs} />)
  const icons = () => screen.getAllByTestId('attention-icon')

  it('gives every known kind its own icon, hidden from a screen reader, and unknown kinds one neutral icon', () => {
    draw([...KNOWN, 'SOMETHING_NEW', 'ANOTHER_NEW'].map((kind) => row(kind)))
    const drawings = icons().map((icon) => icon.querySelector('svg')?.innerHTML)
    const known = drawings.slice(0, KNOWN.length)
    const [unknown, otherUnknown] = drawings.slice(KNOWN.length)
    expect(new Set(known).size).toBe(KNOWN.length)
    expect(known).not.toContain(unknown)
    expect(otherUnknown).toBe(unknown)
    for (const icon of icons()) expect(icon).toHaveAttribute('aria-hidden', 'true')
  })

  it("puts the icon on a round ground, red or yellow by today's rule", () => {
    const rows = [
      row('WAITING_FOR_RIDER'),
      row('OFFER_UNANSWERED', { id: 'stuck', stuck: true }),
      row('OFFER_UNANSWERED'),
      row('RESTAURANT_LATE'),
      row('RIDER_REPORT'),
      row('REMOVAL_REQUEST'),
      row('UNREAD_MESSAGE'),
      row('SOMETHING_NEW'),
    ]
    draw(rows)
    const grounds = icons().map((icon) => (icon.classList.contains('bg-destructive-soft') ? 'red' : 'yellow'))
    expect(grounds).toEqual(['red', 'red', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow'])
    icons().forEach((icon, i) => {
      expect(icon).toHaveClass('rounded-full')
      if (grounds[i] === 'yellow') expect(icon).toHaveClass('bg-warning-soft')
    })
  })

  it('draws a kind it does not know with the yellow words and an Open link', () => {
    draw([row('SOMETHING_NEW')])
    const item = screen.getByTestId('attention-row')
    expect(item).toHaveTextContent('Running.')
    expect(item).not.toHaveTextContent('Nobody has taken this.')
    expect(within(item).getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/deliveries/del-SOMETHING_NEW')
  })

  it('draws the SOS row solid red with white words, a white icon with no ground, and a white Open button', () => {
    draw([row('SOS'), row('WAITING_FOR_RIDER')])
    const [sos, waiting] = screen.getAllByTestId('attention-row') as [HTMLElement, HTMLElement]
    expect(sos).toHaveClass('bg-destructive', 'text-destructive-foreground')
    expect(waiting).not.toHaveClass('bg-destructive')

    const icon = icons()[0] as HTMLElement
    expect(icon.className).not.toMatch(/\bbg-/)
    // No colour of its own, so it takes the row's white.
    expect(icon.className).not.toMatch(/\btext-/)
    // Nothing in the words is greyed, which would be unreadable on red.
    expect(sos.querySelector('.text-muted-foreground')).toBeNull()

    // White ground, dark word: without its own text colour the word would be white on white.
    expect(within(sos).getByRole('link', { name: 'Open' })).toHaveClass('bg-background', 'text-foreground')
  })

  it('starts the buttons at the left under the words, 48 px high on a phone', () => {
    draw([row('REMOVAL_REQUEST')])
    const buttons = screen.getByRole('button', { name: 'Decline' }).parentElement as HTMLElement
    expect(buttons).toHaveClass('flex', 'max-md:[&_:is(a,button)]:min-h-12')
    expect(buttons).not.toHaveClass('justify-end', 'ml-auto')
    expect(buttons.previousElementSibling).toHaveTextContent('About REMOVAL_REQUEST')
  })

  it('lets the long Greek "Mark handled" button wrap, and the words break (AC-6)', () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <AttentionList rows={[row('RIDER_REPORT')]} more={0} nowMs={nowMs} />
      </I18nextProvider>
    )
    const button = screen.getByRole('button', { name: 'Σήμανση ως διεκπεραιωμένο' })
    expect(button).toHaveClass('whitespace-normal', 'h-auto')
    expect(screen.getByRole('link', { name: 'About RIDER_REPORT' }).closest('p')).toHaveClass('break-words')
  })
})

describe('loading and failures (AC-9)', () => {
  it('says loading once, over grey boxes', () => {
    mockBoardQuery.mockReturnValue(answer({ ...noData, isFetching: true, isLoading: true }))
    render(<DispatchPage />)
    expect(screen.getAllByText('Loading…')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows a red box with Try again after a failed first load, and asks again when pressed', () => {
    mockBoardQuery.mockReturnValue(answer({ ...noData, error: fetchError, isError: true }))
    render(<DispatchPage />)
    const box = screen.getByRole('alert')
    expect(box).toHaveClass('border-destructive', 'text-destructive')
    fireEvent.click(within(box).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('keeps the red box, not the grey boxes, while the next try runs', () => {
    mockBoardQuery.mockReturnValue(answer({ ...noData, error: fetchError, isError: false, isFetching: true }))
    render(<DispatchPage />)
    expect(screen.getByRole('alert')).toHaveTextContent("Can't reach the server")
    expect(screen.queryByTestId('dispatch-skeleton')).toBeNull()
  })

  it('keeps the board when a later poll fails, with no red box', () => {
    mockBoardQuery.mockReturnValue(answer({ error: fetchError, isError: true }))
    render(<DispatchPage />)
    expect(screen.getAllByTestId('attention-row')).toHaveLength(2)
    expect(screen.getByTestId('dispatch-map')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
