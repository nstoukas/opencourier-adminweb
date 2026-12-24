import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import fs from 'fs'
import path from 'path'
import { makeStore } from '../../redux/store'
import { api } from '../../api'
import { selectAccessToken, setAccessToken } from '../../modules/auth/slices/authSlice'
import { openSheet, selectSheets } from '../../modules/shared/slices/sheetManagerSlice'
import { DefaultLayout } from './DefaultLayout'
import { isActivePath } from './navGroups'
import { PageHeader } from './PageHeader'
import { markChosenBeforeSignIn, wasChosenBeforeSignIn } from '../../i18n/languageChoice'
import { EAdminRoutes } from '../../hooks/useAdminPageNavigator'

// Mutable pathname mock for next/navigation
let currentPathname = '/'
jest.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
}))

// Mock config API query for co-op name
const mockUseGetInstanceConfigQuery = jest.fn()
jest.mock('../../api/configApi', () => ({
  useGetInstanceConfigQuery: () => mockUseGetInstanceConfigQuery(),
}))

// Mock chat API query for unread count badge
const mockUseGetChatUnreadCountQuery = jest.fn()
jest.mock('../../api/chatApi', () => ({
  useGetChatUnreadCountQuery: () => mockUseGetChatUnreadCountQuery(),
}))

// Mock review requests API query for open count badge
const mockUseGetReviewRequestCountQuery = jest.fn()
jest.mock('../../api/reviewRequestApi', () => ({
  useGetReviewRequestCountQuery: () => mockUseGetReviewRequestCountQuery(),
}))

// Mock split requests API query for the open count badge (spec 0047)
const mockUseGetSplitRequestCountQuery = jest.fn()
jest.mock('../../api/splitRequestApi', () => ({
  useGetSplitRequestCountQuery: () => mockUseGetSplitRequestCountQuery(),
}))

// Mock the erasing jobs query for the Privacy item's mark (spec 0078)
const mockUseGetRetentionRunsQuery = jest.fn()
jest.mock('../../api/retentionRunApi', () => ({
  useGetRetentionRunsQuery: () => mockUseGetRetentionRunsQuery(),
}))

// Mock the due data requests query for the Data requests item's count (spec 0078, AC-13)
const mockUseGetDataRequestsDueQuery = jest.fn()
jest.mock('../../api/dataRequestApi', () => ({
  useGetDataRequestsDueQuery: () => mockUseGetDataRequestsDueQuery(),
}))

const mockDisconnectChatLive = jest.fn()
jest.mock('../../modules/chat/chatLive', () => {
  const actual = jest.requireActual('../../modules/chat/chatLive')
  return {
    ...actual,
    disconnectChatLive: () => mockDisconnectChatLive(),
  }
})

describe('DefaultLayout and Admin shell (row 86)', () => {
  let store: ReturnType<typeof makeStore>

  beforeEach(() => {
    jest.clearAllMocks()
    currentPathname = '/'
    store = makeStore()
    // Default co-op config
    mockUseGetInstanceConfigQuery.mockReturnValue({
      data: {
        details: {
          name: 'Volos Couriers',
        },
      },
    })
    mockUseGetChatUnreadCountQuery.mockReturnValue({
      data: { count: 0 },
    })
    mockUseGetReviewRequestCountQuery.mockReturnValue({
      data: { open: 0, overdue: 0 },
    })
    mockUseGetSplitRequestCountQuery.mockReturnValue({
      data: { open: 0 },
    })
    mockUseGetRetentionRunsQuery.mockReturnValue({
      data: { jobs: [], warning: false, deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null } },
    })
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 0, overdue: 0 } })
  })

  const renderLayout = (
    ui: React.ReactNode = <div>Page Content</div>,
    props?: React.ComponentProps<typeof DefaultLayout>
  ) => {
    return render(
      <Provider store={store}>
        <DefaultLayout {...props}>{ui}</DefaultLayout>
      </Provider>
    )
  }

  describe('Landmark and Layout Invariants', () => {
    it('renders exactly one <main> element with id="main" and tabIndex={-1}', () => {
      renderLayout()

      const mains = screen.getAllByRole('main')
      expect(mains).toHaveLength(1)

      const main = mains[0] as HTMLElement
      expect(main).toHaveAttribute('id', 'main')
      expect(main).toHaveAttribute('tabIndex', '-1')
      expect(main).toHaveAttribute('data-slot', 'sidebar-inset')
      expect(within(main).getByText('Page Content')).toBeInTheDocument()
    })

    it('Skip to content link points to #main and allows moving focus to the page', () => {
      renderLayout()

      const skipLink = screen.getByRole('link', { name: 'Skip to content' })
      expect(skipLink).toBeInTheDocument()
      expect(skipLink).toHaveAttribute('href', '#main')

      // Verify the target element exists in the DOM and is the single <main>
      const target = document.getElementById('main')
      expect(target).not.toBeNull()
      expect(target?.tagName).toBe('MAIN')
      expect(target).toHaveAttribute('tabIndex', '-1')

      // Activating the target moves focus to <main>
      target?.focus()
      expect(document.activeElement).toBe(target)
    })

    it('renders exactly one <h1> and one <main> when wrapping a page with PageHeader', () => {
      renderLayout(
        <>
          <PageHeader title="Deliveries" />
          <div>Deliveries Table</div>
        </>
      )

      // Exactly one <main>
      const mains = screen.getAllByRole('main')
      expect(mains).toHaveLength(1)

      // Exactly one <h1>
      const h1s = screen.getAllByRole('heading', { level: 1 })
      expect(h1s).toHaveLength(1)
      expect(h1s[0]).toHaveTextContent('Deliveries')
    })

    // Spec 0034, decision 111.10: viewport-filling layout for single-screen pages like Messages (/chat)
    // Verify fixes (2026-11-18): fillViewport applies at every width with no lg: prefix (one screen high, overflow-hidden, min-h-0).
    // Spec 0098 (AC-17): one screen is what the SOS strips leave, so the height subtracts their variable.
    it('applies viewport-filling classes when fillViewport is true and omits them when false (decision 111.10, verify fixes)', () => {
      // 1. With fillViewport={true}: <main> carries the screen's height less the strips, overflow-hidden and content wrapper carries min-h-0 (no lg: prefix)
      const { unmount } = renderLayout(<div data-testid="page-child">Chat Viewport</div>, {
        fillViewport: true,
      })

      const main = screen.getByRole('main')
      expect(main).toHaveClass('h-[calc(100svh_-_var(--alerts-height,0px))]')
      expect(main).toHaveClass('overflow-hidden')
      expect(main).not.toHaveClass('lg:h-svh')
      expect(main).not.toHaveClass('lg:overflow-hidden')

      const contentWrapper = screen.getByTestId('page-child').parentElement
      expect(contentWrapper).toHaveClass('min-h-0')
      expect(contentWrapper).not.toHaveClass('lg:min-h-0')

      unmount()

      // 2. Without fillViewport (default false): neither <main> nor content wrapper carries viewport-filling classes
      renderLayout(<div data-testid="page-child">Standard Content</div>)

      const defaultMain = screen.getByRole('main')
      expect(defaultMain).not.toHaveClass('h-[calc(100svh_-_var(--alerts-height,0px))]')
      expect(defaultMain).not.toHaveClass('h-svh')
      expect(defaultMain).not.toHaveClass('overflow-hidden')
      expect(defaultMain).not.toHaveClass('lg:h-svh')
      expect(defaultMain).not.toHaveClass('lg:overflow-hidden')

      const defaultContentWrapper = screen.getByTestId('page-child').parentElement
      expect(defaultContentWrapper).not.toHaveClass('min-h-0')
      expect(defaultContentWrapper).not.toHaveClass('lg:min-h-0')
    })
  })

  describe('AdminSidebar and Groups', () => {
    it('displays OpenCourier logo (48px tall) and co-op name from settings', () => {
      renderLayout()

      const logo = screen.getByAltText('OpenCourier')
      expect(logo).toBeInTheDocument()
      expect(logo).toHaveAttribute('src', '/opencourier-sign.png')
      expect(logo).toHaveAttribute('height', '48')

      // Co-op name from settings is rendered in sidebar and mobile top bar
      const coopNames = screen.getAllByText('Volos Couriers')
      expect(coopNames.length).toBeGreaterThanOrEqual(1)
    })

    it('falls back to "OpenCourier" when settings have no name', () => {
      mockUseGetInstanceConfigQuery.mockReturnValue({
        data: {
          details: {
            name: '',
          },
        },
      })

      renderLayout()

      // When details.name is empty, sidebar shows OpenCourier fallback
      const fallbacks = screen.getAllByText('OpenCourier')
      expect(fallbacks.length).toBeGreaterThanOrEqual(1)
    })

    it('renders the redesign three navigation groups with correct items and routes', () => {
      renderLayout()

      // Group 1: Run the day
      expect(screen.getByText('Run the day')).toBeInTheDocument()
      const dispatchLink = screen.getByRole('link', { name: /Dispatch/i })
      expect(dispatchLink).toHaveAttribute('href', '/')
      expect(screen.queryByRole('link', { name: /Overview/i })).toBeNull()
      const deliveriesLink = screen.getByRole('link', { name: /Deliveries/i })
      expect(deliveriesLink).toHaveAttribute('href', '/deliveries')
      // Spec 0034, AC-2: Messages under Run the day linking to /chat
      const messagesLink = screen.getByRole('link', { name: /Messages/i })
      expect(messagesLink).toHaveAttribute('href', '/chat')
      expect(EAdminRoutes.CHAT).toBe('/chat')
      const sosLink = screen.getByRole('link', { name: /SOS/i })
      expect(sosLink).toHaveAttribute('href', '/sos')
      const productReportsLink = screen.getByRole('link', { name: /Product reports/i })
      expect(productReportsLink).toHaveAttribute('href', '/product-reports')

      // Group 2: People
      expect(screen.getByText('People')).toBeInTheDocument()
      const couriersLink = screen.getByRole('link', { name: /Couriers/i })
      expect(couriersLink).toHaveAttribute('href', '/couriers')
      const restaurantsLink = screen.getByRole('link', { name: /Restaurants/i })
      expect(restaurantsLink).toHaveAttribute('href', '/partners')

      // Group 3: Co-op
      expect(screen.getByText('Co-op')).toBeInTheDocument()
      const configLink = screen.getByRole('link', { name: /Settings/i })
      expect(configLink).toHaveAttribute('href', '/instance-configuration')
    })

    // Spec 0047 (row 11, AC-4): "Split requests" under Run the day, with the count waiting for an answer.
    it('lists "Split requests" (/split-requests) under Run the day, with its count when a rider is waiting', () => {
      mockUseGetSplitRequestCountQuery.mockReturnValue({ data: { open: 2 } })
      renderLayout()

      const link = screen.getByRole('link', { name: /Split requests/i })
      expect(link).toHaveAttribute('href', '/split-requests')
      expect(EAdminRoutes.SPLIT_REQUESTS).toBe('/split-requests')
      expect(within(link).getByRole('img', { name: '2 waiting for an answer' })).toHaveTextContent('2')
    })

    it('shows no count beside "Split requests" when no rider is waiting', () => {
      renderLayout()

      const link = screen.getByRole('link', { name: /Split requests/i })
      expect(within(link).queryByRole('img')).toBeNull()
    })

    // Spec 0098 (AC-1) regrouped the menu: Shift slots, Reviews, Complaints and Address notes stand under People, and
    // Co-op keeps Settings, Privacy, Data requests, Charges, Time worked and, since spec 0107, History.
    it('lists the Co-op and People groups with their routes, and marks Shift slots active', () => {
      currentPathname = '/shift-slots'
      renderLayout()

      const linksOf = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('link')
      const names = (name: string) => linksOf(name).map((link) => link.textContent?.trim())
      const hrefs = (name: string) => linksOf(name).map((link) => link.getAttribute('href'))

      expect(names('Co-op')).toEqual(['Settings', 'Privacy', 'Data requests', 'Charges', 'Time worked', 'History'])
      expect(hrefs('Co-op')).toEqual([
        '/instance-configuration',
        '/privacy',
        '/data-requests',
        '/charges',
        '/time-worked',
        '/history',
      ])
      expect(names('People')).toEqual(['Couriers', 'Restaurants', 'Shift slots', 'Complaints', 'Reviews', 'Address notes'])
      expect(hrefs('People')).toEqual(['/couriers', '/partners', '/shift-slots', '/complaints', '/reviews', '/address-notes'])
      expect(EAdminRoutes.SHIFT_SLOTS).toBe('/shift-slots')
      expect(EAdminRoutes.DATA_REQUESTS).toBe('/data-requests')
      expect(EAdminRoutes.DATA_REQUEST_DETAILS).toBe('/data-requests/[requestId]')
      expect(EAdminRoutes.CHARGES).toBe('/charges')
      expect(EAdminRoutes.CHARGES_PARTNER_MONTH).toBe('/charges/[month]/[partnerId]')
      expect(EAdminRoutes.CHARGES_STATEMENT).toBe('/charges/statement/[billId]')
      expect(EAdminRoutes.REVIEWS).toBe('/reviews')
      expect(EAdminRoutes.COMPLAINTS).toBe('/complaints')
      expect(EAdminRoutes.ADDRESS_NOTES).toBe('/address-notes')
      expect(EAdminRoutes.TIME_WORKED).toBe('/time-worked')
      expect(EAdminRoutes.HISTORY).toBe('/history')

      const shiftSlots = screen.getByRole('link', { name: /Shift slots/ })
      expect(shiftSlots).toHaveAttribute('aria-current', 'page')
      const all = [...linksOf('Co-op'), ...linksOf('People')]
      all.forEach((link) => {
        if (link !== shiftSlots) expect(link).not.toHaveAttribute('aria-current')
      })
      for (const name of [/Shift slots/, /Data requests/, /Charges/, /Reviews/, /Complaints/, /Address notes/, /Time worked/, /History/]) {
        expect(screen.getAllByRole('link', { name })).toHaveLength(1)
      }
    })

    // Spec 0034 (chat), AC-2: Messages under Run the day with unread count, hidden at 0
    it('Messages unread badge is hidden when count is 0, and visible when count > 0', () => {
      // 1. With count = 0: badge is hidden
      mockUseGetChatUnreadCountQuery.mockReturnValue({
        data: { count: 0 },
      })
      const { unmount } = renderLayout()

      const messagesLink = screen.getByRole('link', { name: /Messages/i })
      expect(messagesLink).toBeInTheDocument()
      expect(screen.queryByLabelText(/unread/i)).toBeNull()
      unmount()

      // 2. With count = 4: badge renders with "4" and aria-label "4 unread"
      mockUseGetChatUnreadCountQuery.mockReturnValue({
        data: { count: 4 },
      })
      renderLayout()

      const badge = screen.getByLabelText('4 unread')
      expect(badge).toBeInTheDocument()
      expect(badge).toHaveTextContent('4')
    })

    it('marks current page with aria-current="page" and data-active="true"', () => {
      // 1. At root ("/"): Dispatch is active
      currentPathname = '/'
      const { unmount } = renderLayout()

      const dispatchLink = screen.getByRole('link', { name: /Dispatch/i })
      expect(dispatchLink).toHaveAttribute('aria-current', 'page')
      expect(dispatchLink.closest('[data-active]')).toHaveAttribute('data-active', 'true')

      const deliveriesLink = screen.getByRole('link', { name: /Deliveries/i })
      expect(deliveriesLink).not.toHaveAttribute('aria-current')
      unmount()

      // 2. At "/deliveries": Deliveries is active, Dispatch is not
      currentPathname = '/deliveries'
      renderLayout()

      const newDeliveriesLink = screen.getByRole('link', { name: /Deliveries/i })
      expect(newDeliveriesLink).toHaveAttribute('aria-current', 'page')

      const newDispatchLink = screen.getByRole('link', { name: /Dispatch/i })
      expect(newDispatchLink).not.toHaveAttribute('aria-current')
    })

    it('marks parent item active when visiting subpaths (e.g. /deliveries/cmvol123)', () => {
      currentPathname = '/deliveries/cmvol123'
      renderLayout()

      const deliveriesLink = screen.getByRole('link', { name: /Deliveries/i })
      expect(deliveriesLink).toHaveAttribute('aria-current', 'page')

      const dispatchLink = screen.getByRole('link', { name: /Dispatch/i })
      expect(dispatchLink).not.toHaveAttribute('aria-current')
    })

    it('Sign Out button in footer resets token, clears API cache, and closes all sheets', async () => {
      // Pre-seed an access token, an open sheet, and a cached API query
      store.dispatch(setAccessToken('test-admin-token'))
      store.dispatch(
        openSheet({
          id: 'test-open-sheet',
          children: 'Open Sheet Content',
        })
      )
      // Inject and initiate a lightweight query to populate store.getState().api.queries
      const testApi = api.injectEndpoints({
        endpoints: (build) => ({
          getSignOutTestQuery: build.query<{ ok: boolean }, void>({
            queryFn: () => ({ data: { ok: true } }),
          }),
        }),
        overrideExisting: true,
      })
      await store.dispatch(testApi.endpoints.getSignOutTestQuery.initiate())

      // Verify pre-conditions: store has token, cached queries, and open sheets
      expect(selectAccessToken(store.getState())).toBe('test-admin-token')
      expect(Object.keys(store.getState().api.queries).length).toBeGreaterThan(0)
      expect(selectSheets(store.getState()).length).toBeGreaterThan(0)

      const dispatchSpy = jest.spyOn(store, 'dispatch')
      // The fifth step (spec 0098, AC-6): a language picked before sign in is forgotten.
      markChosenBeforeSignIn()
      renderLayout()

      const signOutButton = screen.getByRole('button', { name: /Sign Out/i })
      expect(signOutButton).toBeInTheDocument()

      fireEvent.click(signOutButton)

      // Dispatches setAccessToken(null), api.util.resetApiState(), and closeAllSheets()
      expect(dispatchSpy).toHaveBeenCalledWith(setAccessToken(null))
      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'api/resetApiState' })
      )
      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'sheets/closeAllSheets' })
      )
      expect(mockDisconnectChatLive).toHaveBeenCalledTimes(1)
      expect(wasChosenBeforeSignIn()).toBe(false)
      // The token goes first, so the pages unmount before the cache is emptied and nothing is fetched again.
      const types = dispatchSpy.mock.calls.map(([action]) => (action as { type: string }).type)
      expect(types.indexOf(setAccessToken(null).type)).toBeLessThan(types.indexOf('api/resetApiState'))

      // Post-conditions: after Sign Out the store has no token, no cached queries and no open sheets
      expect(selectAccessToken(store.getState())).toBeNull()
      expect(Object.keys(store.getState().api.queries)).toHaveLength(0)
      expect(selectSheets(store.getState())).toHaveLength(0)
    })
  })

  describe('isActivePath helper unit logic', () => {
    it('accurately matches exact routes and subpaths while keeping root strict', () => {
      expect(isActivePath('/', '/')).toBe(true)
      expect(isActivePath('/deliveries', '/')).toBe(false)
      expect(isActivePath('/deliveries', '/deliveries')).toBe(true)
      expect(isActivePath('/deliveries/dlv-123', '/deliveries')).toBe(true)
      expect(isActivePath('/deliveries-archived', '/deliveries')).toBe(false)
      expect(isActivePath('/partners', '/partners')).toBe(true)
      expect(isActivePath('/partners/p-1', '/partners')).toBe(true)
      expect(isActivePath('/couriers', '/couriers')).toBe(true)
      expect(isActivePath('/sos', '/sos')).toBe(true)
      expect(isActivePath('/sos/sos-123', '/sos')).toBe(true)
      expect(isActivePath('/product-reports', '/product-reports')).toBe(true)
      expect(isActivePath('/address-notes', '/address-notes')).toBe(true)
      expect(isActivePath('/address-notes/search', '/address-notes')).toBe(true)
      // Handles trailing slashes cleanly
      expect(isActivePath('/deliveries/', '/deliveries')).toBe(true)
      expect(isActivePath('/deliveries', '/deliveries/')).toBe(true)
    })
  })

  describe('Mobile Navigation below 1024px', () => {
    it('menu button opens mobile sheet, and route navigation closes it', () => {
      currentPathname = '/'
      const { rerender } = renderLayout()

      const menuButton = screen.getByRole('button', { name: 'Open menu' })
      expect(menuButton).toBeInTheDocument()

      // Before clicking, the mobile sheet dialog is not open
      expect(screen.queryByRole('dialog')).toBeNull()

      // Clicking menu button opens the sheet
      fireEvent.click(menuButton)
      const dialog = screen.getByRole('dialog')
      expect(dialog).toBeInTheDocument()
      expect(within(dialog).getByText('Menu')).toBeInTheDocument()

      // Navigating to another page (pathname change) closes the sheet
      currentPathname = '/deliveries'
      rerender(
        <Provider store={store}>
          <DefaultLayout>
            <div>New Page Content</div>
          </DefaultLayout>
        </Provider>
      )

      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  describe('Design System Integrity Guards', () => {
    const rootDir = path.resolve(__dirname, '../../../')
    const filesToCheck = [
      'src/components/layouts/DefaultLayout.tsx',
      'src/components/layouts/AdminSidebar.tsx',
      'src/components/layouts/GoToPage.tsx',
      'src/components/layouts/NavBadge.tsx',
      'src/components/layouts/navGroups.ts',
      'src/components/layouts/PageHeader.tsx',
      'src/modules/auth/components/SignInScreen.tsx',
      'src/admin-web-components/components/atoms/Field.tsx',
      'src/admin-web-components/components/molecules/Sidebar.tsx',
    ]

    it('ensures none of the new files import from lucide', () => {
      const forbiddenPkg = ['lucide', 'react'].join('-')
      const forbiddenImportRegex = new RegExp(`from ['"]${forbiddenPkg}['"]|from ['"]lucide['"]`)
      const offending: string[] = []
      filesToCheck.forEach((relPath) => {
        const fullPath = path.join(rootDir, relPath)
        const content = fs.readFileSync(fullPath, 'utf8')
        if (forbiddenImportRegex.test(content)) {
          offending.push(relPath)
        }
      })
      expect(offending).toEqual([])
    })

    it('ensures none of the new files contain raw hex colors', () => {
      const offending: string[] = []
      filesToCheck.forEach((relPath) => {
        const fullPath = path.join(rootDir, relPath)
        const content = fs.readFileSync(fullPath, 'utf8')
        // Match hex colors like #fff or #123456 (not URL fragments or CSS vars)
        const matches = content.match(/#[0-9a-fA-F]{3,6}\b/g)
        if (matches && matches.length > 0) {
          offending.push(`${relPath}: ${matches.join(', ')}`)
        }
      })
      expect(offending).toEqual([])
    })

    it('ensures none of the new files contain raw gray-* classes', () => {
      const offending: string[] = []
      filesToCheck.forEach((relPath) => {
        const fullPath = path.join(rootDir, relPath)
        const content = fs.readFileSync(fullPath, 'utf8')
        const matches = content.match(/\b(text|bg|border|ring)-gray-\d+\b/g)
        if (matches && matches.length > 0) {
          offending.push(`${relPath}: ${matches.join(', ')}`)
        }
      })
      expect(offending).toEqual([])
    })
  })

  // Spec 0078 (AC-12): the menu says when an erasing job has stopped, so nobody has to open the page to find out.
  describe('the mark beside Privacy (spec 0078, AC-12)', () => {
    const privacyLink = () => screen.getByRole('link', { name: /^Privacy/ })

    it('carries the 48 hour warning in words inside the Privacy item, and on no other item', () => {
      mockUseGetRetentionRunsQuery.mockReturnValue({
        data: { jobs: [], warning: true, deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null } },
      })
      renderLayout()
      const mark = screen.getByRole('img', { name: 'An erasing job has not succeeded for 48 hours' })
      expect(mark).toHaveTextContent('!')
      expect(privacyLink()).toContainElement(mark)
    })

    it('shows "?" when the server could not be asked (an older server)', () => {
      mockUseGetRetentionRunsQuery.mockReturnValue({ data: undefined, isError: true })
      renderLayout()
      expect(within(privacyLink()).getByRole('img', { name: 'The erasing jobs could not be checked' })).toHaveTextContent('?')
    })

    it('has no mark when every job is on time', () => {
      renderLayout()
      expect(privacyLink()).toHaveTextContent(/^Privacy$/)
      expect(within(privacyLink()).queryByRole('img')).toBeNull()
    })
  })
  // Spec 0078 slice 3 (AC-13): the requests have their own item, so Privacy and Data requests never light up together.
  describe('the Data requests item (spec 0078, AC-13)', () => {
    const coopLink = (name: RegExp) => within(screen.getByRole('list', { name: 'Co-op' })).getByRole('link', { name })

    it.each([
      ['/data-requests', 'list'],
      ['/data-requests/dr-1', 'one request'],
    ])('on %s (%s) Data requests is active and Privacy is not', (pathname) => {
      currentPathname = pathname
      renderLayout()
      expect(coopLink(/^Data requests/)).toHaveAttribute('aria-current', 'page')
      expect(coopLink(/^Privacy/)).not.toHaveAttribute('aria-current')
    })

    it('on /privacy Privacy is active and Data requests is not', () => {
      currentPathname = '/privacy'
      renderLayout()
      expect(coopLink(/^Privacy/)).toHaveAttribute('aria-current', 'page')
      expect(coopLink(/^Data requests/)).not.toHaveAttribute('aria-current')
    })

    it('carries the count of due and overdue requests inside the Data requests item only', () => {
      mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 2, overdue: 1 } })
      renderLayout()
      const mark = screen.getByRole('img', { name: '2 requests due within 7 days. 1 request overdue' })
      expect(mark).toHaveTextContent('3!')
      expect(coopLink(/^Data requests/)).toContainElement(mark)
      expect(coopLink(/^Privacy/)).not.toContainElement(mark)
    })

    it('has no count when nothing is due', () => {
      renderLayout()
      expect(coopLink(/^Data requests/)).toHaveTextContent(/^Data requests$/)
      expect(within(coopLink(/^Data requests/)).queryByRole('img')).toBeNull()
    })
  })
})
