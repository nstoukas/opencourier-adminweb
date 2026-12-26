// Row 418: dashboard queries that pause while the tab is hidden ask once when the tab comes back.
// Tests the real Redux store (`makeStore`), real RTK Query `api` slice and `refreshOnReturn` with fetch faked.
import React from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { act, cleanup, render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { api } from '@/api'
import { useGetDispatchStopsQuery } from '@/api/dispatchStopApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { authSlice, setAccessToken } from '@/modules/auth/slices/authSlice'
import { fakeServer, ok, refused } from '@/test-utils/fakeServer'
import { refreshOnReturn } from './refreshOnReturn'
import { makeStore } from './store'

const server = fakeServer()

const STOPS_LINE = 'GET /api/admin/v1/dispatch-stops'
const EMPTY_STOPS = { current: null, scheduled: [], recent: [] }
// Fixed clock so no test depends on today's date.
const START_TIME = new Date('2026-07-15T12:00:00.000Z')

// Sets `document.visibilityState` without firing an event (used to start a tab in the background).
function defineVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
}

// Moves the tab between visible and hidden and fires the browser's `visibilitychange` event.
function setVisibility(state: 'visible' | 'hidden') {
  defineVisibility(state)
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

// Advances fake timers and flushes any promises started by RTK Query.
async function pass(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

// Spies on addEventListener so every listener a store registers is removed after each test.
let windowAdded: jest.SpyInstance
let documentAdded: jest.SpyInstance

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(START_TIME)
  defineVisibility('visible')
  server.answer = () => ok(EMPTY_STOPS)
  windowAdded = jest.spyOn(window, 'addEventListener')
  documentAdded = jest.spyOn(document, 'addEventListener')
})

afterEach(() => {
  cleanup()
  for (const [type, listener] of windowAdded.mock.calls) window.removeEventListener(type, listener)
  for (const [type, listener] of documentAdded.mock.calls) document.removeEventListener(type, listener)
  windowAdded.mockRestore()
  documentAdded.mockRestore()
  defineVisibility('visible')
  jest.useRealTimers()
})

function StopsReader({
  refetchOnFocus,
  refetchOnReconnect,
  skip = false,
  pollMs = 0,
}: {
  refetchOnFocus?: boolean
  refetchOnReconnect?: boolean
  skip?: boolean
  pollMs?: number
}) {
  const pageVisible = usePageVisible()
  useGetDispatchStopsQuery(undefined, {
    skip,
    refetchOnFocus,
    refetchOnReconnect,
    pollingInterval: pollMs > 0 && pageVisible ? pollMs : 0,
  })
  return null
}

function mountWithRealStore(ui: React.ReactElement) {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  const view = render(<Provider store={store}>{ui}</Provider>)
  return { store, ...view }
}

// Builds a store without calling `makeStore`, so tests can call `refreshOnReturn` directly and keep its cleanup function.
function makeBareStore() {
  const store = configureStore({
    reducer: {
      [authSlice.name]: authSlice.reducer,
      [api.reducerPath]: api.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(api.middleware) as any,
  })
  store.dispatch(setAccessToken('admin-token'))
  return store
}

describe('refreshOnReturn: return threshold, window focus, hiding and deduplication (clause 1)', () => {
  it('asks exactly once when returning after 5 seconds or more hidden, and hides without asking', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // Hiding the tab asks nothing, even if hidden for a long time.
    setVisibility('hidden')
    await pass(5_000)
    expect(server.count(STOPS_LINE)).toBe(1)

    // Coming back at exactly 5 seconds asks once immediately.
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
  })

  it('asks nothing after 4.9 s hidden when less than 30 s have passed since the store was made or the last ask', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // 4.9 s hidden, less than 30 s since the store was made -> no refetch.
    setVisibility('hidden')
    await pass(4_900)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // A long hide (5 s) asks and resets the 30 s clock.
    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)

    // Another 4.9 s hide right after that ask (< 30 s since last ask) -> still no refetch.
    await pass(10_000)
    setVisibility('hidden')
    await pass(4_900)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
  })

  it('ignores window focus events, even after more than 30 seconds', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    await pass(5_000)
    act(() => {
      window.dispatchEvent(new Event('blur'))
      window.dispatchEvent(new Event('focus'))
    })
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // Even well past the 30 s mark, clicking into the window must ask nothing.
    await pass(35_000)
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
  })

  it('hiding asks nothing even after 30 seconds have passed', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    await pass(35_000)
    setVisibility('hidden')
    await pass(10_000)
    expect(server.count(STOPS_LINE)).toBe(1)
  })

  it('sends one request when two components subscribe to the same query', async () => {
    mountWithRealStore(
      <>
        <StopsReader refetchOnFocus />
        <StopsReader refetchOnFocus />
      </>,
    )
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
  })

  it('recovers cleanly on a later return when a return refetch fails', async () => {
    let calls = 0
    server.answer = () => {
      calls += 1
      return calls === 2 ? refused(500, 'ERROR', 'Temporary failure') : ok(EMPTY_STOPS)
    }

    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // First return triggers a refetch that fails with 500.
    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)

    // Next return after 5 s still asks again and succeeds.
    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(3)
  })
})

describe('refreshOnReturn: skipped queries and queries without the flag (clause 2)', () => {
  it('keeps a skipped query unasked on return, even after a long hide and over 30 s', async () => {
    mountWithRealStore(<StopsReader skip refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(0)

    setVisibility('hidden')
    await pass(35_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(0)
  })

  it('keeps a query without refetchOnFocus unasked on return', async () => {
    mountWithRealStore(<StopsReader />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    setVisibility('hidden')
    await pass(35_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
  })

  it('keeps a query with refetchOnFocus: false unasked on return', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus={false} />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    setVisibility('hidden')
    await pass(35_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
  })
})

describe('refreshOnReturn: polling stays paused while hidden and resumes on return (clause 3)', () => {
  it('polls while visible, stops while hidden, asks once on return after 5 s, then polls again every 30 s', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus pollMs={30_000} />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // Polls while visible at 30 s.
    await pass(29_900)
    expect(server.count(STOPS_LINE)).toBe(1)
    await pass(100)
    expect(server.count(STOPS_LINE)).toBe(2)

    // Hidden for 60 s: zero polls while hidden.
    setVisibility('hidden')
    await pass(60_000)
    expect(server.count(STOPS_LINE)).toBe(2)

    // Back to visible: asks immediately (3), then waits a full 30 s before polling again (4).
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(3)

    await pass(29_900)
    expect(server.count(STOPS_LINE)).toBe(3)
    await pass(100)
    expect(server.count(STOPS_LINE)).toBe(4)
  })
})

describe('refreshOnReturn: repeated short looks away and config.focused (clause 4)', () => {
  it('asks on the first 3 s look away once 30 s have passed since the last ask, keeping config.focused true', async () => {
    const { store } = mountWithRealStore(<StopsReader refetchOnFocus pollMs={30_000} />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
    expect(store.getState().api.config.focused).toBe(true)

    // 1st short look away: 17 s visible + 3 s hidden -> returns at t = 20 s (< 30 s since start). Does not ask.
    await pass(17_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
    expect(store.getState().api.config.focused).toBe(true)

    // 2nd short look away: 17 s visible + 3 s hidden -> returns at t = 40 s (>= 30 s since start). Asks once!
    await pass(17_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
    expect(store.getState().api.config.focused).toBe(true)

    // 3rd short look away: returns at t = 60 s (only 20 s after t = 40 s ask). Does not ask.
    await pass(17_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
    expect(store.getState().api.config.focused).toBe(true)

    // 4th short look away: returns at t = 80 s (40 s after t = 40 s ask). Asks again!
    await pass(17_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(3)
    expect(store.getState().api.config.focused).toBe(true)
  })

  it('respects the exact 30 s boundary for short looks away (29.9 s does not ask, 30.0 s does)', async () => {
    const { store } = mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // Returns at t = 29,900 ms after a 2 s hide: still under 30 s -> does not ask.
    await pass(27_900)
    setVisibility('hidden')
    await pass(2_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
    expect(store.getState().api.config.focused).toBe(true)

    // Next short look away (100 ms) returns at t = 30,000 ms -> asks!
    setVisibility('hidden')
    await pass(100)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
    expect(store.getState().api.config.focused).toBe(true)
  })
})

describe('refreshOnReturn: multiple hides and opening in a background tab (clause 4b)', () => {
  it('counts each hide separately: a short hide then a long hide asks once on the long one', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // First hide: 3 s (short) -> asks nothing.
    await pass(2_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // Second hide: 5 s (long) -> asks once.
    await pass(2_000)
    setVisibility('hidden')
    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
  })

  it('does not add two short hides together to reach 5 seconds', async () => {
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // First hide: 3 s -> returns without asking.
    await pass(1_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    // Second hide: 3 s (total hidden 6 s across two hides, each < 5 s) -> still asks nothing.
    await pass(1_000)
    setVisibility('hidden')
    await pass(3_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
  })

  it('counts from the opening when a page opens in a background tab (5 s asks, 4.9 s does not)', async () => {
    // Open the tab while already hidden for 5 s -> returning asks once.
    defineVisibility('hidden')
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    await pass(5_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)

    cleanup()

    // A fresh tab opened while hidden for only 4.9 s -> returning asks nothing.
    server.sent.length = 0
    defineVisibility('hidden')
    mountWithRealStore(<StopsReader refetchOnFocus />)
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    await pass(4_900)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
  })
})

describe('refreshOnReturn: online/offline forwarding and listener cleanup (clause 5)', () => {
  it('forwards online and offline events to RTK Query and removes every listener on cleanup', async () => {
    const store = makeBareStore()
    const unsubscribe = refreshOnReturn(store.dispatch)

    render(
      <Provider store={store}>
        <StopsReader refetchOnFocus refetchOnReconnect />
      </Provider>,
    )
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)
    expect(store.getState().api.config.online).toBe(true)

    // Offline event updates RTK Query state.
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(store.getState().api.config.online).toBe(false)

    // Online event updates RTK Query state back to true and triggers refetchOnReconnect.
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await pass()
    expect(store.getState().api.config.online).toBe(true)
    expect(server.count(STOPS_LINE)).toBe(2)

    // After cleanup, visibilitychange and offline/online events do nothing.
    unsubscribe()

    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(store.getState().api.config.online).toBe(true)

    setVisibility('hidden')
    await pass(10_000)
    setVisibility('visible')
    await pass()
    expect(server.count(STOPS_LINE)).toBe(2)
  })

  it('also removes the online listener on cleanup (offline -> cleanup -> online does not reconnect)', async () => {
    const store = makeBareStore()
    const unsubscribe = refreshOnReturn(store.dispatch)

    render(
      <Provider store={store}>
        <StopsReader refetchOnFocus refetchOnReconnect />
      </Provider>,
    )
    await pass()
    expect(server.count(STOPS_LINE)).toBe(1)

    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(store.getState().api.config.online).toBe(false)

    // Clean up while offline: a later online event must neither flip config.online nor refetch.
    unsubscribe()

    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await pass()
    expect(store.getState().api.config.online).toBe(false)
    expect(server.count(STOPS_LINE)).toBe(1)
  })
})
