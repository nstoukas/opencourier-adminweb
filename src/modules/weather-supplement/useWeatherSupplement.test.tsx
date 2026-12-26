import React from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { createI18n } from '@/i18n/createI18n'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { fakeServer, ok } from '@/test-utils/fakeServer'
import type { WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { WeatherSupplementLine } from './WeatherSupplementLine'
import { WeatherSupplementPanel } from './WeatherSupplementPanel'

// Tests useWeatherSupplement through the real WeatherSupplementLine and WeatherSupplementPanel, real Redux store,
// real RTK Query, real usePageVisible, and real SDK — only fetch is faked.
const server = fakeServer()

// Fixed clock: 2026-07-15 12:00:00 UTC = 15:00:00 Athens time.
const NOW = new Date('2026-07-15T12:00:00.000Z')
// Ends 15 seconds later: 15:00:15 Athens time (well before the 60 s poll).
const ENDS_IN_15S = '2026-07-15T12:00:15.000Z'

const activePeriod: WeatherSupplementPeriodAdminDto = {
  id: 'ws-timer-1',
  weather: 'RAIN',
  percent: 20,
  startsAt: '2026-07-15T11:00:00.000Z',
  endsAt: ENDS_IN_15S,
  endedAt: null,
  startedBy: 'Eleni',
  endedBy: null,
  endChanges: [],
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

function renderWithStore(ui: React.ReactNode, { signedIn = true } = {}) {
  const store = makeStore()
  if (signedIn) store.dispatch(setAccessToken('admin-token'))
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n('en')}>{ui}</I18nextProvider>
    </Provider>,
  )
}

async function flush(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

describe('useWeatherSupplement polling, visibility, auth, and exact end timer (spec 0112, AC-3, AC-20)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
    setVisibility('visible')
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
        return ok({ percentSetting: 20, current: activePeriod })
      }
      return ok([])
    }
  })

  afterEach(() => {
    cleanup()
    setVisibility('visible')
    jest.useRealTimers()
  })

  // AC-3: at the end time exactly, both the line and the panel go off without waiting for another server answer.
  it('line and panel stay on 1 ms before endsAt and go off at exact endsAt with no new server answer', async () => {
    renderWithStore(
      <>
        <WeatherSupplementLine />
        <WeatherSupplementPanel />
      </>,
    )
    await flush()

    const line = screen.getByTestId('weather-supplement-line')
    expect(line).toHaveTextContent('Harsh weather supplement: on (rain), +20%, until 15:00')
    expect(screen.getByRole('button', { name: 'Switch off' })).toBeInTheDocument()
    const requestsBefore = server.count('GET /api/admin/v1/weather-supplement')
    expect(requestsBefore).toBe(1)

    // 1 ms before the end time: still on, still no extra request.
    await flush(14_999)
    expect(line).toHaveTextContent('Harsh weather supplement: on (rain), +20%, until 15:00')
    expect(screen.getByRole('button', { name: 'Switch off' })).toBeInTheDocument()
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(requestsBefore)

    // Advance that final 1 ms to the exact end time: both go off with zero new network calls.
    await flush(1)
    expect(line).toBeEmptyDOMElement()
    expect(screen.getByText('Harsh weather supplement is off (20%)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch on' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Switch off' })).toBeNull()
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(requestsBefore)
  })

  it('asks once a minute while visible, pauses while hidden, and asks at once when the tab comes back', async () => {
    // Use an open-ended period so no end timer interferes with poll timing.
    server.answer = () => ok({ percentSetting: 20, current: { ...activePeriod, endsAt: null } })

    renderWithStore(<WeatherSupplementLine />)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(1)

    // After 59 s: no second poll yet.
    await flush(59_000)
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(1)

    // At 60 s: second poll fires.
    await flush(1_000)
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(2)

    // Hide the tab and wait 3 minutes: no polls while hidden.
    act(() => setVisibility('hidden'))
    await flush(180_000)
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(2)

    // Return to the tab: asks immediately without waiting a minute.
    act(() => setVisibility('visible'))
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(3)
  })

  it('does not send any request when signed out', async () => {
    renderWithStore(<WeatherSupplementLine />, { signedIn: false })
    await flush(120_000)
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(0)
    expect(screen.getByTestId('weather-supplement-line')).toBeEmptyDOMElement()
  })
})
