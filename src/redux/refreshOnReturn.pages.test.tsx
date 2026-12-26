// Row 418 (clause 6): page-level tests through the real Redux store (`makeStore`), real RTK Query `api` slice
// and real `refreshOnReturn`, with only `fetch` (plus router and dynamic Leaflet map) faked.
import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { Provider } from 'react-redux'
import type { DispatchBoardDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { CourierDetails } from '@/modules/couriers/CourierDetails'
import { DispatchPage } from '@/modules/dispatch/DispatchPage'
import { fakeServer, ok } from '@/test-utils/fakeServer'
import { makeStore } from './store'

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn(), replace: jest.fn(), isReady: true }) }))
// Leaflet needs a real browser canvas; the map has its own tests.
jest.mock('next/dynamic', () => () => () => <div data-testid="dynamic-map" />)

const server = fakeServer()

// Fixed clock: 2026-07-15 12:00:00 UTC = 15:00:00 in Athens (so Athens "today" is 2026-07-15).
const START_TIME = new Date('2026-07-15T12:00:00.000Z')

const BOARD_LINE = 'GET /api/admin/v1/dispatch/board'
const STOPS_LINE = 'GET /api/admin/v1/dispatch-stops'
const SETTINGS_LINE = 'GET /api/admin/v1/config/dispatch-settings'
const COURIER_LINE = 'GET /api/admin/v1/courier/c-1'
const ACCOUNT_LINE = 'GET /api/admin/v1/courier/c-1/account'
const TIME_WORKED_LINE = 'GET /api/admin/v1/courier/c-1/time-worked'

const makeBoard = (activeTotal = 3): DispatchBoardDto => ({
  generatedAt: '2026-07-15T12:00:00.000Z',
  cards: {
    active: { total: activeTotal, toPickup: 1, toDropoff: activeTotal - 1 },
    waiting: { total: 0, oldestWaitingMinutes: null },
    couriers: { total: 4, busy: 2, free: 2, lastCall: 0 },
    deliveredToday: { total: 10, medianMinutes: 20 },
  },
  attention: [],
  attentionMore: 0,
  map: { couriers: [], waitingDeliveries: [] },
  dispatchStop: { active: false, until: null },
})

const makeRider = (status: 'ONLINE' | 'OFFLINE' = 'OFFLINE') => ({
  id: 'c-1',
  firstName: 'Nikos',
  lastName: 'Pappas',
  phoneNumber: '+306912345678',
  status,
  deliverySetting: 'MANUAL',
  userId: 'u-c1',
  createdAt: '2024-01-10T09:00:00.000Z',
  deactivatedAt: null,
  personalErasedAt: null,
})

const makeTimeWorked = (from: string, to: string) => ({
  courierId: 'c-1',
  from,
  to,
  totalWorkSeconds: 3600,
  totalBreakSeconds: 0,
  totalMoneyCents: 1200,
  currencyCode: 'EUR',
  days: [{ date: to, workSeconds: 3600, breakSeconds: 0, moneyCents: 1200 }],
  shifts: [],
  jobsInNoShift: [],
  statusChanges: [],
  keptFrom: '2025-01-01',
  recordedFrom: '2025-01-01T00:00:00.000Z',
})

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

async function pass(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

let windowAdded: jest.SpyInstance
let documentAdded: jest.SpyInstance

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(START_TIME)
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  windowAdded = jest.spyOn(window, 'addEventListener')
  documentAdded = jest.spyOn(document, 'addEventListener')
})

afterEach(() => {
  cleanup()
  for (const [type, listener] of windowAdded.mock.calls) window.removeEventListener(type, listener)
  for (const [type, listener] of documentAdded.mock.calls) document.removeEventListener(type, listener)
  windowAdded.mockRestore()
  documentAdded.mockRestore()
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  jest.useRealTimers()
})

function renderPage(ui: React.ReactElement) {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  const i18n = createI18n('en')
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>{ui}</I18nextProvider>
    </Provider>,
  )
}

describe('Page-level refresh on return through the real store (clause 6)', () => {
  it('Dispatch board asks once for board and dispatch stops on return after 5 s hidden', async () => {
    let activeTotal = 3
    server.answer = (req) => {
      if (req.path === '/api/admin/v1/dispatch/board') return ok(makeBoard(activeTotal))
      if (req.path === '/api/admin/v1/dispatch-stops') return ok({ current: null, scheduled: [], recent: [] })
      if (req.path === '/api/admin/v1/config/dispatch-settings') return ok({ region: null })
      if (req.path === '/api/admin/v1/weather-supplement') return ok({ current: null, percentSetting: 20 })
      return ok([])
    }

    renderPage(<DispatchPage />)
    await pass()

    expect(screen.getByTestId('stat-Active deliveries')).toHaveTextContent('3')
    expect(server.count(BOARD_LINE)).toBe(1)
    expect(server.count(STOPS_LINE)).toBe(1)
    expect(server.count(SETTINGS_LINE)).toBe(1)

    // Hide the tab for 5 s while the server state changes.
    setVisibility('hidden')
    activeTotal = 7
    await pass(5_000)
    expect(server.count(BOARD_LINE)).toBe(1)
    expect(server.count(STOPS_LINE)).toBe(1)

    // Returning asks once for board and dispatch stops (never twice) and shows the new figure.
    setVisibility('visible')
    await pass()
    expect(server.count(BOARD_LINE)).toBe(2)
    expect(server.count(STOPS_LINE)).toBe(2)
    // Dispatch settings do not poll and stay unasked.
    expect(server.count(SETTINGS_LINE)).toBe(1)
    expect(screen.getByTestId('stat-Active deliveries')).toHaveTextContent('7')
  })

  it('Rider page asks once on return after 5 s hidden, and asks nothing after 4.9 s hidden', async () => {
    let riderStatus: 'ONLINE' | 'OFFLINE' = 'OFFLINE'
    server.answer = (req) => {
      if (req.path === '/api/admin/v1/courier/c-1') return ok(makeRider(riderStatus))
      if (req.path === '/api/admin/v1/courier/c-1/account') {
        return ok({ email: 'nikos@coop.gr', deactivatedAt: null, emergencyContactName: null, emergencyContactPhone: null })
      }
      if (req.path === '/api/admin/v1/courier/c-1/account-changes') return ok([])
      if (req.path === '/api/admin/v1/courier/c-1/statements') return ok([])
      if (req.path === '/api/admin/v1/courier/c-1/time-worked') {
        const params = new URLSearchParams(req.search)
        return ok(makeTimeWorked(params.get('from') ?? '2026-07-09', params.get('to') ?? '2026-07-15'))
      }
      if (req.path === '/api/admin/v1/deliveries') {
        return ok({ data: [], pagination: { currentPage: 1, perPage: 10, totalItems: 0, totalPages: 1 } })
      }
      return ok([])
    }

    renderPage(<CourierDetails courierId="c-1" />)
    await pass()

    expect(screen.getByRole('heading', { level: 1, name: 'Nikos Pappas' })).toBeInTheDocument()
    expect(screen.getAllByText('Offline').length).toBeGreaterThan(0)
    expect(screen.queryByText('Online')).not.toBeInTheDocument()
    const deliveryRequests = () => server.sent.filter((r) => r.method === 'GET' && r.path === '/api/admin/v1/deliveries')
    const activeDeliveries = () => deliveryRequests().filter((r) => r.search.includes('state=active'))
    const recentDeliveries = () => deliveryRequests().filter((r) => !r.search.includes('state=active'))

    expect(server.count(COURIER_LINE)).toBe(1)
    expect(server.count(ACCOUNT_LINE)).toBe(1)
    expect(activeDeliveries()).toHaveLength(1)
    expect(recentDeliveries()).toHaveLength(1)
    expect(server.count(TIME_WORKED_LINE)).toBe(1)

    // Short hide (4.9 s, < 30 s since start): asks nothing on return.
    setVisibility('hidden')
    await pass(4_900)
    setVisibility('visible')
    await pass()
    expect(server.count(COURIER_LINE)).toBe(1)
    expect(server.count(ACCOUNT_LINE)).toBe(1)
    expect(activeDeliveries()).toHaveLength(1)
    expect(recentDeliveries()).toHaveLength(1)
    expect(server.count(TIME_WORKED_LINE)).toBe(1)

    // Long hide (5 s): asks once for each paused query, including today's time-worked range.
    setVisibility('hidden')
    riderStatus = 'ONLINE'
    await pass(5_000)
    setVisibility('visible')
    await pass()

    expect(server.count(COURIER_LINE)).toBe(2)
    expect(server.count(ACCOUNT_LINE)).toBe(2)
    expect(activeDeliveries()).toHaveLength(2)
    expect(recentDeliveries()).toHaveLength(2)
    expect(server.count(TIME_WORKED_LINE)).toBe(2)
    expect(screen.getAllByText('Online').length).toBeGreaterThan(0)
    expect(screen.queryByText('Offline')).not.toBeInTheDocument()
  })

  it('Rider hours for days gone by are not asked again on return, while a range including today is', async () => {
    server.answer = (req) => {
      if (req.path === '/api/admin/v1/courier/c-1') return ok(makeRider('ONLINE'))
      if (req.path === '/api/admin/v1/courier/c-1/account') {
        return ok({ email: 'nikos@coop.gr', deactivatedAt: null, emergencyContactName: null, emergencyContactPhone: null })
      }
      if (req.path === '/api/admin/v1/courier/c-1/account-changes') return ok([])
      if (req.path === '/api/admin/v1/courier/c-1/statements') return ok([])
      if (req.path === '/api/admin/v1/courier/c-1/time-worked') {
        const params = new URLSearchParams(req.search)
        return ok(makeTimeWorked(params.get('from') ?? '2026-07-09', params.get('to') ?? '2026-07-15'))
      }
      if (req.path === '/api/admin/v1/deliveries') {
        return ok({ data: [], pagination: { currentPage: 1, perPage: 10, totalItems: 0, totalPages: 1 } })
      }
      return ok([])
    }

    renderPage(<CourierDetails courierId="c-1" />)
    await pass()

    const timeWorkedWith = (from: string, to: string) =>
      server.sent.filter(
        (r) =>
          r.method === 'GET' &&
          r.path === '/api/admin/v1/courier/c-1/time-worked' &&
          r.search.includes(`from=${from}`) &&
          r.search.includes(`to=${to}`),
      )

    // Default range includes today (2026-07-15): returning after 5 s asks it again.
    expect(timeWorkedWith('2026-07-09', '2026-07-15')).toHaveLength(1)
    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(timeWorkedWith('2026-07-09', '2026-07-15')).toHaveLength(2)

    // Choose a range in the past (ended before today, 2026-07-15).
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-07-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-07-07' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show' }))
    await pass()
    expect(timeWorkedWith('2026-07-01', '2026-07-07')).toHaveLength(1)

    const courierCountBefore = server.count(COURIER_LINE)

    // Returning after 35 s hidden asks the rider record again, NOT the finished past range.
    setVisibility('hidden')
    await pass(35_000)
    setVisibility('visible')
    await pass()
    expect(server.count(COURIER_LINE)).toBe(courierCountBefore + 1)
    expect(timeWorkedWith('2026-07-01', '2026-07-07')).toHaveLength(1)

    // Switch back to a range that includes today (2026-07-15): returning after 5 s asks it again.
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-07-10' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-07-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show' }))
    await pass()
    expect(timeWorkedWith('2026-07-10', '2026-07-15')).toHaveLength(1)

    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(timeWorkedWith('2026-07-10', '2026-07-15')).toHaveLength(2)
  })
})
