import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { createI18n } from '@/i18n/createI18n'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { fakeServer, ok, refused } from '@/test-utils/fakeServer'
import type { WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { WeatherSupplementPeriods } from './WeatherSupplementPeriods'

// Tests WeatherSupplementPeriods polling and visibility over the real Redux store, RTK Query, usePageVisible, and SDK.
const server = fakeServer()

// Fixed clock: 2026-07-15 12:00:00 UTC = 15:00:00 Athens time.
const NOW = new Date('2026-07-15T12:00:00.000Z')

const openPeriod: WeatherSupplementPeriodAdminDto = {
  id: 'ws-p-1',
  weather: 'RAIN',
  percent: 20,
  startsAt: '2026-07-15T11:00:00.000Z',
  endsAt: null,
  endedAt: null,
  startedBy: 'Eleni',
  endedBy: null,
  endChanges: [],
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

function togglePeriods(open: boolean) {
  const details = screen.getByText('Harsh weather periods').closest('details') as HTMLDetailsElement
  details.open = open
  fireEvent(details, new Event('toggle'))
}

function renderPeriods(initialCurrent: WeatherSupplementPeriodAdminDto | null = openPeriod) {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  const i18n = createI18n('en')
  const ui = (current: WeatherSupplementPeriodAdminDto | null) => (
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>
        <WeatherSupplementPeriods current={current} />
      </I18nextProvider>
    </Provider>
  )
  const result = render(ui(initialCurrent))
  return {
    ...result,
    // Updates the `current` prop the way WeatherSupplementPanel does when its state changes.
    setCurrent: (next: WeatherSupplementPeriodAdminDto | null) => result.rerender(ui(next)),
  }
}

async function flush(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

describe('WeatherSupplementPeriods polling and visibility (spec 0112, row 416 review)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
    setVisibility('visible')
  })

  afterEach(() => {
    cleanup()
    setVisibility('visible')
    jest.useRealTimers()
  })

  it('does not fetch while folded, even after several minutes with the tab visible', async () => {
    server.answer = () => ok([openPeriod])
    renderPeriods()

    await flush(180_000)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(0)
  })

  it('polls every minute while open and visible, shows another admin ending a period, pauses when hidden, and stops when folded', async () => {
    let periods: WeatherSupplementPeriodAdminDto[] = [openPeriod]
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement/periods') return ok(periods)
      return ok([])
    }

    renderPeriods()
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(0)

    // Opening the fold fetches immediately and shows the active period.
    togglePeriods(true)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    expect(screen.getByText('On now')).toBeInTheDocument()

    // Another admin switches it off; nothing changes yet at 59 s.
    periods = [{ ...openPeriod, endedAt: '2026-07-15T12:00:30.000Z', endedBy: 'Nikos' }]
    await flush(59_000)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    expect(screen.getByText('On now')).toBeInTheDocument()

    // At 60 s: polls again and shows the updated "switched off by Nikos" row.
    await flush(1_000)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(2)
    expect(screen.queryByText('On now')).toBeNull()
    expect(screen.getByText(/switched off by Nikos/)).toBeInTheDocument()

    // Hide the tab and wait 3 minutes: no polls while hidden.
    act(() => setVisibility('hidden'))
    await flush(180_000)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(2)

    // Bring the tab back to front: asks at once on return (row 418), then resumes polling each minute.
    act(() => setVisibility('visible'))
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(3)
    await flush(60_000)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(4)

    // Fold the list closed while visible and wait 3 minutes: no polls while folded.
    togglePeriods(false)
    await flush(180_000)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(4)
  })

  it('shows the load error notice when initial load or a later poll fails', async () => {
    let fail = true
    server.answer = () => (fail ? refused(500, 'ERROR', 'Server down') : ok([openPeriod]))
    renderPeriods()

    togglePeriods(true)
    await flush()
    expect(screen.getByText('Could not load the harsh weather periods.')).toBeInTheDocument()

    // Next minute's poll succeeds and renders the list.
    fail = false
    await flush(60_000)
    expect(screen.queryByText('Could not load the harsh weather periods.')).toBeNull()
    expect(screen.getByText('Eleni')).toBeInTheDocument()

    // A later poll failure surfaces the stale-refresh notice while keeping the last loaded row visible.
    fail = true
    await flush(60_000)
    expect(screen.getByText(/Could not refresh\./)).toBeInTheDocument()
    expect(screen.getByText('Eleni')).toBeInTheDocument()
  })

  it('asks again at once when open and current is switched off (current becomes null)', async () => {
    let periods: WeatherSupplementPeriodAdminDto[] = [openPeriod]
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement/periods') return ok(periods)
      return ok([])
    }

    const { setCurrent } = renderPeriods(openPeriod)
    togglePeriods(true)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    expect(screen.getByText('On now')).toBeInTheDocument()

    // Panel switches off -> current becomes null; periods must refetch immediately without waiting 60 s.
    periods = [{ ...openPeriod, endedAt: '2026-07-15T12:00:05.000Z', endedBy: 'Nikos' }]
    setCurrent(null)
    await flush(0)

    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(2)
    expect(screen.queryByText('On now')).toBeNull()
    expect(screen.getByText(/switched off by Nikos/)).toBeInTheDocument()
  })

  it('asks again at once when open and current gets a moved end time', async () => {
    const withEnd: WeatherSupplementPeriodAdminDto = {
      ...openPeriod,
      endsAt: '2026-07-15T14:00:00.000Z',
    }
    const movedEnd: WeatherSupplementPeriodAdminDto = {
      ...openPeriod,
      endsAt: '2026-07-15T16:00:00.000Z',
      endChanges: [
        {
          at: '2026-07-15T12:00:05.000Z',
          from: '2026-07-15T14:00:00.000Z',
          to: '2026-07-15T16:00:00.000Z',
          by: 'Maria',
        },
      ],
    }
    let periods: WeatherSupplementPeriodAdminDto[] = [withEnd]
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement/periods') return ok(periods)
      return ok([])
    }

    const { setCurrent } = renderPeriods(withEnd)
    togglePeriods(true)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    expect(screen.queryByText(/Maria changed the end time/)).toBeNull()

    // Another admin moves the end time -> current.endsAt changes; periods refetches immediately.
    periods = [movedEnd]
    setCurrent(movedEnd)
    await flush(0)

    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(2)
    expect(screen.getByText(/Maria changed the end time/)).toBeInTheDocument()
  })

  it('asks again at once when open and the planned end time is reached so the row stops saying "On now"', async () => {
    const endingSoon: WeatherSupplementPeriodAdminDto = {
      ...openPeriod,
      endsAt: '2026-07-15T12:00:15.000Z',
    }
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement/periods') return ok([endingSoon])
      return ok([])
    }

    const { setCurrent } = renderPeriods(endingSoon)
    togglePeriods(true)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
    expect(screen.getByText('On now')).toBeInTheDocument()

    // At exact endsAt (15 s later, before the 60 s poll), the panel passes current: null.
    jest.setSystemTime(NOW.getTime() + 15_000)
    setCurrent(null)
    await flush(0)

    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(2)
    expect(screen.queryByText('On now')).toBeNull()
    expect(screen.getByText('Wed 15 Jul, 15:00, at its end time')).toBeInTheDocument()
  })

  it('asks nothing when current changes while folded (before ever opening, and after folding closed again)', async () => {
    server.answer = () => ok([openPeriod])
    const movedEnd: WeatherSupplementPeriodAdminDto = { ...openPeriod, endsAt: '2026-07-15T16:00:00.000Z' }

    const { setCurrent } = renderPeriods(openPeriod)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(0)

    // Folded from the start: moving end time or switching off asks nothing.
    setCurrent(movedEnd)
    await flush(0)
    setCurrent(null)
    await flush(0)
    setCurrent(openPeriod)
    await flush(0)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(0)

    // Open once (fetches once), then fold closed again.
    togglePeriods(true)
    await flush()
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)

    togglePeriods(false)
    await flush()

    // While folded again, changing current must ask nothing.
    setCurrent(movedEnd)
    await flush(0)
    setCurrent(null)
    await flush(0)
    expect(server.count('GET /api/admin/v1/weather-supplement/periods')).toBe(1)
  })
})
