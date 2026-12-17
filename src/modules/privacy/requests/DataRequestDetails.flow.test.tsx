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

jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    return (
      <a href={typeof href === 'string' ? href : href.pathname} {...rest}>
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
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <DataRequestDetails requestId="dr-1" />
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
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
    expect(within(dialog).getByLabelText('How it ended')).toHaveValue('DONE')
    expect(within(dialog).queryByLabelText('Why it was refused')).toBeNull()
    fireEvent.change(within(dialog).getByLabelText('How it ended'), { target: { value: 'WITHDRAWN' } })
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

  it('the outcome starts at "Partly done" while records still wait', async () => {
    state = details({}, { records: { erased: 4, waiting: 1 } })
    renderPage()
    const dialog = await openCloseDialog()
    expect(within(dialog).getByLabelText('How it ended')).toHaveValue('PARTLY_DONE')
  })

  it('a refusal shows the server’s sentence and keeps the dialog open', async () => {
    routes['POST /dr-1/close'] = () => refusal(409, 'DATA_REQUEST_STILL_WAITING')
    renderPage()
    const dialog = await openCloseDialog()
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

describe('the copy (spec 0078, AC-16)', () => {
  beforeEach(() => {
    state = details({ identityConfirmedAt: CONFIRMED_AT })
  })

  it('is fetched only on the click, in the reader’s language, saved as data-copy-<id>.pdf, then the request is read again', async () => {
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

  it('a Greek reader gets Greek by default', async () => {
    renderPage('el')
    fireEvent.click(await screen.findByRole('button', { name: 'Λήψη' }))
    await waitFor(() => expect(callsTo('GET /dr-1/export')).toHaveLength(1))
    expect(firstCallTo('GET /dr-1/export').query).toEqual({ format: 'pdf', language: 'el' })
  })

  it('the data file in Greek: the JSON copy sent as application/octet-stream reaches the save untouched', async () => {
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
      `${athensDayTime('2026-12-01T08:00:00.000Z')} Opened by Admin One`,
      `${athensDayTime('2026-12-01T08:01:00.000Z')} Looked up by Admin One · deliveries: 3, price quotes: 1`,
      `${athensDayTime('2026-12-02T10:00:00.000Z')} Erased by Admin Two · erased: 4, waiting: 1`,
      `${athensDayTime('2026-12-02T11:00:00.000Z')} Copy downloaded · 23 rows`,
      `${athensDayTime('2026-12-02T12:00:00.000Z')} SOMETHING_NEW by Admin Two`,
      `${athensDayTime('2026-12-02T13:00:00.000Z')} Copy downloaded by Admin One · 1 row`,
      `${athensDayTime('2026-12-02T14:00:00.000Z')} Looked up by Admin One · listed: 11, brandNew: 2`,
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
      `${athensDayTime('2026-12-01T08:00:00.000Z')} Ελέγχθηκε ποιος κάνει το αίτημα από Admin One`,
      `${athensDayTime('2026-12-01T09:00:00.000Z')} Λήψη αντιγράφου από Admin One · 23 γραμμές`,
      `${athensDayTime('2026-12-01T10:00:00.000Z')} Αναζήτηση από Admin One · καταγράφηκαν: 11`,
    ])
  })
})

describe('loading (spec 0078)', () => {
  it.each([
    ['en', 'This request does not exist.'],
    ['el', 'Αυτό το αίτημα δεν υπάρχει.'],
  ] as const)('%s: a bad id shows the server’s sentence', async (language, words) => {
    routes['GET /dr-1'] = () => refusal(404, 'DATA_REQUEST_NOT_FOUND')
    renderPage(language)
    expect(await screen.findByRole('alert')).toHaveTextContent(words)
  })

  it('a failure with no sentence of its own says it could not be loaded', async () => {
    routes['GET /dr-1'] = () => Promise.reject(new TypeError('Failed to fetch'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('This request could not be loaded. Try again in a moment.')
  })
})
