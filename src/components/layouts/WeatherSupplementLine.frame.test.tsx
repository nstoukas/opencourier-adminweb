// Spec 0112 (AC-3, AC-7, AC-20, AC-21): the harsh weather line stands on every page for both roles,
// through the real DefaultLayout (adminFrame.tsx).
import { frame, renderFrame, resetFrame } from '@/test-utils/adminFrame'
import { act, screen, within } from '@testing-library/react'
import { fakeServer, ok } from '@/test-utils/fakeServer'
import type { WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'

const server = fakeServer()

// Fixed clock: 2026-07-15 12:00 UTC = 15:00 Athens time (summer, UTC+3).
const NOW = new Date('2026-07-15T12:00:00.000Z')

const activePeriod: WeatherSupplementPeriodAdminDto = {
  id: 'ws-frame-1',
  weather: 'RAIN',
  percent: 20,
  startsAt: '2026-07-15T11:00:00.000Z',
  // 14:00 UTC = 17:00 Athens time today.
  endsAt: '2026-07-15T14:00:00.000Z',
  endedAt: null,
  startedBy: 'Eleni',
  endedBy: null,
  endChanges: [],
}

async function flush(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

describe('WeatherSupplementLine inside DefaultLayout (spec 0112, AC-3, AC-7, AC-20, AC-21)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
    resetFrame()
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/weather-supplement') {
        return ok({ percentSetting: 20, current: activePeriod })
      }
      return ok([])
    }
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it.each([
    ['ADMIN', '/'],
    ['ADMIN', '/deliveries'],
    ['ADMIN', '/couriers'],
    ['ADMIN', '/instance-configuration'],
    ['DISPATCHER', '/'],
    ['DISPATCHER', '/deliveries'],
    ['DISPATCHER', '/partners'],
  ] as const)('shows the line with a link to Dispatch for %s on %s', async (role, pathname) => {
    frame.role = role
    frame.pathname = pathname
    renderFrame(<p>Page body</p>)
    await flush()

    const line = screen.getByTestId('weather-supplement-line')
    expect(line).toHaveAttribute('role', 'status')
    expect(line).toHaveTextContent('Harsh weather supplement: on (rain), +20%, until 17:00')
    const link = within(line).getByRole('link', { name: 'Open Dispatch' })
    expect(link).toHaveAttribute('href', '/')
  })

  it('shows the line in Greek through the real frame', async () => {
    frame.role = 'DISPATCHER'
    frame.pathname = '/deliveries'
    renderFrame(<p>Περιεχόμενο</p>, { language: 'el' })
    await flush()

    const line = screen.getByTestId('weather-supplement-line')
    expect(line).toHaveTextContent('Προσαύξηση κακοκαιρίας: ισχύει (βροχή), +20%, έως 17:00')
    expect(within(line).getByRole('link', { name: 'Άνοιγμα συντονισμού' })).toHaveAttribute('href', '/')
  })

  it('shows nothing when the supplement is off', async () => {
    server.answer = () => ok({ percentSetting: 20, current: null })
    frame.pathname = '/deliveries'
    renderFrame()
    await flush()

    expect(screen.getByTestId('weather-supplement-line')).toBeEmptyDOMElement()
  })

  it('disappears from the frame at exact endsAt without a new server answer (AC-3)', async () => {
    // Ends 20 seconds after NOW.
    server.answer = () =>
      ok({ percentSetting: 20, current: { ...activePeriod, endsAt: '2026-07-15T12:00:20.000Z' } })
    frame.pathname = '/deliveries'
    renderFrame()
    await flush()

    const line = screen.getByTestId('weather-supplement-line')
    expect(line).toHaveTextContent('Harsh weather supplement: on (rain), +20%, until 15:00')
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(1)

    await flush(19_999)
    expect(line).toHaveTextContent('Harsh weather supplement: on (rain), +20%, until 15:00')

    await flush(1)
    expect(line).toBeEmptyDOMElement()
    expect(server.count('GET /api/admin/v1/weather-supplement')).toBe(1)
  })
})
