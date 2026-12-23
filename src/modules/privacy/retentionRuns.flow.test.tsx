// Spec 0078 (AC-12) on the real store, the real RTK slice and the real SDK: only the network is replaced.
// It covers what a mocked hook can't: the address asked, the sign in sent, one request shared by the page and the
// menu's mark, and an older server that has no such route.
// The parity check reads the backend beside this repo (or OPENCOURIER_BACKEND_DIR; REQUIRE_BACKEND=1 makes absence a failure).
import React from 'react'
import path from 'path'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { getBackendPaths, loadBackendSharedFile, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import { ErasingJobsCard, StoppedJobsAlert } from './ErasingJobsCard'
import { PrivacyBadge } from './PrivacyBadge'

const mockGet = jest.fn()
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../api').prepareAdminSdk as jest.Mock

const late = {
  jobs: [{ job: 'customer-details-retention', lastSuccessAt: '2026-12-12T02:40:00.000Z', lastErasedCount: 2, warning: true }],
  warning: true,
  deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null },
}

// What fetch answers, as far as the SDK reads it (jsdom has no Response).
function reply(status: number, body: unknown) {
  const response = {
    status,
    ok: status < 400,
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => response,
  }
  return response
}

function renderBoth() {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  // The SDK as the app builds it, with a stand in for the network.
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockGet })
  )
  return render(
    <Provider store={store}>
      <PrivacyBadge />
      <StoppedJobsAlert />
      <ErasingJobsCard />
    </Provider>
  )
}

describe('the erasing jobs through the real store and SDK (spec 0078, AC-12)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => jest.restoreAllMocks())

  it('asks GET /api/admin/v1/retention-runs once for all three, signed in, and they warn', async () => {
    mockGet.mockResolvedValue(reply(200, late))
    renderBoth()

    expect(await screen.findByRole('img', { name: 'An erasing job has not succeeded for 48 hours' })).toHaveTextContent('!')
    expect(screen.getByRole('alert')).toHaveTextContent('An erasing job has stopped')

    expect(mockGet).toHaveBeenCalledTimes(1)
    const [url, init] = mockGet.mock.calls[0]
    expect(url).toBe('http://api.test/api/admin/v1/retention-runs')
    expect(init.method).toBe('GET')
    expect(init.headers.Authorization).toBe('Bearer admin-token')
  })

  it('an older server (404): the page says it could not load and the menu shows "?", never silence', async () => {
    mockGet.mockResolvedValue(reply(404, { statusCode: 404, message: 'Cannot GET /api/admin/v1/retention-runs' }))
    renderBoth()

    expect(await screen.findByRole('img', { name: 'The erasing jobs could not be checked' })).toHaveTextContent('?')
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The erasing jobs could not be loaded. Try again in a moment.')
    )
    expect(screen.queryByRole('table')).toBeNull()
  })

  // Spec 0104, AC-5 and AC-27: the real request behind Try again.
  it('Try again after a failed load asks again, shows the table and keeps the keyboard\'s place', async () => {
    mockGet.mockResolvedValueOnce(reply(500, { statusCode: 500 })).mockResolvedValue(reply(200, late))
    renderBoth()

    const button = await screen.findByRole('button', { name: 'Try again' })
    button.focus()
    fireEvent.click(button)

    expect(await screen.findByRole('table', { name: 'Automatic erasing' })).toBeInTheDocument()
    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    const section = screen.getByRole('heading', { name: 'Automatic erasing' }).closest('section')
    expect(section).toContainElement(document.activeElement as HTMLElement)
  })
})

// Review of slice 1, M1: a page change or a return to the tab starts the ten minute timer again from zero, so the age
// of the answer has to decide, or an admin who keeps moving never sees that a job stopped.
describe('when the erasing jobs are asked for again (spec 0078, AC-12)', () => {
  const START = new Date('2026-12-16T08:00:00.000Z').getTime()
  const MINUTE = 60_000
  const allWell = { ...late, jobs: [{ ...late.jobs[0], warning: false }], warning: false }

  // Moves the clock without firing the timer, as a page change that starts the timer again does.
  const minutesIn = (minutes: number) => jest.setSystemTime(START + minutes * MINUTE)

  function setTabVisible(visible: boolean) {
    Object.defineProperty(document, 'visibilityState', { value: visible ? 'visible' : 'hidden', configurable: true })
    Object.defineProperty(document, 'hidden', { value: !visible, configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  // One store, as in the app, where every page draws its own menu: opening a page draws the mark anew.
  function openPages() {
    const store = makeStore()
    store.dispatch(setAccessToken('admin-token'))
    mockPrepareAdminSdk.mockImplementation(
      (accessToken: string) =>
        new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockGet })
    )
    const page = (name: string) => (
      <Provider store={store}>
        <div key={name}>
          <PrivacyBadge />
          {name === 'privacy' ? (
            <>
              <StoppedJobsAlert />
              <ErasingJobsCard />
            </>
          ) : (
            <p>{name}</p>
          )}
        </div>
      </Provider>
    )
    const view = render(page('deliveries'))
    return { open: (name: string) => view.rerender(page(name)) }
  }

  const mark = () => screen.queryByRole('img', { name: 'An erasing job has not succeeded for 48 hours' })
  // Lets an answer that is on its way land, so "asked once" is not read too early.
  const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(50)))

  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    jest.useFakeTimers({ now: START })
    mockGet.mockResolvedValueOnce(reply(200, allWell)).mockResolvedValue(reply(200, late))
  })
  afterEach(() => {
    setTabVisible(true)
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('a page change asks again once the answer is ten minutes old, and not before', async () => {
    const { open } = openPages()
    await settle()
    expect(mockGet).toHaveBeenCalledTimes(1)

    minutesIn(9)
    open('couriers')
    await settle()
    expect(mockGet).toHaveBeenCalledTimes(1)
    expect(mark()).toBeNull()

    minutesIn(11)
    open('restaurants')
    await settle()
    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(mark()).toHaveTextContent('!')
  })

  it('opening the Privacy page always asks, however new the answer is', async () => {
    const { open } = openPages()
    await settle()

    minutesIn(1)
    open('privacy')
    await settle()
    // Once for the page and its mark together.
    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('alert')).toHaveTextContent('An erasing job has stopped')
  })

  it('coming back to the tab asks again once the answer is ten minutes old, and not before', async () => {
    openPages()
    await settle()

    setTabVisible(false)
    minutesIn(9)
    setTabVisible(true)
    await settle()
    expect(mockGet).toHaveBeenCalledTimes(1)

    setTabVisible(false)
    minutesIn(11)
    setTabVisible(true)
    await settle()
    expect(mockGet).toHaveBeenCalledTimes(2)
    expect(mark()).toHaveTextContent('!')
  })
})

const backendPaths = getBackendPaths()
if (backendPaths.shouldSkip) warnBackendAbsentOnce(backendPaths.backendDir, 'the erasing job names check (spec 0078)')
const describeBackend = backendPaths.shouldSkip ? describe.skip : describe

describeBackend('the job names against the backend (src/domains/privacy/retention-jobs.ts)', () => {
  it.each(['en', 'el'] as const)('%s has plain words for every job the backend records, and for no other', (language) => {
    const { RETENTION_JOBS } = loadBackendSharedFile<{ RETENTION_JOBS: readonly string[] }>(
      path.join(backendPaths.backendDir, 'src/domains/privacy/retention-jobs.ts')
    )
    const names = createI18n(language).t('privacy.jobs.name', { returnObjects: true }) as unknown as Record<string, string>
    expect(RETENTION_JOBS.length).toBeGreaterThan(0)
    expect(Object.keys(names).sort()).toEqual(Array.from(RETENTION_JOBS).sort())
  })
})
