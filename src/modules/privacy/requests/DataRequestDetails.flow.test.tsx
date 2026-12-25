// Spec 0078 (AC-14 to AC-20) on the real store, the real RTK slice and the real SDK: only the network, the file save
// and the router are replaced. A small stand in server keeps the request's state, so an act's effect on the page is
// seen as the page reads the request again.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { Toaster } from '@/admin-web-components'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import type { DataRequestAdminDto, DataRequestDetailsAdminDto } from '@/backend-admin-sdk'
import { FakeResponse } from '@/test-utils/fakeServer'
import { athensDayTime } from '@/utils/athensMonth'
import { DataRequestDetails } from './DataRequestDetails'

const mockFetch = jest.fn()
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../../api').prepareAdminSdk as jest.Mock

const mockSaveBlob = jest.fn()
jest.mock('../../couriers/CourierStatementsCard', () => ({
  ...jest.requireActual('../../couriers/CourierStatementsCard'),
  saveBlob: (blob: Blob, name: string) => mockSaveBlob(blob, name),
}))

// Fills the route's [id] from the query, as Next does, so a test sees whose page a link leads to.
jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    const to =
      typeof href === 'string'
        ? href
        : href.pathname.replace(/\[(\w+)\]/g, (_: string, key: string) => href.query?.[key] ?? `[${key}]`)
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    )
  }
})

// What fetch answers, as far as the SDK reads it (jsdom has no Response).
function reply(status: number, body: unknown, contentType = 'application/json') {
  const response = {
    status,
    ok: status < 400,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    blob: () => Promise.resolve(body),
    clone: () => response,
  }
  return response
}

// The backend's refusal, as its exception filter sends it.
const refusal = (statusCode: number, code: string) =>
  reply(statusCode, { error: true, result: { code, message: `${code} (server English)`, statusCode } })

const baseRequest = (overrides: Partial<DataRequestAdminDto> = {}): DataRequestAdminDto => ({
  id: 'dr-1',
  kind: 'ERASURE',
  subjectKind: 'CUSTOMER',
  phone: '+306912345678',
  courierId: null,
  partnerId: null,
  subjectName: null,
  receivedAt: '2026-12-01T08:00:00.000Z',
  // Far ahead, so the page's own clock never makes it overdue.
  dueAt: '2099-01-01T21:59:59.999Z',
  identityConfirmedAt: null,
  status: 'OPEN',
  outcome: null,
  refusalReason: null,
  closedAt: null,
  closedBy: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  ...overrides,
})

const CONFIRMED_AT = '2026-12-02T09:15:00.000Z'

// The stand in server: one request, and what each route answers. A test changes `state` or a route's answer.
let state: DataRequestDetailsAdminDto
let routes: Record<string, (init: RequestInit, url: URL) => unknown>

function details(request: Partial<DataRequestAdminDto> = {}, rest: Partial<DataRequestDetailsAdminDto> = {}) {
  return {
    request: baseRequest(request),
    actions: [],
    matches: null,
    blocked: [],
    records: { erased: 0, waiting: 0 },
    ...rest,
  } as DataRequestDetailsAdminDto
}

function defaultRoutes(): typeof routes {
  return {
    'GET /dr-1': () => reply(200, state),
    'POST /dr-1/confirm-identity': () => {
      state = { ...state, request: { ...state.request, identityConfirmedAt: CONFIRMED_AT } }
      return reply(201, state.request)
    },
    'POST /dr-1/erase': () => reply(201, { erased: 4, waiting: 1 }),
    'POST /dr-1/close': () => reply(201, { ...state.request, status: 'CLOSED' }),
    'GET /dr-1/export': () => reply(200, new Blob(['%PDF-1.4 copy'], { type: 'application/pdf' }), 'application/pdf'),
  }
}

function renderPage(language: 'en' | 'el' = 'en') {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockFetch })
  )
  const i18n = createI18n(language)
  const page = (requestId: string) => (
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>
        <DataRequestDetails requestId={requestId} />
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
  const view = render(page('dr-1'))
  // Another request on the same page, as the router does it: the page is not made anew, only its id changes.
  return { ...view, goTo: (requestId: string) => view.rerender(page(requestId)) }
}

// The calls the page made, as "METHOD /path" with their parsed body and query.
const calls = () =>
  mockFetch.mock.calls.map(([url, init]: [string, RequestInit]) => {
    const parsed = new URL(url)
    return {
      route: `${init.method} ${parsed.pathname.replace('/api/admin/v1/data-requests', '')}`,
      query: Object.fromEntries(parsed.searchParams.entries()),
      body: init.body ? JSON.parse(init.body as string) : undefined,
      auth: (init.headers as Record<string, string>).Authorization,
    }
  })
const callsTo = (route: string) => calls().filter((call) => call.route === route)
// The first call to a route, which the test expects to have been made.
const firstCallTo = (route: string) => {
  const call = callsTo(route)[0]
  if (!call) throw new Error(`no call to ${route}`)
  return call
}

const loaded = () => screen.findByRole('heading', { name: 'Who is asking' })

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, 'error').mockImplementation(() => undefined)
  state = details()
  routes = defaultRoutes()
  mockFetch.mockImplementation((url: string, init: RequestInit) => {
    const parsed = new URL(url)
    const key = `${init.method} ${parsed.pathname.replace('/api/admin/v1/data-requests', '')}`
    const route = routes[key]
    if (!route) return Promise.reject(new Error(`no route for ${key}`))
    return Promise.resolve(route(init, parsed))
  })
})
afterEach(() => jest.restoreAllMocks())

describe('who is asking, before anything else (spec 0078, AC-15)', () => {
  it('offers neither copy nor erase until the identity is confirmed, then both', async () => {
    renderPage()
    await loaded()
    expect(screen.getByText('Not checked yet. Copy and erase stay locked until then.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Copy of their data' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Erase Their Data' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'I Checked Who Is Asking' }))

    expect(await screen.findByRole('button', { name: 'Download' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Erase Their Data' })).toBeInTheDocument()
    expect(screen.getByText(`Checked on ${athensDayTime(CONFIRMED_AT)}.`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'I Checked Who Is Asking' })).toBeNull()
    const confirm = callsTo('POST /dr-1/confirm-identity')
    expect(confirm).toHaveLength(1)
    expect(firstCallTo('POST /dr-1/confirm-identity').auth).toBe('Bearer admin-token')
    // Nothing was downloaded or erased on the way.
    expect(callsTo('GET /dr-1/export')).toHaveLength(0)
    expect(callsTo('POST /dr-1/erase')).toHaveLength(0)
  })

  it.each([
    ['CUSTOMER', 'Call this number first, and make sure the person asking is the one it belongs to.'],
    ['RIDER', 'Make sure the person asking is this rider.'],
    ['RESTAURANT', 'Make sure the person asking speaks for this restaurant.'],
  ])('the help for a %s says what to check', async (subjectKind, words) => {
    state = details({ subjectKind, phone: subjectKind === 'CUSTOMER' ? '+306912345678' : null, subjectName: 'Someone' })
    renderPage()
    await loaded()
    expect(screen.getByText(words)).toBeInTheDocument()
  })

  it('in Greek, a customer’s help says to call the number first, and the card says «ποιος κάνει το αίτημα»', async () => {
    renderPage('el')
    expect(
      await screen.findByText(
        'Πάρτε πρώτα τηλέφωνο σε αυτόν τον αριθμό και βεβαιωθείτε ότι το αίτημα το κάνει ο κάτοχός του.'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ποιος κάνει το αίτημα' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Έλεγξα Ποιος Κάνει το Αίτημα' })).toBeInTheDocument()
  })
})

describe('what the co-op holds (spec 0078, AC-14)', () => {
  it('counts a customer’s matches and says what can’t be erased yet, with plurals', async () => {
    state = details(
      {},
      {
        matches: { deliveries: 3, quotes: 1, savedCustomers: 2, complaintsAboutThem: 0 },
        blocked: [
          { reason: 'UNDER_WAY', count: 1 },
          { reason: 'OPEN_CASE', count: 2 },
        ],
      }
    )
    renderPage()
    await screen.findByRole('heading', { name: 'What the co-op holds' })
    const pair = (label: string) => screen.getByText(label).nextElementSibling
    expect(pair('Deliveries')).toHaveTextContent('3')
    expect(pair('Price quotes')).toHaveTextContent('1')
    expect(pair('Saved by restaurants')).toHaveTextContent('2')
    expect(pair('Complaints about them')).toHaveTextContent('0')
    expect(screen.getByText('1 delivery is still under way.')).toBeInTheDocument()
    expect(screen.getByText('2 deliveries have an open case.')).toBeInTheDocument()
    expect(screen.getByText('Deliveries are erased on their own once they end.')).toBeInTheDocument()
  })

  it('the other plural forms, and in Greek', async () => {
    state = details({}, { blocked: [{ reason: 'UNDER_WAY', count: 2 }, { reason: 'OPEN_CASE', count: 1 }] })
    renderPage('el')
    expect(await screen.findByText('2 παραδόσεις είναι ακόμη σε εξέλιξη.')).toBeInTheDocument()
    expect(screen.getByText('1 παράδοση έχει ανοιχτή υπόθεση.')).toBeInTheDocument()
  })
})

describe('erasing (spec 0078, AC-17 to AC-19)', () => {
  const confirmed = (request: Partial<DataRequestAdminDto> = {}, rest: Partial<DataRequestDetailsAdminDto> = {}) =>
    details({ identityConfirmedAt: CONFIRMED_AT, ...request }, rest)

  it('a rider still a member: Erase is disabled and says why', async () => {
    state = confirmed(
      { subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' },
      { blocked: [{ reason: 'MEMBERSHIP_ACTIVE', count: 1 }] }
    )
    renderPage()
    const button = await screen.findByRole('button', { name: 'Erase Their Data' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(
      'The rider is still a member. Deactivate their account first. A copy and corrections are still possible.'
    )
    // Said once, in the Erase card: the holds card does not list it.
    expect(screen.getAllByText(/The rider is still a member/)).toHaveLength(1)
    expect(screen.queryByText('Can’t be erased yet')).toBeNull()
  })

  it('a restaurant still enabled: Erase is disabled and says why', async () => {
    state = confirmed(
      { subjectKind: 'RESTAURANT', phone: null, partnerId: 'p-1', subjectName: 'Volos Kitchen' },
      { blocked: [{ reason: 'RESTAURANT_ENABLED', count: 1 }] }
    )
    renderPage()
    const button = await screen.findByRole('button', { name: 'Erase Their Data' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(
      'The restaurant is still active. Disable it first. A copy and corrections are still possible.'
    )
    expect(screen.getAllByText(/The restaurant is still active/)).toHaveLength(1)
    expect(screen.queryByText('Can’t be erased yet')).toBeNull()
  })

  it('a rider with a delivery under way: the holds card lists only that, and the membership once, in the Erase card', async () => {
    state = confirmed(
      { subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' },
      {
        blocked: [
          { reason: 'UNDER_WAY', count: 1 },
          { reason: 'MEMBERSHIP_ACTIVE', count: 1 },
        ],
      }
    )
    renderPage()
    const holdsTitle = await screen.findByText('Can’t be erased yet')
    const holdsList = holdsTitle.parentElement as HTMLElement
    expect(within(holdsList).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1 delivery is still under way.',
    ])
    expect(holdsList).not.toHaveTextContent(/still a member/)
    expect(screen.getAllByText(/The rider is still a member/)).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Erase Their Data' })).toHaveAccessibleDescription(
      'The rider is still a member. Deactivate their account first. A copy and corrections are still possible.'
    )
  })

  it('in Greek the Erase card says a copy and corrections still go ahead', async () => {
    state = confirmed(
      { subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' },
      { blocked: [{ reason: 'MEMBERSHIP_ACTIVE', count: 1 }] }
    )
    renderPage('el')
    expect(await screen.findByRole('button', { name: 'Διαγραφή Στοιχείων' })).toHaveAccessibleDescription(
      'Ο διανομέας είναι ακόμη μέλος. Απενεργοποιήστε πρώτα τον λογαριασμό του. Αντίγραφο και διορθώσεις γίνονται κανονικά.'
    )
  })

  it('a former rider can be erased', async () => {
    state = confirmed({ subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Erase Their Data' })).toBeEnabled()
  })

  it('a request that does not ask to erase offers no erase', async () => {
    state = confirmed({ kind: 'ACCESS' })
    renderPage()
    expect(await screen.findByText('This request does not ask to erase.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Erase Their Data' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument()
  })

  const openEraseDialog = async (buttonName = 'Erase Their Data') => {
    fireEvent.click(await screen.findByRole('button', { name: buttonName }))
    return screen.getByRole('alertdialog')
  }

  it('Erase stays disabled until "erase" is typed, in any case, then sends {confirm: true} and shows the counts', async () => {
    state = confirmed()
    renderPage()
    const dialog = await openEraseDialog()
    const confirm = within(dialog).getByRole('button', { name: 'Erase' })
    const word = within(dialog).getByLabelText('Type “erase” to confirm. This can’t be undone.')
    expect(confirm).toBeDisabled()
    fireEvent.change(word, { target: { value: 'eras' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(word, { target: { value: 'delete' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(word, { target: { value: 'διαγραφή' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(word, { target: { value: ' ErAsE ' } })
    expect(confirm).toBeEnabled()

    fireEvent.click(confirm)
    expect(await screen.findByText('4 records erased. 1 wait until their delivery or case ends.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    const erase = callsTo('POST /dr-1/erase')
    expect(erase).toHaveLength(1)
    expect(firstCallTo('POST /dr-1/erase').body).toEqual({ confirm: true })
  })

  it('in Greek the word is «διαγραφή», and "erase" does not unlock it', async () => {
    state = confirmed()
    renderPage('el')
    const dialog = await openEraseDialog('Διαγραφή Στοιχείων')
    const confirm = within(dialog).getByRole('button', { name: 'Διαγραφή' })
    const word = within(dialog).getByLabelText('Γράψτε «διαγραφή» για επιβεβαίωση. Δεν αναιρείται.')
    fireEvent.change(word, { target: { value: 'erase' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(word, { target: { value: 'Διαγραφή' } })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)
    expect(
      await screen.findByText('4 εγγραφές διαγράφηκαν. 1 περιμένουν να τελειώσει η παράδοση ή η υπόθεσή τους.')
    ).toBeInTheDocument()
  })

  it.each([
    ['ΔΙΑΓΡΑΦΗ'],
    ['διαγραφη'],
    [' Διαγραφή '],
    ['ΔΙΑΓΡΑΦΉ'],
  ])('in Greek «%s» unlocks Erase (case and accents ignored)', async (typed) => {
    state = confirmed()
    renderPage('el')
    const dialog = await openEraseDialog('Διαγραφή Στοιχείων')
    fireEvent.change(within(dialog).getByLabelText(/για επιβεβαίωση/), { target: { value: typed } })
    expect(within(dialog).getByRole('button', { name: 'Διαγραφή' })).toBeEnabled()
  })

  it.each([['διαγραφές'], ['διαγρα'], ['erase'], ['διαγραφή τώρα']])('in Greek «%s» does not unlock Erase', async (typed) => {
    state = confirmed()
    renderPage('el')
    const dialog = await openEraseDialog('Διαγραφή Στοιχείων')
    fireEvent.change(within(dialog).getByLabelText(/για επιβεβαίωση/), { target: { value: typed } })
    expect(within(dialog).getByRole('button', { name: 'Διαγραφή' })).toBeDisabled()
  })

  it.each([
    ['ERASE', true],
    ['Erase', true],
    ['erased', false],
    ['ERAS', false],
  ] as const)('in English "%s" unlocks Erase: %s', async (typed, unlocks) => {
    state = confirmed()
    renderPage()
    const dialog = await openEraseDialog()
    fireEvent.change(within(dialog).getByLabelText(/to confirm/), { target: { value: typed } })
    const confirm = within(dialog).getByRole('button', { name: 'Erase' })
    if (unlocks) expect(confirm).toBeEnabled()
    else expect(confirm).toBeDisabled()
  })

  it('the dialog gives focus back to Erase Their Data when cancelled', async () => {
    state = confirmed()
    renderPage()
    const dialog = await openEraseDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Erase Their Data' })).toHaveFocus())
  })

  it('a refusal shows the server’s sentence and keeps the dialog open', async () => {
    state = confirmed({ subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' })
    routes['POST /dr-1/erase'] = () => refusal(409, 'DATA_REQUEST_RIDER_ACTIVE')
    renderPage()
    const dialog = await openEraseDialog()
    fireEvent.change(within(dialog).getByLabelText(/to confirm/), { target: { value: 'erase' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Erase' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "This rider is still a member. End the membership first: deactivate the rider's account."
    )
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  describe('an error page from the proxy, not from the backend (row 407)', () => {
    // jsdom has no Response. The SDK makes one when it takes an answer as an empty success, which is the mistake pinned
    // here: without this stand in that mistake would throw, and the test would pass for the wrong reason.
    const globals = globalThis as unknown as { Response?: unknown }
    const originalResponse = globals.Response
    beforeAll(() => {
      globals.Response = FakeResponse
    })
    afterAll(() => {
      globals.Response = originalResponse
    })

    it.each([
      ['en', 'text/html', 'Erase Their Data', 'erase', 'Erase', 'Could not erase.', /wait until their delivery or case ends/],
      ['en', '', 'Erase Their Data', 'erase', 'Erase', 'Could not erase.', /wait until their delivery or case ends/],
      ['el', 'text/html', 'Διαγραφή Στοιχείων', 'διαγραφή', 'Διαγραφή', 'Η διαγραφή δεν έγινε.', /περιμένουν να τελειώσει/],
    ] as const)(
      'in %s, a 502 of type "%s" shows the failure and never the done message',
      async (language, type, open, word, confirmName, failure, done) => {
        state = confirmed()
        routes['POST /dr-1/erase'] = () => reply(502, '<html><h1>502 Bad Gateway</h1></html>', type)
        renderPage(language)
        // Toasts outlive a test (they are kept outside React), so an earlier test's may still be up: no new one may come.
        const doneMessages = () => screen.queryAllByText(done).map((message) => message.textContent)
        const before = doneMessages()
        const dialog = await openEraseDialog(open)
        fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: word } })
        fireEvent.click(within(dialog).getByRole('button', { name: confirmName }))

        expect(await within(dialog).findByRole('alert')).toHaveTextContent(failure)
        expect(callsTo('POST /dr-1/erase')).toHaveLength(1)
        expect(screen.getByRole('alertdialog')).toBeInTheDocument()
        expect(doneMessages()).toEqual(before)
      }
    )
  })
})

describe('closing (spec 0078, AC-20)', () => {
  const openCloseDialog = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Close Request' }))
    return screen.getByRole('alertdialog')
  }

  it('a customer request warns that closing erases the phone, on the page and in the dialog', async () => {
    renderPage()
    const note = 'Closing erases the customer’s phone from this request.'
    expect(await screen.findByText(note)).toBeInTheDocument()
    const dialog = await openCloseDialog()
    expect(within(dialog).getByText(note)).toBeInTheDocument()
  })

  it('a rider request has no phone warning', async () => {
    state = details({ subjectKind: 'RIDER', phone: null, courierId: 'c-1', subjectName: 'Maria Papa' })
    renderPage()
    const dialog = await openCloseDialog()
    expect(screen.queryByText('Closing erases the customer’s phone from this request.')).toBeNull()
    expect(dialog).toBeInTheDocument()
  })

  it('sends the outcome alone, with no refusal reason, when it is not a refusal', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    expect(within(dialog).queryByLabelText('Why it was refused')).toBeNull()
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value: 'WITHDRAWN' } })
    expect(within(dialog).queryByLabelText('Why it was refused')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    expect(firstCallTo('POST /dr-1/close').body).toEqual({ outcome: 'WITHDRAWN' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it('asks for a reason only for a refusal, and sends it then', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value: 'REFUSED' } })
    const reason = within(dialog).getByLabelText('Why it was refused')
    fireEvent.change(reason, { target: { value: 'KEPT_BY_LAW' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    expect(firstCallTo('POST /dr-1/close').body).toEqual({ outcome: 'REFUSED', refusalReason: 'KEPT_BY_LAW' })
  })

  it('a reason picked and then left for another outcome is not sent', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value: 'REFUSED' } })
    fireEvent.change(within(dialog).getByLabelText('Why it was refused'), { target: { value: 'MEMBERSHIP_ACTIVE' } })
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value: 'NOTHING_FOUND' } })
    expect(within(dialog).queryByLabelText('Why it was refused')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    expect(firstCallTo('POST /dr-1/close').body).toEqual({ outcome: 'NOTHING_FOUND' })
  })

  it('the dialog gives focus back to Close Request when cancelled', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close Request' })).toHaveFocus())
  })

  it('a refusal shows the server’s sentence and keeps the dialog open', async () => {
    routes['POST /dr-1/close'] = () => refusal(409, 'DATA_REQUEST_STILL_WAITING')
    renderPage()
    const dialog = await openCloseDialog()
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value: 'DONE' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Something still waits to be erased. Close the request as partly done.'
    )
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('a closed request offers no acts, shows how it ended, and names a customer only as "A customer"', async () => {
    state = details({
      status: 'CLOSED',
      phone: null,
      identityConfirmedAt: CONFIRMED_AT,
      outcome: 'REFUSED',
      refusalReason: 'KEPT_BY_LAW',
      closedAt: '2026-12-10T10:00:00.000Z',
      closedBy: 'Admin One',
    })
    renderPage()
    expect(await screen.findByText('A customer')).toBeInTheDocument()
    expect(
      screen.getByText(`Refused · Kept by law · Closed by Admin One on ${athensDayTime('2026-12-10T10:00:00.000Z')}`)
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Who is asking' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Erase Their Data' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close Request' })).toBeNull()
  })
})

describe('how a request ended is the admin own choice (row 408)', () => {
  const openCloseDialog = async (name = 'Close Request') => {
    fireEvent.click(await screen.findByRole('button', { name }))
    return screen.getByRole('alertdialog')
  }
  const outcomeBox = (dialog: HTMLElement, label = 'How it ended') =>
    within(dialog).getByLabelText(label) as HTMLSelectElement
  const pick = (dialog: HTMLElement, value: string) => fireEvent.change(outcomeBox(dialog), { target: { value } })
  const closeButton = (dialog: HTMLElement, name = 'Close') => within(dialog).getByRole('button', { name })

  it.each([
    ['nothing was erased', { erased: 0, waiting: 0 }],
    ['everything was erased', { erased: 4, waiting: 0 }],
    ['records still wait', { erased: 4, waiting: 1 }],
  ])('none is picked in advance when %s, and Close stays off until one is', async (_label, records) => {
    state = details({}, { records })
    renderPage()
    const dialog = await openCloseDialog()

    expect(outcomeBox(dialog)).toHaveValue('')
    expect(closeButton(dialog)).toBeDisabled()
    fireEvent.click(closeButton(dialog))
    expect(callsTo('POST /dr-1/close')).toHaveLength(0)

    pick(dialog, 'WITHDRAWN')
    expect(closeButton(dialog)).toBeEnabled()
    fireEvent.click(closeButton(dialog))
    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    expect(firstCallTo('POST /dr-1/close').body).toStrictEqual({ outcome: 'WITHDRAWN' })
  })

  it.each([
    ['en', 'Close Request', 'How it ended', 'Choose how it ended', 'Close'],
    ['el', 'Κλείσιμο Αιτήματος', 'Πώς έκλεισε', 'Διαλέξτε πώς έκλεισε', 'Κλείσιμο'],
  ] as const)('in %s the empty choice says what to do, and can’t be picked itself', async (language, open, how, words, close) => {
    renderPage(language)
    const dialog = await openCloseDialog(open)

    const empty = outcomeBox(dialog, how).selectedOptions[0]
    expect(empty).toHaveTextContent(words)
    expect(empty).toBeDisabled()
    expect(closeButton(dialog, close)).toBeDisabled()
  })

  it('Done can be chosen with nothing erased', async () => {
    state = details({ identityConfirmedAt: CONFIRMED_AT }, { records: { erased: 0, waiting: 0 } })
    renderPage()
    const dialog = await openCloseDialog()
    pick(dialog, 'DONE')
    fireEvent.click(closeButton(dialog))

    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    expect(firstCallTo('POST /dr-1/close').body).toStrictEqual({ outcome: 'DONE' })
  })

  it('is empty again when the dialog is opened again', async () => {
    renderPage()
    let dialog = await openCloseDialog()
    pick(dialog, 'DONE')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    dialog = await openCloseDialog()
    expect(outcomeBox(dialog)).toHaveValue('')
    expect(closeButton(dialog)).toBeDisabled()
  })

  it('Refused alone is not enough: it still needs its reason', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    pick(dialog, 'REFUSED')
    expect(closeButton(dialog)).toBeDisabled()

    fireEvent.change(within(dialog).getByLabelText('Why it was refused'), { target: { value: 'KEPT_BY_LAW' } })
    expect(closeButton(dialog)).toBeEnabled()
  })
})

describe('whose request it is leads to their page (row 408)', () => {
  // Real ids are 25 characters; the page shows the last 6.
  const ID = 'cmabcdefghijklmnopq7x2k9f'

  it.each([
    ['RIDER', { courierId: ID }, 'Maria Papa', `/couriers/${ID}`, 'en', 'Rider:'],
    ['RESTAURANT', { partnerId: ID }, 'Volos Kitchen', `/partners/${ID}`, 'en', 'Restaurant:'],
    ['RIDER', { courierId: ID }, 'Maria Papa', `/couriers/${ID}`, 'el', 'Διανομέας:'],
    ['RESTAURANT', { partnerId: ID }, 'Volos Kitchen', `/partners/${ID}`, 'el', 'Κατάστημα:'],
  ] as const)('a %s request %j links to that page, with the end of the id', async (subjectKind, ids, name, href, language, label) => {
    state = details({ subjectKind, phone: null, subjectName: name, ...ids })
    renderPage(language)

    const link = await screen.findByRole('link', { name: new RegExp(name) })
    expect(link).toHaveAttribute('href', href)
    expect(link).toHaveTextContent('7x2k9f')
    expect(link).not.toHaveTextContent(ID)
    expect(link.parentElement).toHaveTextContent(label)
  })

  it('the link stays once the request is closed', async () => {
    state = details({
      subjectKind: 'RIDER',
      phone: null,
      courierId: ID,
      subjectName: 'Maria Papa',
      status: 'CLOSED',
      outcome: 'DONE',
      closedAt: '2026-12-10T10:00:00.000Z',
    })
    renderPage()
    expect(await screen.findByRole('link', { name: /Maria Papa/ })).toHaveAttribute('href', `/couriers/${ID}`)
  })

  it('a customer has no page, so no link to a rider or a restaurant', async () => {
    renderPage()
    await loaded()
    const pages = screen.queryAllByRole('link').map((link) => link.getAttribute('href'))
    expect(pages.filter((href) => /couriers|partners/.test(href ?? ''))).toEqual([])
  })
})

describe('the line under the title tells people with one name apart (row 408)', () => {
  const ID = 'cmabcdefghijklmnopq7x2k9f'
  const head = async () => (await screen.findByRole('heading', { level: 1 })).closest('header') as HTMLElement
  const CLOSED = { status: 'CLOSED', outcome: 'DONE', closedAt: '2026-12-10T10:00:00.000Z' } as const

  it.each([
    ['RIDER', 'open', { courierId: ID }, {}],
    ['RIDER', 'closed', { courierId: ID }, CLOSED],
    ['RESTAURANT', 'open', { partnerId: ID }, {}],
    ['RESTAURANT', 'closed', { partnerId: ID }, CLOSED],
  ] as const)('a %s request, %s: the name and the end of the id', async (subjectKind, _state, ids, rest) => {
    state = details({ subjectKind, phone: null, subjectName: 'Maria Papa', ...ids, ...rest })
    renderPage()
    await screen.findByText('Maria Papa · 7x2k9f', { selector: 'a' })

    expect(await head()).toHaveTextContent('Maria Papa · 7x2k9f')
    expect(await head()).not.toHaveTextContent(ID)
  })

  it.each([
    ['open', {}, '+306912345678 · Due'],
    ['closed', { ...CLOSED, phone: null }, 'A customer'],
  ] as const)('a customer request, %s: no id', async (_state, rest, words) => {
    state = details({ ...rest })
    renderPage()
    await screen.findByRole('heading', { name: 'Record' })

    expect(await head()).toHaveTextContent(words)
    expect(await head()).not.toHaveTextContent('dr-1')
    expect(await head()).not.toHaveTextContent(/null|undefined/)
  })
})

describe('moving from one request to another on the same page (row 408)', () => {
  it.each([
    // What the admin picked on the first one, and the language of the second one's person.
    ['a language and a file were picked', { language: 'en', file: 'json' }, 'el'],
    ['nothing was picked, and the second person reads another language', null, 'en'],
  ] as const)('%s: the second starts from its own person’s language', async (_label, picked, second) => {
    const request = (id: string, over: Partial<DataRequestAdminDto>) => details({ id, identityConfirmedAt: CONFIRMED_AT, ...over })
    routes['GET /dr-1'] = () => reply(200, request('dr-1', { phone: '+306900000001', subjectLanguage: 'el' }))
    routes['GET /dr-2'] = () => reply(200, request('dr-2', { phone: '+306900000002', subjectLanguage: second }))
    routes['GET /dr-2/export'] = defaultRoutes()['GET /dr-1/export']!
    const { goTo } = renderPage()
    // Both are loaded once, so the move below shows the second at once, with no loading in between.
    await screen.findByText(/\+306900000001 · Due/)
    goTo('dr-2')
    await screen.findByText(/\+306900000002 · Due/)
    goTo('dr-1')
    await screen.findByText(/\+306900000001 · Due/)
    // Back on the first: its own person's language, not the second's.
    expect(screen.getByLabelText('Language')).toHaveValue('el')
    if (picked) {
      fireEvent.change(screen.getByLabelText('Language'), { target: { value: picked.language } })
      fireEvent.change(screen.getByLabelText('File'), { target: { value: picked.file } })
      expect(screen.getByLabelText('Language')).toHaveValue(picked.language)
    }

    goTo('dr-2')
    // Straight away: the second was already loaded.
    expect(screen.getByText(/\+306900000002 · Due/)).toBeInTheDocument()
    expect(screen.getByLabelText('Language')).toHaveValue(second)
    expect(screen.getByLabelText('File')).toHaveValue('pdf')

    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(callsTo('GET /dr-2/export')).toHaveLength(1))
    expect(firstCallTo('GET /dr-2/export').query).toEqual({ format: 'pdf', language: second })
  })
})

describe('the reason a request was refused is the admin own choice (row 400)', () => {
  const openCloseDialog = async (name = 'Close Request') => {
    fireEvent.click(await screen.findByRole('button', { name }))
    return screen.getByRole('alertdialog')
  }
  const outcome = (dialog: HTMLElement, value: string) =>
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value } })
  const reasonBox = (dialog: HTMLElement) => within(dialog).getByLabelText('Why it was refused') as HTMLSelectElement
  const pickReason = (dialog: HTMLElement, value: string) =>
    fireEvent.change(reasonBox(dialog), { target: { value } })
  const closeButton = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Close' })
  const offered = (dialog: HTMLElement) =>
    Array.from(reasonBox(dialog).options)
      .filter((option) => !option.disabled)
      .map((option) => option.value)

  it('picks none in advance and keeps Close off until one is chosen', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')

    expect(reasonBox(dialog)).toHaveValue('')
    expect(reasonBox(dialog).selectedOptions[0]).toHaveTextContent('Choose a reason')
    expect(closeButton(dialog)).toBeDisabled()
    fireEvent.click(closeButton(dialog))
    expect(callsTo('POST /dr-1/close')).toHaveLength(0)

    pickReason(dialog, 'KEPT_BY_LAW')
    expect(closeButton(dialog)).toBeEnabled()
  })

  it('says in Greek «Διαλέξτε λόγο» until one is chosen (row 400)', async () => {
    renderPage('el')
    const dialog = await openCloseDialog('Κλείσιμο Αιτήματος')
    fireEvent.change(within(dialog).getByLabelText('Πώς έκλεισε'), { target: { value: 'REFUSED' } })
    const reason = within(dialog).getByLabelText('Γιατί απορρίφθηκε') as HTMLSelectElement

    expect(reason.selectedOptions[0]).toHaveTextContent('Διαλέξτε λόγο')
  })

  it('offers "could not confirm who was asking" before the identity is confirmed, and sends it', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')
    expect(offered(dialog)).toEqual(['IDENTITY_NOT_CONFIRMED', 'KEPT_BY_LAW', 'MEMBERSHIP_ACTIVE'])

    pickReason(dialog, 'IDENTITY_NOT_CONFIRMED')
    fireEvent.click(closeButton(dialog))

    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    expect(firstCallTo('POST /dr-1/close').body).toEqual({
      outcome: 'REFUSED',
      refusalReason: 'IDENTITY_NOT_CONFIRMED',
    })
  })

  it('does not offer it once the identity is confirmed', async () => {
    state = details({ identityConfirmedAt: CONFIRMED_AT })
    renderPage()
    const dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')

    expect(offered(dialog)).toEqual(['KEPT_BY_LAW', 'MEMBERSHIP_ACTIVE'])
    expect(within(dialog).queryByText('Could not confirm who was asking')).toBeNull()
    expect(closeButton(dialog)).toBeDisabled()
  })

  it('a reason chosen before the request was confirmed elsewhere does not slip through', async () => {
    renderPage()
    const dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')
    pickReason(dialog, 'IDENTITY_NOT_CONFIRMED')
    expect(closeButton(dialog)).toBeEnabled()

    // The page behind the dialog reads the request again, now confirmed.
    fireEvent.click(screen.getByRole('button', { name: 'I Checked Who Is Asking', hidden: true }))
    await waitFor(() => expect(offered(dialog)).toEqual(['KEPT_BY_LAW', 'MEMBERSHIP_ACTIVE']))

    expect(reasonBox(dialog)).toHaveValue('')
    expect(closeButton(dialog)).toBeDisabled()
    fireEvent.click(closeButton(dialog))
    expect(callsTo('POST /dr-1/close')).toHaveLength(0)
  })

  it('starts empty again when the dialog is opened again', async () => {
    renderPage()
    let dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')
    pickReason(dialog, 'KEPT_BY_LAW')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')

    expect(reasonBox(dialog)).toHaveValue('')
    expect(closeButton(dialog)).toBeDisabled()
  })

  it.each(['DONE', 'PARTLY_DONE'])('%s needs no reason and sends none, even after one was chosen', async (ended) => {
    renderPage()
    const dialog = await openCloseDialog()
    outcome(dialog, 'REFUSED')
    pickReason(dialog, 'KEPT_BY_LAW')
    outcome(dialog, ended)
    expect(closeButton(dialog)).toBeEnabled()

    fireEvent.click(closeButton(dialog))

    await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
    // The SDK leaves a null reason out of what it sends.
    expect(firstCallTo('POST /dr-1/close').body).toStrictEqual({ outcome: ended })
  })

  it.each([
    ['en', 'Close Request', 'How it ended', 'Why it was refused', 'Close', 'Who is asking was already confirmed, so choose another reason.'],
    [
      'el',
      'Κλείσιμο Αιτήματος',
      'Πώς έκλεισε',
      'Γιατί απορρίφθηκε',
      'Κλείσιμο',
      'Έχει ήδη επιβεβαιωθεί ποιος κάνει το αίτημα, οπότε διαλέξτε άλλον λόγο.',
    ],
  ] as const)('shows the server refusal in %s and keeps the dialog open', async (language, open, how, why, close, words) => {
    routes['POST /dr-1/close'] = () => refusal(409, 'DATA_REQUEST_IDENTITY_WAS_CONFIRMED')
    renderPage(language)
    const dialog = await openCloseDialog(open)
    fireEvent.change(within(dialog).getByLabelText(how), { target: { value: 'REFUSED' } })
    fireEvent.change(within(dialog).getByLabelText(why), { target: { value: 'IDENTITY_NOT_CONFIRMED' } })
    fireEvent.click(within(dialog).getByRole('button', { name: close }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(words)
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })
})

describe('the copy (spec 0078, AC-16)', () => {
  beforeEach(() => {
    state = details({ identityConfirmedAt: CONFIRMED_AT })
  })

  it('is fetched only on the click, in the person’s language, saved as data-copy-<id>.pdf, then the request is read again', async () => {
    state = details({ identityConfirmedAt: CONFIRMED_AT, subjectLanguage: 'en' })
    const pdf = new Blob(['%PDF-1.4 copy'], { type: 'application/pdf' })
    routes['GET /dr-1/export'] = () => reply(200, pdf, 'application/pdf')
    renderPage()
    const download = await screen.findByRole('button', { name: 'Download' })
    expect(screen.getByText('Read the file before you send it: free text can name someone else.')).toBeInTheDocument()
    expect(callsTo('GET /dr-1/export')).toHaveLength(0)
    const readsBefore = callsTo('GET /dr-1').length

    fireEvent.click(download)

    await waitFor(() => expect(mockSaveBlob).toHaveBeenCalledTimes(1))
    expect(mockSaveBlob).toHaveBeenCalledWith(pdf, 'data-copy-dr-1.pdf')
    const exports = callsTo('GET /dr-1/export')
    expect(exports).toHaveLength(1)
    expect(firstCallTo('GET /dr-1/export').query).toEqual({ format: 'pdf', language: 'en' })
    expect(firstCallTo('GET /dr-1/export').auth).toBe('Bearer admin-token')
    await waitFor(() => expect(callsTo('GET /dr-1').length).toBe(readsBefore + 1))
  })

  // Spec 0078, "Value sourcing": preset to the subject's language, else Greek. The admin's own language plays no part.
  it.each([
    ['an English admin, a Greek person', 'en', 'el', 'el'],
    ['a Greek admin, an English person', 'el', 'en', 'en'],
    ['an English admin, an older server that does not say', 'en', undefined, 'el'],
    ['a Greek admin, an older server that does not say', 'el', undefined, 'el'],
  ] as const)('%s: the copy starts in the person’s language', async (_label, admin, subjectLanguage, expected) => {
    state = details({ identityConfirmedAt: CONFIRMED_AT, ...(subjectLanguage ? { subjectLanguage } : {}) })
    renderPage(admin)
    const download = await screen.findByRole('button', { name: admin === 'en' ? 'Download' : 'Λήψη' })
    expect(screen.getByLabelText(admin === 'en' ? 'Language' : 'Γλώσσα')).toHaveValue(expected)

    fireEvent.click(download)
    await waitFor(() => expect(callsTo('GET /dr-1/export')).toHaveLength(1))
    expect(firstCallTo('GET /dr-1/export').query).toEqual({ format: 'pdf', language: expected })
  })

  it('the admin can still change it', async () => {
    state = details({ identityConfirmedAt: CONFIRMED_AT, subjectLanguage: 'el' })
    renderPage()
    const download = await screen.findByRole('button', { name: 'Download' })
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'en' } })
    fireEvent.click(download)
    await waitFor(() => expect(callsTo('GET /dr-1/export')).toHaveLength(1))
    expect(firstCallTo('GET /dr-1/export').query).toEqual({ format: 'pdf', language: 'en' })
  })

  it('the data file in Greek: the JSON copy sent as application/octet-stream reaches the save untouched', async () => {
    state = details({ identityConfirmedAt: CONFIRMED_AT, subjectLanguage: 'en' })
    const json = new Blob(['{"customer":{}}'], { type: 'application/octet-stream' })
    routes['GET /dr-1/export'] = () => reply(200, json, 'application/octet-stream')
    renderPage()
    await screen.findByRole('button', { name: 'Download' })
    fireEvent.change(screen.getByLabelText('File'), { target: { value: 'json' } })
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'el' } })
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))

    await waitFor(() => expect(mockSaveBlob).toHaveBeenCalledTimes(1))
    expect(mockSaveBlob).toHaveBeenCalledWith(json, 'data-copy-dr-1.json')
    expect(firstCallTo('GET /dr-1/export').query).toEqual({ format: 'json', language: 'el' })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('an empty file is a failure, and the request is still read again', async () => {
    routes['GET /dr-1/export'] = () => reply(200, new Blob([], { type: 'application/pdf' }), 'application/pdf')
    renderPage()
    const readsBefore = await screen.findByRole('button', { name: 'Download' }).then(() => callsTo('GET /dr-1').length)
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The copy could not be made.')
    expect(mockSaveBlob).not.toHaveBeenCalled()
    await waitFor(() => expect(callsTo('GET /dr-1').length).toBe(readsBefore + 1))
  })

  it.each([
    ['application/json', '{}'],
    ['text/html', '<html>proxy error</html>'],
    ['', 'untyped bytes'],
  ])('a file of type "%s" is not a copy: the failure shows and nothing is saved', async (type, text) => {
    routes['GET /dr-1/export'] = () => reply(200, new Blob([text], { type }), type || 'application/pdf')
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The copy could not be made.')
    expect(mockSaveBlob).not.toHaveBeenCalled()
  })

  it('in Greek the identity refusal reads «ποιος κάνει το αίτημα»', async () => {
    routes['GET /dr-1/export'] = () => refusal(409, 'DATA_REQUEST_IDENTITY')
    renderPage('el')
    fireEvent.click(await screen.findByRole('button', { name: 'Λήψη' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Πρώτα επιβεβαιώστε ότι ελέγξατε ποιος κάνει το αίτημα.')
  })

  it('a refusal shows the server’s sentence', async () => {
    routes['GET /dr-1/export'] = () => refusal(409, 'DATA_REQUEST_IDENTITY')
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('First confirm that you checked who is asking.')
    expect(mockSaveBlob).not.toHaveBeenCalled()
  })
})

describe('the record (spec 0078, AC-20)', () => {
  it('words each act with its admin and time, and its numbers by what they count', async () => {
    state = details(
      {},
      {
        actions: [
          { action: 'OPENED', admin: 'Admin One', counts: null, createdAt: '2026-12-01T08:00:00.000Z' },
          { action: 'SEARCHED', admin: 'Admin One', counts: { deliveries: 3, quotes: 1 }, createdAt: '2026-12-01T08:01:00.000Z' },
          { action: 'ERASED', admin: 'Admin Two', counts: { erased: 4, waiting: 1 }, createdAt: '2026-12-02T10:00:00.000Z' },
          { action: 'DOWNLOADED', admin: null, counts: { deliveries: 20, quotes: 3 }, createdAt: '2026-12-02T11:00:00.000Z' },
          { action: 'SOMETHING_NEW', admin: 'Admin Two', counts: null, createdAt: '2026-12-02T12:00:00.000Z' },
          { action: 'DOWNLOADED', admin: 'Admin One', counts: { deliveries: 1 }, createdAt: '2026-12-02T13:00:00.000Z' },
          { action: 'SEARCHED', admin: 'Admin One', counts: { listed: 11, brandNew: 2 }, createdAt: '2026-12-02T14:00:00.000Z' },
        ],
      }
    )
    renderPage()
    const record = (await screen.findByRole('heading', { name: 'Record' })).parentElement?.parentElement as HTMLElement
    const items = within(record).getAllByRole('listitem').map((item) => item.textContent)
    expect(items).toEqual([
      `${athensDayTime('2026-12-01T08:00:00.000Z')}Openedby Admin One`,
      `${athensDayTime('2026-12-01T08:01:00.000Z')}Looked upby Admin Onedeliveries: 3, price quotes: 1`,
      `${athensDayTime('2026-12-02T10:00:00.000Z')}Erasedby Admin Twoerased: 4, waiting: 1`,
      `${athensDayTime('2026-12-02T11:00:00.000Z')}Copy downloaded23 rows`,
      `${athensDayTime('2026-12-02T12:00:00.000Z')}SOMETHING_NEWby Admin Two`,
      `${athensDayTime('2026-12-02T13:00:00.000Z')}Copy downloadedby Admin One1 row`,
      `${athensDayTime('2026-12-02T14:00:00.000Z')}Looked upby Admin Onelisted: 11, brandNew: 2`,
    ])
  })

  it('in Greek', async () => {
    state = details(
      {},
      {
        actions: [
          { action: 'IDENTITY_CONFIRMED', admin: 'Admin One', counts: null, createdAt: '2026-12-01T08:00:00.000Z' },
          { action: 'DOWNLOADED', admin: 'Admin One', counts: { deliveries: 20, quotes: 3 }, createdAt: '2026-12-01T09:00:00.000Z' },
          { action: 'SEARCHED', admin: 'Admin One', counts: { listed: 11 }, createdAt: '2026-12-01T10:00:00.000Z' },
        ],
      }
    )
    renderPage('el')
    const record = (await screen.findByRole('heading', { name: 'Ιστορικό' })).parentElement?.parentElement as HTMLElement
    expect(within(record).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      `${athensDayTime('2026-12-01T08:00:00.000Z')}Ελέγχθηκε ποιος κάνει το αίτημααπό Admin One`,
      `${athensDayTime('2026-12-01T09:00:00.000Z')}Λήψη αντιγράφουαπό Admin One23 γραμμές`,
      `${athensDayTime('2026-12-01T10:00:00.000Z')}Αναζήτησηαπό Admin Oneκαταγράφηκαν: 11`,
    ])
  })
})

describe('loading (spec 0078)', () => {
  // Spec 0100 (AC-9, AC-23): a missing record has the page's own sentence, and nothing to try again.
  it.each([
    ['en', 'There is no such data request.', 'Try again'],
    ['el', 'Δεν υπάρχει τέτοιο αίτημα.', 'Δοκιμάστε ξανά'],
  ] as const)('%s: a bad id says there is no such request', async (language, words, retry) => {
    routes['GET /dr-1'] = () => refusal(404, 'DATA_REQUEST_NOT_FOUND')
    renderPage(language)
    expect(await screen.findByRole('alert')).toHaveTextContent(words)
    expect(screen.queryByRole('button', { name: retry })).toBeNull()
  })

  it('a refusal to load shows the server’s sentence', async () => {
    routes['GET /dr-1'] = () => refusal(409, 'DATA_REQUEST_IDENTITY')
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('First confirm that you checked who is asking.')
  })

  it('a failure with no sentence of its own says it could not be loaded', async () => {
    routes['GET /dr-1'] = () => Promise.reject(new TypeError('Failed to fetch'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('This request could not be loaded.')
    // Spec 0100 (AC-9): a button stands where the words "Try again in a moment" were.
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('erased name and person who came back (row 296, spec 0078 AC-19 and AC-20)', () => {
  // 22:30 UTC on 11 June is already 01:30 on 12 June in Europe/Athens (UTC+3 in summer),
  // so asserting the literal Athens date pins the timezone as well as the wording.
  const ERASED_AT_UTC = '2026-06-11T22:30:00.000Z'
  const ERASED_AT_ATHENS = '12/06/2026 01:30'

  const NAME_ERASED = {
    en: `The name was erased on ${ERASED_AT_ATHENS}.`,
    el: `Το όνομα διαγράφηκε στις ${ERASED_AT_ATHENS}.`,
  } as const

  const CAME_BACK = {
    en: 'They came back since, so this request erases nothing more.',
    el: 'Επέστρεψε στο μεταξύ, οπότε αυτό το αίτημα δεν διαγράφει τίποτα άλλο.',
  } as const

  const EXPLAIN_NAME_GONE = {
    en: 'The name has gone. This erases whatever is left.',
    el: 'Το όνομα έχει διαγραφεί. Εδώ διαγράφεται ό,τι έχει μείνει.',
  } as const

  const EXPLAIN_STAYS = {
    en: {
      RIDER: 'Name, phone, pay and hours stay until the record period ends.',
      RESTAURANT: 'Name, address, deliveries and bills stay until the record period ends.',
    },
    el: {
      RIDER: 'Όνομα, τηλέφωνο, αμοιβή και ώρες μένουν ως το τέλος της περιόδου αρχείων.',
      RESTAURANT: 'Όνομα, διεύθυνση, παραδόσεις και λογαριασμοί μένουν ως το τέλος της περιόδου αρχείων.',
    },
  } as const

  const riderFields = (overrides: Partial<DataRequestAdminDto> = {}): Partial<DataRequestAdminDto> => ({
    subjectKind: 'RIDER',
    phone: null,
    courierId: 'c-1',
    subjectName: 'Πρώην διανομέας',
    ...overrides,
  })

  const restaurantFields = (overrides: Partial<DataRequestAdminDto> = {}): Partial<DataRequestAdminDto> => ({
    subjectKind: 'RESTAURANT',
    phone: null,
    partnerId: 'p-1',
    subjectName: 'Πρώην κατάστημα',
    ...overrides,
  })

  const subjectFields = (kind: 'RIDER' | 'RESTAURANT', overrides: Partial<DataRequestAdminDto> = {}) =>
    kind === 'RIDER' ? riderFields(overrides) : restaurantFields(overrides)

  describe('(a) shows when the name was erased, in Athens time, in English and Greek', () => {
    it.each([
      ['RIDER', 'OPEN', 'en'],
      ['RIDER', 'OPEN', 'el'],
      ['RIDER', 'CLOSED', 'en'],
      ['RIDER', 'CLOSED', 'el'],
      ['RESTAURANT', 'OPEN', 'en'],
      ['RESTAURANT', 'OPEN', 'el'],
      ['RESTAURANT', 'CLOSED', 'en'],
      ['RESTAURANT', 'CLOSED', 'el'],
    ] as const)('%s %s request in %s shows the erased date on the next day in Athens', async (kind, status, language) => {
      state = details(
        subjectFields(kind, {
          status,
          outcome: status === 'CLOSED' ? 'PARTLY_DONE' : null,
          closedAt: status === 'CLOSED' ? '2026-01-10T10:00:00.000Z' : null,
          closedBy: status === 'CLOSED' ? 'Admin One' : null,
          subjectErasedAt: ERASED_AT_UTC,
        }),
        { records: { erased: status === 'CLOSED' ? 1 : 0, waiting: 0 } }
      )
      renderPage(language)

      expect(await screen.findByText(NAME_ERASED[language])).toBeInTheDocument()
      // Never shows the "came back" sentence alongside the erased date.
      expect(screen.queryByText(CAME_BACK[language])).toBeNull()
    })
  })

  describe('(b) shows no erased-name line when subjectErasedAt is null, missing, or for a customer', () => {
    it.each([
      ['rider with subjectErasedAt null', riderFields({ subjectErasedAt: null })],
      ['restaurant with subjectErasedAt null', restaurantFields({ subjectErasedAt: null })],
      ['rider from an older server (no subjectErasedAt field)', riderFields()],
      ['restaurant from an older server (no subjectErasedAt field)', restaurantFields()],
      ['customer with subjectErasedAt null', { subjectKind: 'CUSTOMER', subjectErasedAt: null }],
      ['customer from an older server (no subjectErasedAt field)', { subjectKind: 'CUSTOMER' }],
    ] as const)('omits the erased-name line for a %s', async (_label, overrides) => {
      state = details(overrides)
      renderPage('en')
      await loaded()

      expect(screen.queryByText(/The name was erased on/)).toBeNull()
      expect(screen.queryByText(/Το όνομα διαγράφηκε στις/)).toBeNull()
    })
  })

  describe('(c) shows the came-back line only when all conditions hold, and never both sentences', () => {
    it.each([
      ['RIDER', 'WITHDRAWN', 'en'],
      ['RIDER', 'WITHDRAWN', 'el'],
      ['RIDER', 'PARTLY_DONE', 'en'],
      ['RIDER', 'PARTLY_DONE', 'el'],
      ['RESTAURANT', 'WITHDRAWN', 'en'],
      ['RESTAURANT', 'WITHDRAWN', 'el'],
      ['RESTAURANT', 'PARTLY_DONE', 'en'],
      ['RESTAURANT', 'PARTLY_DONE', 'el'],
    ] as const)('%s (%s) in %s shows cameBack and not nameErased', async (kind, outcome, language) => {
      state = details(
        subjectFields(kind, {
          status: 'CLOSED',
          outcome,
          closedAt: '2026-12-10T10:00:00.000Z',
          closedBy: 'Admin One',
          subjectErasedAt: null,
        }),
        { records: { erased: 1, waiting: 0 } }
      )
      renderPage(language)

      expect(await screen.findByText(CAME_BACK[language])).toBeInTheDocument()
      expect(screen.queryByText(/The name was erased on|Το όνομα διαγράφηκε στις/)).toBeNull()
    })

    // Each case changes exactly one condition from the positive cameBack state:
    // closed WITHDRAWN rider/restaurant with subjectErasedAt: null and records: { erased: 1, waiting: 0 }.
    it.each([
      [
        'a record is still waiting (erased 1, waiting 1)',
        riderFields({ status: 'CLOSED', outcome: 'PARTLY_DONE', subjectErasedAt: null }),
        { erased: 1, waiting: 1 },
      ],
      [
        'only a waiting record exists (erased 0, waiting 1)',
        restaurantFields({ status: 'CLOSED', outcome: 'PARTLY_DONE', subjectErasedAt: null }),
        { erased: 0, waiting: 1 },
      ],
      [
        'no erase ran on this request (erased 0, waiting 0)',
        riderFields({ status: 'CLOSED', outcome: 'WITHDRAWN', subjectErasedAt: null }),
        { erased: 0, waiting: 0 },
      ],
      [
        'a customer has everything erased (subjectKind is CUSTOMER)',
        { subjectKind: 'CUSTOMER', phone: null, status: 'CLOSED', outcome: 'DONE', subjectErasedAt: null },
        { erased: 1, waiting: 0 },
      ],
      [
        'the server sends no subjectErasedAt field at all (older server, rider)',
        riderFields({ status: 'CLOSED', outcome: 'WITHDRAWN' }),
        { erased: 1, waiting: 0 },
      ],
      [
        'the server sends no subjectErasedAt field at all (older server, restaurant)',
        restaurantFields({ status: 'CLOSED', outcome: 'WITHDRAWN' }),
        { erased: 1, waiting: 0 },
      ],
    ] as const)('does not show cameBack when %s', async (_label, reqOverrides, records) => {
      state = details(reqOverrides, { records })
      renderPage('en')
      await screen.findByText(`${records.erased} records erased, ${records.waiting} still waiting.`)

      expect(screen.queryByText(CAME_BACK.en)).toBeNull()
      expect(screen.queryByText(/The name was erased on/)).toBeNull()
    })

    it.each([
      ['RIDER', 'en'],
      ['RIDER', 'el'],
      ['RESTAURANT', 'en'],
      ['RESTAURANT', 'el'],
    ] as const)(
      '%s in %s: when the name is gone (subjectErasedAt set) with erased 1 and waiting 0, shows only nameErased and never cameBack',
      async (kind, language) => {
        state = details(
          subjectFields(kind, {
            status: 'CLOSED',
            outcome: 'WITHDRAWN',
            subjectErasedAt: ERASED_AT_UTC,
          }),
          { records: { erased: 1, waiting: 0 } }
        )
        renderPage(language)

        expect(await screen.findByText(NAME_ERASED[language])).toBeInTheDocument()
        expect(screen.queryByText(CAME_BACK[language])).toBeNull()
      }
    )
  })

  describe('(d) Erase card explanation when the name has gone vs when it is still there', () => {
    it.each([
      ['RIDER', 'en'],
      ['RIDER', 'el'],
      ['RESTAURANT', 'en'],
      ['RESTAURANT', 'el'],
    ] as const)(
      '%s in %s: shows explainNameGone when subjectErasedAt is set, and never says the name stays',
      async (kind, language) => {
        state = details(
          subjectFields(kind, {
            kind: 'ERASURE',
            status: 'OPEN',
            identityConfirmedAt: CONFIRMED_AT,
            subjectErasedAt: ERASED_AT_UTC,
          })
        )
        renderPage(language)

        expect(await screen.findByText(EXPLAIN_NAME_GONE[language])).toBeInTheDocument()
        expect(screen.queryByText(new RegExp(EXPLAIN_STAYS[language][kind]))).toBeNull()
      }
    )

    it.each([
      ['RIDER', 'en', null],
      ['RIDER', 'el', null],
      ['RESTAURANT', 'en', null],
      ['RESTAURANT', 'el', null],
      ['RIDER', 'en', undefined],
      ['RESTAURANT', 'en', undefined],
    ] as const)(
      '%s in %s (subjectErasedAt=%s): says what stays as before, and does not show explainNameGone',
      async (kind, language, subjectErasedAt) => {
        const overrides =
          subjectErasedAt === undefined
            ? subjectFields(kind, { kind: 'ERASURE', status: 'OPEN', identityConfirmedAt: CONFIRMED_AT })
            : subjectFields(kind, { kind: 'ERASURE', status: 'OPEN', identityConfirmedAt: CONFIRMED_AT, subjectErasedAt })
        state = details(overrides)
        renderPage(language)

        expect(await screen.findByText(new RegExp(EXPLAIN_STAYS[language][kind]))).toBeInTheDocument()
        expect(screen.queryByText(EXPLAIN_NAME_GONE[language])).toBeNull()
      }
    )
  })

  describe('(g) a request for a person whose name had already gone still offers identity, erase and close', () => {
    it.each(['RIDER', 'RESTAURANT'] as const)(
      '%s: admin can confirm identity, erase whatever is left, and close the request as Done',
      async (kind) => {
        state = details(
          subjectFields(kind, {
            kind: 'ERASURE',
            status: 'OPEN',
            identityConfirmedAt: null,
            subjectErasedAt: ERASED_AT_UTC,
          }),
          { records: { erased: 0, waiting: 0 } }
        )
        routes['POST /dr-1/erase'] = () => {
          state = { ...state, records: { erased: 1, waiting: 0 } }
          return reply(201, { erased: 1, waiting: 0 })
        }
        routes['POST /dr-1/close'] = () => {
          state = {
            ...state,
            request: {
              ...state.request,
              status: 'CLOSED',
              outcome: 'DONE',
              closedAt: '2026-12-19T10:00:00.000Z',
              closedBy: 'Admin One',
            },
          }
          return reply(201, state.request)
        }

        renderPage('en')

        // 1. Name erased date shows immediately, and both identity and close are offered.
        expect(await screen.findByText(NAME_ERASED.en)).toBeInTheDocument()
        const confirmBtn = screen.getByRole('button', { name: 'I Checked Who Is Asking' })
        expect(confirmBtn).toBeEnabled()
        expect(screen.getByRole('button', { name: 'Close Request' })).toBeEnabled()

        // 2. Confirm identity -> Erase card appears with explainNameGone and enabled button.
        fireEvent.click(confirmBtn)
        const eraseBtn = await screen.findByRole('button', { name: 'Erase Their Data' })
        expect(eraseBtn).toBeEnabled()
        expect(screen.getByText(EXPLAIN_NAME_GONE.en)).toBeInTheDocument()

        // 3. Erase whatever is left.
        fireEvent.click(eraseBtn)
        const eraseDialog = screen.getByRole('alertdialog')
        fireEvent.change(within(eraseDialog).getByLabelText(/to confirm/), { target: { value: 'erase' } })
        fireEvent.click(within(eraseDialog).getByRole('button', { name: 'Erase' }))
        expect(
          await screen.findByText('1 records erased. 0 wait until their delivery or case ends.')
        ).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
        expect(firstCallTo('POST /dr-1/erase').body).toEqual({ confirm: true })

        // 4. Close the request as Done, picked by the admin (row 408).
        fireEvent.click(screen.getByRole('button', { name: 'Close Request' }))
        const closeDialog = screen.getByRole('alertdialog')
        fireEvent.change(within(closeDialog).getByLabelText('How it ended'), { target: { value: 'DONE' } })
        fireEvent.click(within(closeDialog).getByRole('button', { name: 'Close' }))

        await waitFor(() => expect(callsTo('POST /dr-1/close')).toHaveLength(1))
        expect(firstCallTo('POST /dr-1/close').body).toEqual({ outcome: 'DONE' })
        // Once closed, the erased date stays and cameBack still never appears.
        expect(await screen.findByText(NAME_ERASED.en)).toBeInTheDocument()
        expect(screen.queryByText(CAME_BACK.en)).toBeNull()
        expect(screen.queryByRole('button', { name: 'Erase Their Data' })).toBeNull()
      }
    )

    it('when another admin closes the request before erase runs, the 409 DATA_REQUEST_CLOSED refusal shows and keeps the dialog open', async () => {
      state = details(
        riderFields({
          kind: 'ERASURE',
          status: 'OPEN',
          identityConfirmedAt: CONFIRMED_AT,
          subjectErasedAt: ERASED_AT_UTC,
        })
      )
      routes['POST /dr-1/erase'] = () => refusal(409, 'DATA_REQUEST_CLOSED')
      renderPage('en')

      fireEvent.click(await screen.findByRole('button', { name: 'Erase Their Data' }))
      const dialog = screen.getByRole('alertdialog')
      fireEvent.change(within(dialog).getByLabelText(/to confirm/), { target: { value: 'erase' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Erase' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('This request is closed.')
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    })
  })
})
