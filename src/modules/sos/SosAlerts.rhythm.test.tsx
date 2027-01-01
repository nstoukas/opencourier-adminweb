// Row 438: The SOS check keeps its rhythm across new frames, through the real Redux store,
// the real useGetCurrentSosQuery hook, fake timers, and a faked network (only fetch is faked).
import React from 'react'
import { act, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { fakeServer, ok, refused } from '@/test-utils/fakeServer'
import type { SosIncidentAdminDto } from '@/backend-admin-sdk'
import { SosAlerts } from './SosAlerts'

const server = fakeServer()

// Fixed start clock: t = 0 ms.
const START_MS = Date.UTC(2027, 0, 1, 10, 0, 0)

function makeActiveIncident(startedAtMs: number): SosIncidentAdminDto {
  return {
    id: 'sos-rhythm-1',
    state: 'ACTIVE',
    courier: { id: 'c-1', firstName: 'Nikos', lastName: 'Kazantzakis' },
    deliveryId: null,
    startedAt: new Date(startedAtMs).toISOString(),
    createdAt: new Date(startedAtMs).toISOString(),
    safeAt: null,
    falseAlarmAt: null,
    closedAt: null,
    closedBy: null,
    outcome: null,
    note: null,
    pointsDeletedAt: null,
  }
}

// Advances fake timers and flushes RTK Query's async fetch promises.
async function advance(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

describe('SosAlerts rhythm across remounted frames (row 438)', () => {
  let requestTimesMs: number[]

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(START_MS)
    requestTimesMs = []
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/sos' && req.search === '?status=current') {
        requestTimesMs.push(Date.now() - START_MS)
        return ok([])
      }
      return ok([])
    }
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('keeps SOS checks at most 10 s apart when frames remount every 4 s for 60 s', async () => {
    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))

    const view = render(
      <Provider store={store}>
        <SosAlerts key={0} />
      </Provider>,
    )
    await advance(0)

    // Remount SosAlerts under a fresh key every 4 s for 60 s (simulating a frame being rebuilt).
    for (let step = 1; step <= 15; step++) {
      await advance(4_000)
      view.rerender(
        <Provider store={store}>
          <SosAlerts key={step} />
        </Provider>,
      )
      await advance(0)
    }

    expect(requestTimesMs.length).toBeGreaterThan(1)
    expect(requestTimesMs[0]).toBe(0)

    // No two consecutive requests may be more than 10 s apart.
    for (let i = 1; i < requestTimesMs.length; i++) {
      const current = requestTimesMs[i] ?? Infinity
      const previous = requestTimesMs[i - 1] ?? 0
      expect(current - previous).toBeLessThanOrEqual(10_000)
    }
    // Nor may there be a silent stretch longer than 10 s at the end of the 60 s window.
    const last = requestTimesMs[requestTimesMs.length - 1] ?? 0
    expect(60_000 - last).toBeLessThanOrEqual(10_000)
  })

  it('with the last answer at 0 s and a new frame at 9 s, asks immediately at 9 s rather than waiting until 19 s', async () => {
    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))

    const view = render(
      <Provider store={store}>
        <SosAlerts key={0} />
      </Provider>,
    )
    await advance(0)
    expect(requestTimesMs).toEqual([0])

    // 9 s later, before the 10 s ticker fires, a new frame mounts.
    await advance(9_000)
    expect(requestTimesMs).toEqual([0])

    view.rerender(
      <Provider store={store}>
        <SosAlerts key={1} />
      </Provider>,
    )
    await advance(0)

    // refetchOnMountOrArgChange: true asks right at 9 s (whereas `10` would treat the 9 s cache as fresh and wait until 19 s).
    expect(requestTimesMs).toEqual([0, 9_000])
  })

  it('draws the red banner within 10 s when the server starts answering with an ACTIVE incident while frames keep changing', async () => {
    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))

    let incidentStartedAt: number | null = null
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/sos' && req.search === '?status=current') {
        requestTimesMs.push(Date.now() - START_MS)
        return ok(incidentStartedAt === null ? [] : [makeActiveIncident(incidentStartedAt)])
      }
      return ok([])
    }

    const view = render(
      <Provider store={store}>
        <SosAlerts key={0} />
      </Provider>,
    )
    await advance(0)
    expect(screen.queryByTestId('sos-banners')).toBeNull()

    // At t = 2 s an SOS begins on the server while the admin keeps changing pages every 4 s.
    await advance(2_000)
    incidentStartedAt = Date.now()

    // t = 4 s: first frame change after the SOS started (2 s into the SOS).
    await advance(2_000)
    view.rerender(
      <Provider store={store}>
        <SosAlerts key={1} />
      </Provider>,
    )
    await advance(0)

    // t = 8 s: another frame change (6 s into the SOS, well within the 10 s bound).
    await advance(4_000)
    view.rerender(
      <Provider store={store}>
        <SosAlerts key={2} />
      </Provider>,
    )
    await advance(0)

    // Banner must already be visible within 10 s of the incident starting.
    const banners = screen.getByTestId('sos-banners')
    expect(banners).toHaveTextContent('SOS: Nikos Kazantzakis')
  })

  it('asks nothing while signed out, even across time and frame changes', async () => {
    const store = makeStore()
    // No accessToken dispatched: signed out.

    const view = render(
      <Provider store={store}>
        <SosAlerts key={0} />
      </Provider>,
    )
    await advance(0)

    await advance(10_000)
    view.rerender(
      <Provider store={store}>
        <SosAlerts key={1} />
      </Provider>,
    )
    await advance(10_000)

    expect(requestTimesMs).toEqual([])
    expect(server.sent).toHaveLength(0)
  })

  it('shows the unreachable warning within 10 s if the backend starts failing while frames keep changing', async () => {
    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))

    let fail = false
    server.answer = (req) => {
      if (req.method === 'GET' && req.path === '/api/admin/v1/sos' && req.search === '?status=current') {
        requestTimesMs.push(Date.now() - START_MS)
        return fail ? refused(503, 'UNAVAILABLE', 'Service down') : ok([])
      }
      return ok([])
    }

    const view = render(
      <Provider store={store}>
        <SosAlerts key={0} />
      </Provider>,
    )
    await advance(0)
    expect(screen.queryByTestId('sos-unreachable')).toBeNull()

    // Backend goes down, then a new frame opens 4 s later.
    fail = true
    await advance(4_000)
    view.rerender(
      <Provider store={store}>
        <SosAlerts key={1} />
      </Provider>,
    )
    await advance(0)

    expect(screen.getByTestId('sos-unreachable')).toBeInTheDocument()
  })
})
