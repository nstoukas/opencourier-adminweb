// Spec 0108 (AC-23, AC-24): the guard around every signed in page, with the real frame (menu, Go to page, phone bar,
// badges, SOS strips), the real API calls and SDK. Only `fetch`, the router and the chat socket are faked.
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { fakeServer, ok, refused, FakeResponse } from '../../../test-utils/fakeServer'
import { makeStore } from '../../../redux/store'
import { createI18n } from '../../../i18n/createI18n'
import { setAccessToken } from '../slices/authSlice'
import { api } from '../../../api'
import { DefaultLayout } from '../../../components/layouts/DefaultLayout'
import { useGetDashboardLoginsQuery } from '../../../api/dashboardLoginApi'
import { RoleGuard } from './RoleGuard'

// The route's pattern, as Next gives it. A test sets it before drawing.
let mockPathname = '/'
jest.mock('next/navigation', () => ({ usePathname: () => mockPathname }))
jest.mock('next/router', () => {
  const router = { push: () => Promise.resolve(true), replace: () => Promise.resolve(true), query: {}, isReady: true }
  const now = () => ({ ...router, pathname: mockPathname, asPath: mockPathname })
  return { __esModule: true, default: router, ...router, useRouter: now }
})
jest.mock('socket.io-client', () => ({
  io: () => ({ on: jest.fn(), off: jest.fn(), removeAllListeners: jest.fn(), disconnect: jest.fn(), io: { on: jest.fn() } }),
}))

const server = fakeServer()
const ME = '/api/admin/v1/auth/me'
const SOS = 'GET /api/admin/v1/sos'
const PAGE_CALL = 'GET /api/admin/v1/dashboard-logins'
// The menu's counts that only an admin may ask for.
const ADMIN_COUNTS = [
  'GET /api/admin/v1/review-requests/count',
  'GET /api/admin/v1/retention-runs',
  'GET /api/admin/v1/data-requests/due',
]

const me = (...role: string[]) => ok({ id: 'me', role, email: 'me@coop.gr', displayName: 'Eleni' })
const sos = () =>
  ok([{ id: 'sos-1', state: 'ACTIVE', triggeredAt: new Date().toISOString(), courier: { id: 'r1', firstName: 'Nikos', lastName: 'P' } }])

// What the server says to everything the frame asks; `whoami` is the answer to "who am I".
function serve(whoami: () => FakeResponse | Promise<FakeResponse>) {
  server.answer = (request) => {
    if (request.path === ME) return whoami()
    if (request.path === '/api/admin/v1/sos') return sos()
    if (request.path.endsWith('/chat/unread-count')) return ok({ count: 0 })
    return ok({})
  }
}

beforeEach(() => {
  mockPathname = '/'
  document.documentElement.removeAttribute('style')
})

// A page as the app's pages are: its own frame, and a question of its own the moment it mounts.
function Page() {
  return (
    <DefaultLayout>
      <Asks />
    </DefaultLayout>
  )
}
function Asks() {
  useGetDashboardLoginsQuery()
  return <p>The page itself</p>
}

function open(pathname: string, language: 'en' | 'el' = 'en') {
  mockPathname = pathname
  const store = makeStore()
  store.dispatch(setAccessToken('token'))
  render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <RoleGuard>
          <Page />
        </RoleGuard>
      </I18nextProvider>
    </Provider>,
  )
  return store
}

const links = () => within(screen.getByRole('navigation', { name: 'Main' })).queryAllByRole('link')
const linkNames = () => links().map((link) => link.textContent)
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

describe('until the server has said who you are (AC-23, AC-24)', () => {
  it('draws the loading state and no menu links, sends nothing of the page, and keeps the SOS strips', async () => {
    serve(() => new Promise<FakeResponse>(() => {}))

    open('/')

    expect(await screen.findByText(/Nikos P/)).toBeInTheDocument()
    expect(screen.getByText('Loading…', { selector: '.sr-only' })).toBeInTheDocument()
    expect(links()).toEqual([])
    expect(screen.queryByText('The page itself')).not.toBeInTheDocument()
    expect(server.count(PAGE_CALL)).toBe(0)
    for (const call of ADMIN_COUNTS) expect(server.count(call)).toBe(0)
    expect(server.count(SOS)).toBeGreaterThan(0)
  })

  it('a failed answer offers Try again, which draws the page', async () => {
    let fail = true
    serve(() => (fail ? refused(500, 'ERROR', 'down') : me('ADMIN')))

    open('/')

    expect(await screen.findByText('Your account could not be loaded.')).toBeInTheDocument()
    expect(links()).toEqual([])
    expect(screen.queryByText('The page itself')).not.toBeInTheDocument()
    expect(server.count(PAGE_CALL)).toBe(0)
    expect(screen.getByText(/Nikos P/)).toBeInTheDocument()

    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('The page itself')).toBeInTheDocument()
    await waitFor(() => expect(server.count(PAGE_CALL)).toBe(1))
  })

  it('a later refresh that fails keeps the page', async () => {
    let fail = false
    serve(() => (fail ? refused(500, 'ERROR', 'down') : me('ADMIN')))
    const store = open('/')
    expect(await screen.findByText('The page itself')).toBeInTheDocument()

    fail = true
    act(() => void store.dispatch(api.util.invalidateTags(['Me' as never])))
    await waitFor(() => expect(server.count(`GET ${ME}`)).toBe(2))
    await settle()

    expect(screen.getByText('The page itself')).toBeInTheDocument()
    expect(screen.queryByText('Your account could not be loaded.')).not.toBeInTheDocument()
  })
})

describe('a dispatcher at an admins’ page (AC-24)', () => {
  it.each([
    ['en', 'Only admins can open this page', 'Go to Dispatch'],
    ['el', 'Μόνο διαχειριστές ανοίγουν αυτή τη σελίδα', 'Στον Συντονισμό'],
  ] as const)('reads so, with the way to Dispatch, and nothing of the page is asked (%s)', async (language, title, back) => {
    serve(() => me('DISPATCHER'))

    const store = open('/charges', language)

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: back })).toHaveAttribute('href', '/')
    expect(screen.queryByText('The page itself')).not.toBeInTheDocument()
    await settle()
    expect(server.count(PAGE_CALL)).toBe(0)
    expect(store.getState().auth.accessToken).toBe('token')
    expect(screen.getByText(/Nikos P/)).toBeInTheDocument()
  })

  it('an admin, also one who rides, opens it', async () => {
    serve(() => me('COURIER', 'ADMIN'))

    open('/charges')

    expect(await screen.findByText('The page itself')).toBeInTheDocument()
    expect(screen.queryByText('Only admins can open this page')).not.toBeInTheDocument()
    expect(linkNames()).toContain('Charges')
  })

  it.each(['/404', '/_error'])('%s, Next’s page for a wrong address, is not "admins only"', async (route) => {
    serve(() => me('DISPATCHER'))

    open(route)

    expect(await screen.findByText('The page itself')).toBeInTheDocument()
    expect(screen.queryByText('Only admins can open this page')).not.toBeInTheDocument()
  })
})

// The dispatcher's pages that stand in the menu, from the spec's Access table.
const DISPATCHER_MENU = [
  ['Dispatch', '/'],
  ['Deliveries', '/deliveries'],
  ['Messages', '/chat'],
  ['SOS', '/sos'],
  ['Product reports', '/product-reports'],
  ['Split requests', '/split-requests'],
  ['Couriers', '/couriers'],
  ['Restaurants', '/partners'],
  ['Shift slots', '/shift-slots'],
  ['Address notes', '/address-notes'],
]

describe('a dispatcher’s menu, Go to page and phone bar (AC-23)', () => {
  it('the menu holds only their pages, without the Co-op group, and asks for no admins’ count', async () => {
    serve(() => me('DISPATCHER'))

    open('/')
    await screen.findByText('The page itself')
    await settle()

    expect(links().map((link) => [link.textContent, link.getAttribute('href')])).toEqual(DISPATCHER_MENU)
    const menu = screen.getByRole('navigation', { name: 'Main' })
    expect(within(menu).queryByText('Co-op')).not.toBeInTheDocument()
    expect(within(menu).getByText('People')).toBeInTheDocument()
    for (const call of ADMIN_COUNTS) expect(server.count(call)).toBe(0)
    // The counts of pages they may open are still asked.
    expect(server.lines().some((line) => line.includes('split-requests'))).toBe(true)
  })

  it('an admin’s menu asks for those counts', async () => {
    serve(() => me('ADMIN'))

    open('/')
    await screen.findByText('The page itself')

    await waitFor(() => {
      for (const call of ADMIN_COUNTS) expect(server.count(call)).toBeGreaterThan(0)
    })
  })

  it('Go to page lists the same pages and no others', async () => {
    serve(() => me('DISPATCHER'))
    open('/')
    await screen.findByText('The page itself')

    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })

    const palette = document.querySelector<HTMLElement>('[data-go-to-page]') as HTMLElement
    expect(within(palette).getAllByRole('option').map((option) => option.textContent)).toEqual(
      DISPATCHER_MENU.map(([name]) => name),
    )
    expect(within(palette).queryByText('Co-op')).not.toBeInTheDocument()
  })

  it.each([
    ['DISPATCHER', '/couriers', 'Couriers'],
    ['ADMIN', '/charges', 'Charges'],
    // Refused: the bar does not name a page that is not theirs.
    ['DISPATCHER', '/charges', 'OpenCourier'],
  ])('the phone’s bar for %s at %s says %s', async (role, route, words) => {
    serve(() => me(role))
    open(route)
    await screen.findByRole('link', { name: 'Restaurants' })

    const bar = screen.getByRole('button', { name: 'Open menu', hidden: true }).parentElement as HTMLElement

    expect(bar.querySelector('span.truncate')).toHaveTextContent(words)
  })
})
