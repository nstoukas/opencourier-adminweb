// Row 300: a rider whose login was erased at their request shows no Change password button, shows Message disabled with
// the reason, and explains in the Account card that Reactivate asks for a new email. The real pages, Redux store, API
// slice and hand edited SDK run here; only fetch is replaced.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { Toaster, toast } from '@/admin-web-components'
import { useEraseDataRequestMutation } from '@/api/dataRequestApi'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { RestaurantDetails } from '@/modules/partners/RestaurantDetails'
import { CourierDetails } from './CourierDetails'

const mockFetch = jest.fn()

// Only prepareAdminSdk is replaced, so each call still goes through the real BackendAdminSdk and its error handling.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../api').prepareAdminSdk as jest.Mock

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn() }) }))
// Leaflet needs a real browser; the restaurant map has its own tests.
jest.mock('next/dynamic', () => () => () => <div data-testid="pickup-pin-map" />)

type Language = 'en' | 'el'
const LANGUAGES: Language[] = ['en', 'el']
const LEFT_AT = '2026-12-01T09:00:00.000Z'
const ERASED_AT = '2026-12-10T02:40:00.000Z'

const WORDS = {
  en: {
    changePassword: 'Change password',
    message: 'Message',
    editDetails: 'Edit details',
    reactivate: 'Reactivate',
    riderLoginErased: "This rider's login was erased, so they could never read a message.",
    loginErased: 'Their login was erased when they asked for it. Reactivate asks for a new email.',
    personalErased: "This rider's personal data was erased. The account cannot be reactivated.",
    accountLoadFailed: 'Could not load the account.',
    deactivatedOnPrefix: 'Deactivated on ',
    setNewPassword: 'Set New Password',
    restaurantLoginErased: 'Its login was erased when it asked for it. Enable asks for a new email.',
    restaurantNoLogin: 'This restaurant has no sign in, so it could never read a reply.',
  },
  el: {
    changePassword: 'Αλλαγή κωδικού πρόσβασης',
    message: 'Μήνυμα',
    editDetails: 'Επεξεργασία στοιχείων',
    reactivate: 'Επανενεργοποίηση',
    riderLoginErased: 'Τα στοιχεία σύνδεσης του διανομέα διαγράφηκαν, οπότε δεν θα μπορούσε να διαβάσει μήνυμα.',
    loginErased: 'Τα στοιχεία σύνδεσης διαγράφηκαν όταν το ζήτησε. Η επανενεργοποίηση ζητά νέο email.',
    personalErased: 'Τα προσωπικά δεδομένα του διανομέα διαγράφηκαν. Ο λογαριασμός δεν ενεργοποιείται ξανά.',
    accountLoadFailed: 'Δεν φορτώθηκε ο λογαριασμός.',
    deactivatedOnPrefix: 'Απενεργοποιημένος από ',
    setNewPassword: 'Νέος κωδικός πρόσβασης',
    restaurantLoginErased: 'Τα στοιχεία σύνδεσης διαγράφηκαν όταν το ζήτησε. Η ενεργοποίηση ζητά νέο email.',
    restaurantNoLogin: 'Αυτό το κατάστημα δεν έχει λογαριασμό σύνδεσης, οπότε δεν θα μπορούσε να διαβάσει απάντηση.',
  },
} as const

// What fetch returns, as far as the SDK reads it.
function reply(status: number, body?: unknown) {
  const response = {
    status,
    ok: status < 400,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => response,
  }
  return response
}
const ok = (result: unknown) => reply(200, { error: false, result })
const refusal = (statusCode: number, code: string, message: string) =>
  reply(statusCode, { error: true, result: [{ code, message, statusCode }] })

const riderJson = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  firstName: 'Nikos',
  lastName: 'Pappas',
  phoneNumber: '+306912345678',
  status: 'OFFLINE',
  deliverySetting: 'MANUAL',
  userId: `u-${id}`,
  createdAt: '2019-07-15T10:00:00.000Z',
  deactivatedAt: LEFT_AT,
  personalErasedAt: null,
  ...overrides,
})

const accountJson = (overrides: Record<string, unknown> = {}) => ({
  email: null,
  deactivatedAt: LEFT_AT,
  emergencyContactName: null,
  emergencyContactPhone: null,
  ...overrides,
})

const partnerJson = (overrides: Record<string, unknown> = {}) => ({
  id: 'p-1',
  name: 'Ταβέρνα Βόλος',
  phoneNumber: null,
  logo: null,
  webhookUrl: null,
  usualPrepMinutes: 15,
  userId: 'u-p1',
  email: 'old@taverna.gr',
  apiKeyCreatedAt: null,
  apiKeyRemovedByResetAt: null,
  personalErasedAt: null,
  pickupAddress: null,
  createdAt: '2020-03-15T10:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  availability: {
    busyExtraMinutes: null,
    pausedUntil: null,
    disabledAt: LEFT_AT,
    disabledReason: null,
    acceptingOrders: false,
    notAcceptingReason: 'The co-op has disabled this restaurant.',
  },
  ...overrides,
})

type AccountRead = 'answered' | 'failed' | 'pending'

let riders: Record<string, Record<string, unknown>>
let accounts: Record<string, Record<string, unknown>>
let accountReads: Record<string, AccountRead>
let partner: Record<string, unknown>
let getPaths: string[]
let onErase: () => void

const countGets = (path: string) => getPaths.filter((p) => p === path).length

// jsdom has no Response, and the SDK makes one to unwrap `result`.
const globals = globalThis as any
const originalResponse = globals.Response
beforeAll(() => {
  globals.Response = function (text: string) {
    return reply(200, JSON.parse(text))
  }
})
afterAll(() => {
  globals.Response = originalResponse
})

beforeEach(() => {
  jest.clearAllMocks()
  toast({ title: '' }).dismiss()
  riders = {
    'r-1': riderJson('r-1'),
    'r-2': riderJson('r-2', { firstName: 'Maria', lastName: 'Rider' }),
  }
  accounts = {
    'r-1': accountJson({ email: null }),
    'r-2': accountJson({ email: 'maria@coop.gr' }),
  }
  accountReads = {
    'r-1': 'answered',
    'r-2': 'answered',
  }
  partner = partnerJson()
  getPaths = []
  onErase = () => undefined

  mockFetch.mockImplementation((url: string, init: RequestInit) => {
    const pathname = new URL(url).pathname
    if (init.method === 'POST' && /^\/api\/admin\/v1\/data-requests\/[^/]+\/erase$/.test(pathname)) {
      onErase()
      return Promise.resolve(ok({ erased: 1, waiting: 0 }))
    }
    if (init.method !== 'GET') {
      return Promise.reject(new Error(`Unexpected request: ${init.method} ${pathname}`))
    }
    getPaths.push(pathname)
    const courierMatch = /^\/api\/admin\/v1\/courier\/([^/]+)\/?(.*)$/.exec(pathname)
    if (courierMatch) {
      const [, id = '', act = ''] = courierMatch
      if (act === '') return Promise.resolve(ok(riders[id]))
      if (act === 'account') {
        const read = accountReads[id] ?? 'answered'
        if (read === 'pending') return new Promise(() => undefined)
        if (read === 'failed') return Promise.resolve(refusal(500, 'ERROR', 'Internal server error'))
        return Promise.resolve(ok(accounts[id]))
      }
      if (act === 'account-changes') return Promise.resolve(ok([]))
    }
    if (pathname === '/api/admin/v1/partner/p-1') return Promise.resolve(ok(partner))
    if (pathname === '/api/admin/v1/partner/p-1/availability-changes') return Promise.resolve(ok([]))
    // Deliveries, hours, statements, charges: cards this row does not touch.
    return Promise.resolve(refusal(503, 'ERROR', 'not served in this test'))
  })
})

function wrap(ui: React.ReactElement, language: Language = 'en') {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockFetch })
  )
  const i18n = createI18n(language)
  const page = (children: React.ReactElement) => (
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>
        {children}
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
  const view = render(page(ui))
  return { show: (next: React.ReactElement) => view.rerender(page(next)) }
}

// Small trigger component that runs the real RTK Query eraseDataRequest mutation inside the same store.
function EraseButton({ id }: { id: string }) {
  const [erase] = useEraseDataRequestMutation()
  return (
    <button type="button" onClick={() => void erase({ id })}>
      Run erase
    </button>
  )
}

describe('Rider with an erased login (row 300, clauses 1 to 3)', () => {
  it.each(LANGUAGES)(
    '%s: hides Change password, disables Message with its reason on screen and as description, and explains it in Account',
    async (language) => {
      const words = WORDS[language]
      wrap(<CourierDetails courierId="r-1" />, language)

      await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
      // Wait for the account response to land before checking what is shown or hidden.
      await waitFor(() => expect(screen.getByRole('button', { name: words.editDetails })).toBeEnabled())

      expect(screen.queryByRole('button', { name: words.changePassword })).toBeNull()

      const messageButton = screen.getByRole('button', { name: words.message })
      expect(messageButton).toBeDisabled()
      expect(messageButton).toHaveAccessibleDescription(words.riderLoginErased)
      expect(screen.getByText(words.riderLoginErased)).toBeVisible()

      expect(screen.getByText(words.loginErased)).toBeInTheDocument()
      expect(screen.queryByText(words.personalErased)).toBeNull()
      expect(screen.getByRole('button', { name: words.reactivate })).toBeEnabled()
    }
  )

  it.each(LANGUAGES)(
    '%s: a rider whose personal data was erased offers neither button and shows the personal-erased sentence only',
    async (language) => {
      const words = WORDS[language]
      riders['r-1'] = riderJson('r-1', {
        firstName: 'Πρώην',
        lastName: 'διανομέας',
        phoneNumber: null,
        deactivatedAt: LEFT_AT,
        personalErasedAt: ERASED_AT,
      })
      accounts['r-1'] = accountJson({ email: null, deactivatedAt: LEFT_AT })

      wrap(<CourierDetails courierId="r-1" />, language)

      await screen.findByRole('heading', { level: 1, name: 'Πρώην διανομέας' })
      // Wait until the account answer (with deactivatedAt) has arrived and drawn, so loginErased has been evaluated.
      await screen.findByText((text) => text.startsWith(words.deactivatedOnPrefix))

      expect(screen.queryByRole('button', { name: words.changePassword })).toBeNull()
      expect(screen.queryByRole('button', { name: words.message })).toBeNull()
      expect(screen.queryByText(words.riderLoginErased)).toBeNull()
      expect(screen.getByText(words.personalErased)).toBeInTheDocument()
      expect(screen.queryByText(words.loginErased)).toBeNull()
    }
  )

  it.each([
    ['en' as const, 'active' as const, null],
    ['el' as const, 'active' as const, null],
    ['en' as const, 'left but kept their login' as const, LEFT_AT],
    ['el' as const, 'left but kept their login' as const, LEFT_AT],
  ])(
    '%s, %s: a rider with a login keeps Change password and Message enabled, with no erased sentence',
    async (language, _state, deactivatedAt) => {
      const words = WORDS[language]
      riders['r-1'] = riderJson('r-1', { deactivatedAt })
      accounts['r-1'] = accountJson({ email: 'nikos@coop.gr', deactivatedAt })

      wrap(<CourierDetails courierId="r-1" />, language)

      await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
      // Wait for the account email to render so we know the account response has arrived.
      await screen.findByText('nikos@coop.gr')

      expect(screen.getByRole('button', { name: words.changePassword })).toBeEnabled()
      const messageButton = screen.getByRole('button', { name: words.message })
      expect(messageButton).toBeEnabled()
      expect(messageButton).not.toHaveAccessibleDescription(words.riderLoginErased)
      expect(screen.queryByText(words.riderLoginErased)).toBeNull()
      expect(screen.queryByText(words.loginErased)).toBeNull()
      expect(screen.queryByText(words.personalErased)).toBeNull()
    }
  )
})

describe('Nothing hidden by mistake while loading, on failure, or across riders (row 300, clause 4)', () => {
  it('keeps both buttons and shows no erased sentence while the account is still loading', async () => {
    accountReads['r-1'] = 'pending'
    wrap(<CourierDetails courierId="r-1" />, 'en')

    await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await waitFor(() => expect(countGets('/api/admin/v1/courier/r-1/account')).toBe(1))

    expect(screen.getByRole('button', { name: WORDS.en.changePassword })).toBeEnabled()
    expect(screen.getByRole('button', { name: WORDS.en.message })).toBeEnabled()
    expect(screen.queryByText(WORDS.en.riderLoginErased)).toBeNull()
    expect(screen.queryByText(WORDS.en.loginErased)).toBeNull()
  })

  it('keeps both buttons and shows no erased sentence when the account fails to load', async () => {
    accountReads['r-1'] = 'failed'
    wrap(<CourierDetails courierId="r-1" />, 'en')

    await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await screen.findByText(WORDS.en.accountLoadFailed)

    expect(screen.getByRole('button', { name: WORDS.en.changePassword })).toBeEnabled()
    expect(screen.getByRole('button', { name: WORDS.en.message })).toBeEnabled()
    expect(screen.queryByText(WORDS.en.riderLoginErased)).toBeNull()
    expect(screen.queryByText(WORDS.en.loginErased)).toBeNull()
  })

  it('a rider who is back (deactivatedAt null) wins over an old account answer with no email', async () => {
    riders['r-1'] = riderJson('r-1', { deactivatedAt: null })
    // Simulate a stale account answer still carrying email: null after the rider was reactivated elsewhere.
    accounts['r-1'] = accountJson({ email: null, deactivatedAt: LEFT_AT })

    wrap(<CourierDetails courierId="r-1" />, 'en')

    await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await waitFor(() => expect(screen.getByRole('button', { name: WORDS.en.editDetails })).toBeEnabled())

    expect(screen.getByRole('button', { name: WORDS.en.changePassword })).toBeEnabled()
    expect(screen.getByRole('button', { name: WORDS.en.message })).toBeEnabled()
    expect(screen.queryByText(WORDS.en.riderLoginErased)).toBeNull()
    expect(screen.queryByText(WORDS.en.loginErased)).toBeNull()
  })

  it("one rider's erased login never hides the next rider's buttons while the next rider's account loads", async () => {
    // Rider B (r-2) left, and their account never answers. Open B, then A (erased login), then B again so B draws
    // straight from the courier cache while B's account is still loading (`data` holds A's account, `currentData` is undefined).
    accountReads['r-2'] = 'pending'
    accountReads['r-1'] = 'answered'
    accounts['r-1'] = accountJson({ email: null })

    const { show } = wrap(<CourierDetails courierId="r-2" />, 'en')
    await screen.findByRole('heading', { level: 1, name: 'Maria Rider' })
    expect(screen.getByRole('button', { name: WORDS.en.changePassword })).toBeEnabled()
    expect(screen.getByRole('button', { name: WORDS.en.message })).toBeEnabled()

    show(<CourierDetails courierId="r-1" />)
    await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await waitFor(() => expect(screen.queryByRole('button', { name: WORDS.en.changePassword })).toBeNull())
    expect(screen.getByRole('button', { name: WORDS.en.message })).toBeDisabled()

    show(<CourierDetails courierId="r-2" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Maria Rider' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: WORDS.en.changePassword })).toBeEnabled()
    expect(screen.getByRole('button', { name: WORDS.en.message })).toBeEnabled()
    expect(screen.queryByText(WORDS.en.riderLoginErased)).toBeNull()
    expect(screen.queryByText(WORDS.en.loginErased)).toBeNull()
  })
})

describe('After an erase, open rider and restaurant pages ask the server again (row 300, clause 6)', () => {
  it('invalidates courier, courier account and partner queries so old buttons do not stay after a login erase', async () => {
    riders['r-1'] = riderJson('r-1', { deactivatedAt: LEFT_AT })
    accounts['r-1'] = accountJson({ email: 'nikos@coop.gr', deactivatedAt: LEFT_AT })
    partner = partnerJson({ email: 'old@taverna.gr' })

    onErase = () => {
      accounts['r-1'] = accountJson({ email: null, deactivatedAt: LEFT_AT })
      partner = partnerJson({ email: null })
    }

    wrap(
      <>
        <section data-testid="rider-page">
          <CourierDetails courierId="r-1" />
        </section>
        <section data-testid="restaurant-page">
          <RestaurantDetails partnerId="p-1" />
        </section>
        <EraseButton id="req-1" />
      </>,
      'en'
    )

    const riderPane = screen.getByTestId('rider-page')
    const restaurantPane = screen.getByTestId('restaurant-page')

    // Wait for the initial rider, rider account, and restaurant GETs to finish and render.
    await within(riderPane).findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await within(riderPane).findByText('nikos@coop.gr')
    await within(restaurantPane).findByRole('heading', { level: 1, name: 'Ταβέρνα Βόλος' })
    await within(restaurantPane).findByText('old@taverna.gr')

    expect(within(riderPane).getByRole('button', { name: WORDS.en.changePassword })).toBeEnabled()
    expect(within(riderPane).getByRole('button', { name: WORDS.en.message })).toBeEnabled()
    expect(within(restaurantPane).getByRole('button', { name: WORDS.en.setNewPassword })).toBeEnabled()
    expect(within(restaurantPane).getByRole('button', { name: WORDS.en.message })).toBeEnabled()

    expect(countGets('/api/admin/v1/courier/r-1')).toBe(1)
    expect(countGets('/api/admin/v1/courier/r-1/account')).toBe(1)
    expect(countGets('/api/admin/v1/partner/p-1')).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'Run erase' }))

    // All three queries ask the server again and both pages update to their erased-login state.
    await waitFor(() => {
      expect(countGets('/api/admin/v1/courier/r-1')).toBe(2)
      expect(countGets('/api/admin/v1/courier/r-1/account')).toBe(2)
      expect(countGets('/api/admin/v1/partner/p-1')).toBe(2)
    })

    await waitFor(() => {
      expect(within(riderPane).queryByRole('button', { name: WORDS.en.changePassword })).toBeNull()
      expect(within(restaurantPane).queryByRole('button', { name: WORDS.en.setNewPassword })).toBeNull()
    })

    const riderMessage = within(riderPane).getByRole('button', { name: WORDS.en.message })
    expect(riderMessage).toBeDisabled()
    expect(riderMessage).toHaveAccessibleDescription(WORDS.en.riderLoginErased)
    expect(within(riderPane).getByText(WORDS.en.loginErased)).toBeInTheDocument()

    const restaurantMessage = within(restaurantPane).getByRole('button', { name: WORDS.en.message })
    expect(restaurantMessage).toBeDisabled()
    expect(restaurantMessage).toHaveAccessibleDescription(WORDS.en.restaurantNoLogin)
    expect(within(restaurantPane).getByText(WORDS.en.restaurantLoginErased)).toBeInTheDocument()
  })

  it('refetches the rider record so a personal-data erase drops both buttons on an already open rider page', async () => {
    riders['r-1'] = riderJson('r-1', { deactivatedAt: LEFT_AT, personalErasedAt: null })
    accounts['r-1'] = accountJson({ email: 'nikos@coop.gr', deactivatedAt: LEFT_AT })

    onErase = () => {
      riders['r-1'] = riderJson('r-1', {
        firstName: 'Πρώην',
        lastName: 'διανομέας',
        phoneNumber: null,
        deactivatedAt: LEFT_AT,
        personalErasedAt: ERASED_AT,
      })
      accounts['r-1'] = accountJson({ email: null, deactivatedAt: LEFT_AT })
    }

    wrap(
      <>
        <CourierDetails courierId="r-1" />
        <EraseButton id="req-2" />
      </>,
      'en'
    )

    await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await screen.findByText('nikos@coop.gr')
    expect(countGets('/api/admin/v1/courier/r-1')).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'Run erase' }))

    await screen.findByRole('heading', { level: 1, name: 'Πρώην διανομέας' })
    expect(countGets('/api/admin/v1/courier/r-1')).toBe(2)
    expect(screen.queryByRole('button', { name: WORDS.en.changePassword })).toBeNull()
    expect(screen.queryByRole('button', { name: WORDS.en.message })).toBeNull()
    expect(screen.getByText(WORDS.en.personalErased)).toBeInTheDocument()
    expect(screen.queryByText(WORDS.en.loginErased)).toBeNull()
  })
})
