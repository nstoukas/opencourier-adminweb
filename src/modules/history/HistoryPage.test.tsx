// Spec 0107 (AC-10, AC-11, the Screens part): the History page, rendered whole through its route. The store, RTK Query,
// the hand edited SDK and the language files are the real ones; only the network (`fetch`) and the router are faked, so
// what `fetch` gets is what the backend would be asked.
import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE, expectNoMachineId } from '../../test-utils/machineIds'
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import HistoryRoute from '../../pages/history'
import { DefaultLayout } from '../../components/layouts/DefaultLayout'
import { createI18n } from '../../i18n/createI18n'
import { en } from '../../i18n/resources/en'
import { el } from '../../i18n/resources/el'
import { makeStore } from '../../redux/store'
import { setAccessToken } from '../auth/slices/authSlice'

// ── The address ──
type Query = Record<string, string | string[]>
const mockAddress = { query: {} as Query, isReady: true }
const mockListeners = new Set<() => void>()
let mockShown = { ...mockAddress }
const mockReplace = jest.fn()
const mockPush = jest.fn()
function changeAddress(next: Partial<typeof mockAddress>) {
  Object.assign(mockAddress, next)
  mockShown = { ...mockAddress }
  mockListeners.forEach((listener) => listener())
}
jest.mock('next/router', () => {
  const react = require('react')
  const subscribe = (listener: () => void) => {
    mockListeners.add(listener)
    return () => mockListeners.delete(listener)
  }
  return {
    __esModule: true,
    useRouter: () => ({
      ...react.useSyncExternalStore(subscribe, () => mockShown),
      pathname: '/history',
      replace: mockReplace,
      push: mockPush,
    }),
  }
})
// As Next does it: `[name]` in the path takes its value from the query.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: any) => (
    <a href={href.pathname.replace(/\[(\w+)\]/g, (_: string, name: string) => href.query[name])} {...rest}>
      {children}
    </a>
  ),
}))
jest.mock('../../components/layouts/DefaultLayout', () => ({ DefaultLayout: () => null }))

// ── The server ──
const HISTORY = '/api/admin/v1/delivery-events'
const ADMINS = '/api/admin/v1/users/admins'
const LABELS = '/api/admin/v1/users/admin-labels'
const COURIERS = '/api/admin/v1/courier'

type Answer = (query: URLSearchParams) => unknown
let answers: Record<string, Answer>
let asked: { path: string; query: Record<string, string> }[]

class Refusal {
  constructor(readonly status: number, readonly body: unknown = { message: 'Internal server error' }) {}
}
const failing: Answer = () => new Refusal(500)

function response(body: unknown, status = 200): Response {
  const made = {
    status,
    ok: status < 300,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => made,
  }
  return made as unknown as Response
}

const originalFetch = global.fetch
beforeEach(() => {
  asked = []
  answers = {
    [HISTORY]: () => page([event()]),
    [ADMINS]: () => ADMIN_LIST,
    [LABELS]: () => [{ id: MARIA.id, label: MARIA.label }],
    [COURIERS]: () => ({ data: [{ id: 'cour-ana', firstName: 'Ana', lastName: 'Papadopoulou' }], pagination: { totalPages: 1 } }),
  }
  global.fetch = jest.fn(async (input: unknown) => {
    const url = new URL(String(input), 'http://server.test')
    asked.push({ path: url.pathname, query: Object.fromEntries(url.searchParams) })
    const answer = answers[url.pathname]
    if (!answer) throw new Error(`Nobody answers ${url.pathname}`)
    const body = await answer(url.searchParams)
    return body instanceof Refusal ? response(body.body, body.status) : response(body)
  }) as unknown as typeof fetch
  window.HTMLElement.prototype.hasPointerCapture = () => false
  mockPush.mockReset()
  mockReplace.mockReset()
  mockReplace.mockImplementation((url: { query: Query }) => {
    changeAddress({ query: { ...url.query } })
    return Promise.resolve(true)
  })
  changeAddress({ query: {}, isReady: true })
})
afterEach(() => {
  global.fetch = originalFetch
})

const MARIA = { id: 'cmadminmaria01', label: 'Maria (maria@coop.test)' }
const NIKOS = { id: 'cmadminnikos02', label: 'Nikos (nikos@coop.test)' }
const ADMIN_LIST = [MARIA, NIKOS]

const event = (over: Record<string, unknown> = {}) => ({
  id: 'ev-1',
  type: 'CANCELED',
  actor: 'ADMIN',
  eventSource: 'OPENCOURIER',
  oldStatus: 'DISPATCHED',
  newStatus: 'CANCELED',
  transitionSuccessful: true,
  message: 'stored English',
  messageCode: 'CANCELED_BY_ADMIN',
  messageParams: { cancelledBy: 'COOP' },
  createdAt: '2026-12-23T10:05:00.000Z',
  occurredAt: '2026-12-23T10:05:00.000Z',
  courierId: null,
  adminLabel: MARIA.label,
  deliveryId: 'cmdelivery0abc123',
  orderReference: 'ORD-77',
  partnerId: 'part-1',
  pickupBusinessName: 'Souvlaki Bar',
  ...over,
})
const page = (events: unknown[], nextCursor: string | null = null) => ({ events, nextCursor })

const historyAsks = () => asked.filter((ask) => ask.path === HISTORY).map((ask) => ask.query)
// Long enough for a request that should not happen to have happened.
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 25)))

function show(language: 'en' | 'el' = 'en', store = makeStore()) {
  store.dispatch(setAccessToken('test-token'))
  const view = render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <HistoryRoute />
      </I18nextProvider>
    </Provider>
  )
  return { ...view, store }
}
const lines = async () => (await screen.findAllByRole('row')).slice(1)
const picker = (name = 'Admin') => screen.getByRole('combobox', { name })
async function openPicker(name?: string) {
  fireEvent.keyDown(picker(name), { key: 'Enter' })
  return screen.findAllByRole('option')
}
async function choose(option: string) {
  await openPicker()
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' })
  await settle()
}
const day = (name: 'From' | 'To') => screen.getByLabelText<HTMLInputElement>(name)
const button = (name: string) => screen.getByRole('button', { name })
async function press(name: string) {
  fireEvent.click(button(name))
  await settle()
}

describe('the filters and the address (AC-10)', () => {
  it('opens on everyone and every day, inside the admin frame', async () => {
    show()
    await lines()
    expect(picker()).toHaveTextContent(/^Everyone$/)
    expect([day('From').value, day('To').value]).toEqual(['', ''])
    expect(historyAsks()).toEqual([{}])
    expect((HistoryRoute.getLayout?.(<p />) as React.ReactElement).type).toBe(DefaultLayout)
  })

  it('the picker lists Everyone first, then the admins in the server\'s order', async () => {
    answers[ADMINS] = () => [NIKOS, MARIA]
    show()
    await lines()
    expect((await openPicker()).map((option) => option.textContent)).toEqual(['Everyone', NIKOS.label, MARIA.label])
  })

  it('choosing an admin asks the server by id and puts the id, never the name, in the address', async () => {
    show()
    await lines()
    await choose(NIKOS.label)
    expect(historyAsks()).toEqual([{}, { adminUserId: NIKOS.id }])
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/history', query: { adminUserId: NIKOS.id } }, undefined, { shallow: true })
    expect(JSON.stringify(mockReplace.mock.calls)).not.toMatch(/nikos@|Nikos/)
    expect(picker()).toHaveTextContent(NIKOS.label)
  })

  it('the two days go to the server and the address as days, beside the admin already chosen', async () => {
    changeAddress({ query: { adminUserId: MARIA.id } })
    show()
    await lines()
    fireEvent.change(day('From'), { target: { value: '2026-12-01' } })
    await settle()
    fireEvent.change(day('To'), { target: { value: '2026-12-24' } })
    await settle()
    const all = { adminUserId: MARIA.id, from: '2026-12-01', to: '2026-12-24' }
    expect(historyAsks().at(-1)).toEqual(all)
    expect(mockAddress.query).toEqual(all)
  })

  it('Everyone again, or an emptied day, takes only that filter out of the address', async () => {
    changeAddress({ query: { adminUserId: MARIA.id, from: '2026-12-01', to: '2026-12-24' } })
    show()
    await lines()
    await choose('Everyone')
    expect(mockAddress.query).toEqual({ from: '2026-12-01', to: '2026-12-24' })
    fireEvent.change(day('From'), { target: { value: '' } })
    await settle()
    expect(mockAddress.query).toEqual({ to: '2026-12-24' })
    expect(historyAsks().at(-1)).toEqual({ to: '2026-12-24' })
  })

  it('reads an address with filters on load, and asks only for those', async () => {
    const query = { adminUserId: NIKOS.id, from: '2026-12-02', to: '2026-12-03' }
    changeAddress({ query })
    show()
    await lines()
    await waitFor(() => expect(picker()).toHaveTextContent(NIKOS.label))
    expect([day('From').value, day('To').value]).toEqual(['2026-12-02', '2026-12-03'])
    expect(historyAsks()).toEqual([query])
  })

  it('waits until the address is known, so the unfiltered list is never asked for by mistake', async () => {
    changeAddress({ query: {}, isReady: false })
    show()
    await settle()
    expect(historyAsks()).toEqual([])
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    act(() => changeAddress({ query: { adminUserId: MARIA.id }, isReady: true }))
    await lines()
    expect(historyAsks()).toEqual([{ adminUserId: MARIA.id }])
  })

  it('an account in the address that is not in the list still shows, by its short id', async () => {
    changeAddress({ query: { adminUserId: 'cmgone999xyz' } })
    show()
    await lines()
    await waitFor(() => expect(asked.some((ask) => ask.path === ADMINS)).toBe(true))
    await settle()
    expect(picker()).toHaveTextContent(/^999xyz$/)
    expect((await openPicker()).map((o) => o.textContent)).toEqual(['Everyone', '999xyz', MARIA.label, NIKOS.label])
  })

  it('a filter given twice in the address counts once', async () => {
    changeAddress({ query: { from: ['2026-12-05', '2026-12-09'], adminUserId: '' } })
    show()
    await lines()
    expect(historyAsks()).toEqual([{ from: '2026-12-05' }])
  })

  it('a day typed key by key asks the server only once its year is whole, and the box keeps what is typed', async () => {
    show()
    await lines()
    const box = day('From')
    fireEvent.focus(box)
    // What Chrome reports while 2026 is typed into the year.
    for (const typed of ['0002-12-05', '0020-12-05', '0202-12-05']) {
      fireEvent.change(box, { target: { value: typed } })
      await settle()
      expect(box).toHaveValue(typed)
      expect(historyAsks()).toEqual([{}])
      expect(mockReplace).not.toHaveBeenCalled()
      expect(screen.queryByRole('alert')).toBeNull()
    }
    fireEvent.change(box, { target: { value: '2026-12-05' } })
    await settle()
    expect(historyAsks()).toEqual([{}, { from: '2026-12-05' }])
    expect(mockAddress.query).toEqual({ from: '2026-12-05' })
  })

  it('a year left half typed goes back to the day the list is filtered by', async () => {
    changeAddress({ query: { from: '2026-12-01' } })
    show()
    await lines()
    fireEvent.change(day('From'), { target: { value: '0020-12-01' } })
    expect(day('From')).toHaveValue('0020-12-01')
    fireEvent.blur(day('From'))
    expect(day('From')).toHaveValue('2026-12-01')
    await settle()
    expect(historyAsks()).toEqual([{ from: '2026-12-01' }])
  })

  it.each([
    ['a day that does not exist', { from: '2026-02-30' }, en.history.badDay, el.history.badDay],
    ['a last day that is no day', { to: 'yesterday' }, en.history.badDay, el.history.badDay],
    ['a first day after the last', { from: '2026-12-10', to: '2026-12-09' }, en.history.badOrder, el.history.badOrder],
  ])('%s is said in words and the server is asked nothing', async (_, query, english, greek) => {
    changeAddress({ query })
    const first = show()
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(english)
    first.unmount()
    show('el')
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(greek)
    expect(historyAsks()).toEqual([])
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('putting the days right asks at once; the same day twice is one whole day, not a mistake', async () => {
    changeAddress({ query: { from: '2026-12-10', to: '2026-12-09' } })
    show()
    await settle()
    fireEvent.change(day('To'), { target: { value: '2026-12-10' } })
    await lines()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(historyAsks()).toEqual([{ from: '2026-12-10', to: '2026-12-10' }])
  })
})

describe('Newer and Older (AC-10)', () => {
  // Three pages; a page's cursor is what the page before it answered.
  const PAGES: Record<string, unknown> = {
    '': page([event({ id: 'a', orderReference: 'NEWEST' })], '2026-12-23T10:00:00.000Z_a'),
    '2026-12-23T10:00:00.000Z_a': page([event({ id: 'b', orderReference: 'MIDDLE' })], '2026-12-22T10:00:00.000Z_b'),
    '2026-12-22T10:00:00.000Z_b': page([event({ id: 'c', orderReference: 'OLDEST' })], null),
  }
  const [FIRST, SECOND] = Object.keys(PAGES).slice(1) as [string, string]
  const shown = () => screen.queryAllByRole('link').map((link) => link.textContent?.split(' ')[0])

  beforeEach(() => {
    answers[HISTORY] = (query) => PAGES[query.get('cursor') ?? '']
  })

  it('walk to the last page and back, each page asked for by the cursor the server gave', async () => {
    show()
    await lines()
    // aria-disabled and not disabled: the keyboard keeps its place on the button.
    expect(button('Newer')).toHaveAttribute('aria-disabled', 'true')
    expect(button('Newer')).toBeEnabled()
    expect(button('Older')).toHaveAttribute('aria-disabled', 'false')
    await press('Newer')
    expect(shown()).toEqual(['NEWEST'])
    expect(historyAsks()).toEqual([{}])

    await press('Older')
    expect(shown()).toEqual(['MIDDLE'])
    expect(button('Newer')).toHaveAttribute('aria-disabled', 'false')
    await press('Older')
    expect(shown()).toEqual(['OLDEST'])
    expect(historyAsks()).toEqual([{}, { cursor: FIRST }, { cursor: SECOND }])

    // The last page: Older does nothing.
    expect(button('Older')).toHaveAttribute('aria-disabled', 'true')
    await press('Older')
    expect(shown()).toEqual(['OLDEST'])
    expect(historyAsks()).toHaveLength(3)

    await press('Newer')
    expect(shown()).toEqual(['MIDDLE'])
    await press('Newer')
    expect(shown()).toEqual(['NEWEST'])
    expect(button('Newer')).toHaveAttribute('aria-disabled', 'true')
  })

  it('the place in the list stays out of the address, so a reload starts at the newest page', async () => {
    const first = show()
    await lines()
    await press('Older')
    expect(mockReplace).not.toHaveBeenCalled()
    first.unmount()
    show()
    await lines()
    expect(shown()).toEqual(['NEWEST'])
    expect(historyAsks().at(-1)).toEqual({})
  })

  it('keeps the filters while paging, and another filter starts at its newest page', async () => {
    changeAddress({ query: { adminUserId: MARIA.id } })
    show()
    await lines()
    await press('Older')
    expect(historyAsks().at(-1)).toEqual({ adminUserId: MARIA.id, cursor: FIRST })
    await choose(NIKOS.label)
    expect(historyAsks().at(-1)).toEqual({ adminUserId: NIKOS.id })
    expect(shown()).toEqual(['NEWEST'])
    expect(button('Newer')).toHaveAttribute('aria-disabled', 'true')
    await press('Older')
    fireEvent.change(day('From'), { target: { value: '2026-12-01' } })
    await settle()
    expect(historyAsks().at(-1)).toEqual({ adminUserId: NIKOS.id, from: '2026-12-01' })
  })

  it('never leaves the page before under a page still loading', async () => {
    show()
    await lines()
    let send = (_: unknown) => {}
    answers[HISTORY] = () => new Promise((resolve) => (send = resolve))
    await press('Older')
    expect(shown()).toEqual([])
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    send(PAGES[FIRST])
    await lines()
    expect(shown()).toEqual(['MIDDLE'])
  })

  it('a second press on Older while the page loads does not count, so one Newer goes back', async () => {
    show()
    await lines()
    let send = (_: unknown) => {}
    answers[HISTORY] = (query) => (query.get('cursor') ? new Promise((resolve) => (send = resolve)) : PAGES[''])
    await press('Older')
    expect(button('Older')).toHaveAttribute('aria-disabled', 'true')
    await press('Older')
    send(PAGES[FIRST])
    await lines()
    expect(shown()).toEqual(['MIDDLE'])
    await press('Newer')
    expect(shown()).toEqual(['NEWEST'])
  })

  it('an older page that fails still lets the reader go back', async () => {
    show()
    await lines()
    answers[HISTORY] = (query) => (query.get('cursor') ? new Refusal(500) : PAGES[''])
    await press('Older')
    expect(await screen.findByRole('alert')).toHaveTextContent(en.history.loadFailed)
    await press('Newer')
    expect(shown()).toEqual(['NEWEST'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('one page needs no buttons', async () => {
    answers[HISTORY] = () => page([event()])
    show()
    await lines()
    expect(screen.queryByRole('button', { name: 'Older' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Newer' })).toBeNull()
  })
})

describe('loading, empty and failed', () => {
  it('says it is loading, and nothing else, until the answer lands', async () => {
    answers[HISTORY] = () => new Promise(() => {})
    show()
    await settle()
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByText(en.history.empty)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it.each([
    ['en', en.history.empty],
    ['el', el.history.empty],
  ] as const)('with no act at all says so (%s), with nothing to clear', async (language, words) => {
    answers[HISTORY] = () => page([])
    show(language)
    expect(await screen.findByText(words)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('with a filter on says that nothing matches, and Clear filters brings everything back', async () => {
    answers[HISTORY] = (query) => (Array.from(query.keys()).length ? page([]) : page([event()]))
    changeAddress({ query: { adminUserId: MARIA.id, from: '2026-12-01', to: '2026-12-02' } })
    show()
    expect(await screen.findByText('Nothing matches')).toBeInTheDocument()
    expect(screen.queryByText(en.history.empty)).toBeNull()
    await press('Clear filters')
    expect(await lines()).toHaveLength(1)
    expect(mockAddress.query).toEqual({})
    expect(historyAsks().at(-1)).toEqual({})
    expect(picker()).toHaveTextContent(/^Everyone$/)
    expect([day('From').value, day('To').value]).toEqual(['', ''])
  })

  it.each([
    ['en', en.history.loadFailed, 'Try again'],
    ['el', el.history.loadFailed, 'Δοκιμάστε ξανά'],
  ] as const)('a failed load is never said as "none", and can be tried again (%s)', async (language, words, again) => {
    answers[HISTORY] = failing
    show(language)
    expect(await screen.findByRole('alert')).toHaveTextContent(words)
    expect(screen.queryByText(language === 'en' ? en.history.empty : el.history.empty)).toBeNull()
    answers[HISTORY] = () => page([event()])
    await press(again)
    expect(await lines()).toHaveLength(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['en', en.history.adminsFailed],
    ['el', el.history.adminsFailed],
  ] as const)('a failed list of admins is said, and the history still shows (%s)', async (language, words) => {
    answers[ADMINS] = failing
    show(language)
    expect(await screen.findByText(words)).toHaveAttribute('role', 'alert')
    expect(await lines()).toHaveLength(1)
  })

  it('a new visit asks again, for other admins\' acts since', async () => {
    const first = show()
    await lines()
    first.unmount()
    answers[HISTORY] = () => page([event({ id: 'new' }), event()])
    show('en', first.store)
    await waitFor(async () => expect(await lines()).toHaveLength(2))
    expect(historyAsks()).toEqual([{}, {}])
  })
})

describe('a line (AC-7, AC-8, AC-10)', () => {
  const only = async (over: Record<string, unknown>, language: 'en' | 'el' = 'en') => {
    answers[HISTORY] = () => page([event(over)])
    show(language)
    const [row] = await lines()
    await settle()
    return row as HTMLElement
  }

  it('shows when it was recorded in Athens time, the admin, the act, the sentence and the order', async () => {
    // Recorded after midnight in Athens; it happened the day before.
    const row = await only({ createdAt: '2026-12-23T22:30:00.000Z', occurredAt: '2026-12-23T20:00:00.000Z' })
    const cells = within(row).getAllByRole('cell')
    expect(cells).toHaveLength(4)
    expect(cells[0]).toHaveTextContent('24/12/2026, 00:30')
    expect(cells[1]).toHaveTextContent('Maria (maria@coop.test)')
    expect(cells[2]).toHaveTextContent('Canceled')
    expect(cells[2]).toHaveTextContent('order canceled by admin (cancelled by: the co-op)')
    expect(cells[3]).toHaveTextContent('ORD-77 · abc123')
    expect(cells[3]).toHaveTextContent('Souvlaki Bar')
    expect(screen.getAllByRole('columnheader').map((head) => head.textContent)).toEqual(['Recorded', 'Admin', 'What', 'Order'])
  })

  it('counts summer time too', async () => {
    expect(await only({ createdAt: '2026-07-01T21:30:00.000Z' })).toHaveTextContent('02/07/2026, 00:30')
  })

  it('keeps the server\'s order, newest first', async () => {
    answers[HISTORY] = () =>
      page([
        event({ id: '3', orderReference: 'THIRD', createdAt: '2026-12-23T10:00:00.000Z' }),
        event({ id: '2', orderReference: 'SECOND', createdAt: '2026-12-22T10:00:00.000Z', adminLabel: NIKOS.label }),
        event({ id: '1', orderReference: 'FIRST', createdAt: '2026-12-21T10:00:00.000Z' }),
      ])
    show()
    await lines()
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['THIRD · abc123', 'SECOND · abc123', 'FIRST · abc123'])
  })

  it.each([
    ['en', null, 'Admin'],
    ['en', undefined, 'Admin'],
    ['el', null, 'Διαχειριστής'],
  ] as const)('an older act with no known name reads as before (%s, %s)', async (language, adminLabel, words) => {
    const row = await only({ adminLabel }, language)
    // Not the hidden words a phone shows before each value.
    expect(within(row).getByText(words, { ignore: '[aria-hidden]' })).toBeInTheDocument()
    expect(row.textContent).not.toMatch(/null|undefined/)
  })

  it('opens the delivery; the short id stands beside the reference, and alone without one', async () => {
    const link = within(await only({})).getByRole('link', { name: 'ORD-77 · abc123' })
    expect(link).toHaveAttribute('href', '/deliveries/cmdelivery0abc123')
  })

  it('with no reference names the order by the short id', async () => {
    const row = await only({ orderReference: null })
    expect(within(row).getByRole('link')).toHaveAttribute('href', '/deliveries/cmdelivery0abc123')
    expect(within(row).getByRole('link')).toHaveTextContent(/^abc123$/)
  })

  it.each([
    ['en', 'Did not take effect'],
    ['el', 'Δεν εφαρμόστηκε'],
  ] as const)('marks an act that failed, and only that one (%s)', async (language, words) => {
    answers[HISTORY] = () => page([event({ id: 'failed', transitionSuccessful: false }), event({ id: 'fine' })])
    show(language)
    const [failed, fine] = await lines()
    expect(within(failed as HTMLElement).getByText(words)).toBeInTheDocument()
    expect(within(fine as HTMLElement).queryByText(words)).toBeNull()
  })

  it('names riders, the admin, the restaurant and the pay policy instead of ids and codes', async () => {
    answers[HISTORY] = () =>
      page([
        event({ id: '1', type: 'OFFERED', messageCode: 'ADMIN_OFFERED', messageParams: { courierId: 'cour-ana' } }),
        event({ id: '2', type: 'ADMIN_NOTE', messageCode: 'SPLIT_REFUSED', messageParams: { adminId: MARIA.id, splitId: 's-1' } }),
        event({
          id: '3',
          messageCode: 'CANCELED_BY_PARTNER',
          messageParams: { deliveryId: 'd9', partnerId: 'part-1', cancelledBy: 'RESTAURANT' },
        }),
        event({
          id: '4',
          type: 'REASSIGNED',
          messageCode: 'REASSIGNED',
          messageParams: {
            droppedCourierId: 'cour-ana',
            newCourierId: 'cour-unknown',
            policy: 'FULL_COMPENSATION',
            amount: 350,
            currency: 'EUR',
            awardId: 'aw-1',
          },
        }),
      ])
    show()
    expect(await screen.findByText('Admin offered delivery to courier Ana Papadopoulou')).toBeInTheDocument()
    expect(await screen.findByText(`Admin ${MARIA.label} refused split s-1: it fits one box`)).toBeInTheDocument()
    expect(screen.getByText('Delivery d9 was canceled by partner Souvlaki Bar (cancelled by: the restaurant)')).toBeInTheDocument()
    // A rider nobody can name stays as stored.
    expect(screen.getByText(/from courier Ana Papadopoulou to courier cour-unknown; payout policy Full compensation/)).toBeInTheDocument()
    expect(asked.filter((ask) => ask.path === LABELS).map((ask) => ask.query)).toEqual([{ ids: MARIA.id }])
    expect(screen.getByRole('table').textContent).not.toMatch(/cour-ana|cmadminmaria01|part-1|FULL_COMPENSATION/)
  })

  it('never puts this order\'s restaurant on another restaurant\'s id', async () => {
    const row = await only({
      messageCode: 'CANCELED_BY_PARTNER',
      messageParams: { deliveryId: 'd9', partnerId: 'part-other', cancelledBy: 'RESTAURANT' },
    })
    expect(row).toHaveTextContent('canceled by partner part-other')
  })

  it('marks an older line kept only in English as English, and says so to a Greek reader', async () => {
    const row = await only({ message: 'Admin Maria accepted for the rider', messageCode: null, messageParams: null }, 'el')
    expect(within(row).getByText('Admin Maria accepted for the rider')).toHaveAttribute('lang', 'en')
    expect(row).toHaveTextContent('(καταγράφηκε στα αγγλικά)')
  })

  it('the same line needs no note for an English reader, and a line in the reader\'s language no mark', async () => {
    answers[HISTORY] = () =>
      page([event({ id: 'old', message: 'Old line', messageCode: null, messageParams: null }), event({ id: 'new' })])
    show()
    await lines()
    expect(screen.getByText('Old line')).toHaveAttribute('lang', 'en')
    expect(screen.queryByText(/recorded in English/)).toBeNull()
    expect(screen.getByText(/order canceled by admin/).closest('[lang]')).toBeNull()
  })

  it('an act with no sentence shows its name alone', async () => {
    const row = await only({ message: null, messageCode: null, messageParams: null })
    expect(within(row).getAllByRole('cell')[2]?.textContent?.replace(/^What/, '')).toBe('Canceled')
  })

  it('reads whole in Greek', async () => {
    answers[HISTORY] = () => page([event({ messageCode: 'ADMIN_OFFERED', messageParams: { courierId: 'cour-ana' } })], 'more')
    show('el')
    const [row] = await lines()
    expect(screen.getByRole('heading', { name: 'Ιστορικό ενεργειών' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Ιστορικό ενεργειών' })).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((head) => head.textContent)).toEqual([
      'Καταγράφηκε',
      'Διαχειριστής',
      'Ενέργεια',
      'Παραγγελία',
    ])
    expect(await screen.findByText('Ο διαχειριστής πρότεινε την παραγγελία στον διανομέα Ana Papadopoulou')).toBeInTheDocument()
    expect(row).toHaveTextContent('Ακυρώθηκε')
    expect(button('Νεότερα')).toBeInTheDocument()
    expect(button('Παλαιότερα')).toBeInTheDocument()
    expect(screen.getByLabelText('Από')).toBeInTheDocument()
    expect(screen.getByLabelText('Έως')).toBeInTheDocument()
    expect((await openPicker('Διαχειριστής'))[0]).toHaveTextContent(/^Όλοι$/)
  })
})

describe('no total and no count anywhere (AC-11)', () => {
  it.each(['en', 'el'] as const)('shows none, even if an answer carried one (%s)', async (language) => {
    const some = Array.from({ length: 7 }, (_, i) => event({ id: `e${i}` }))
    answers[HISTORY] = () => ({ ...page(some, 'more'), total: 4321, count: 4321, totals: { [MARIA.id]: 4321 } })
    answers[ADMINS] = () => ADMIN_LIST.map((admin) => ({ ...admin, count: 4321, total: 4321 }))
    const { container } = show(language)
    expect(await lines()).toHaveLength(7)
    await settle()
    expect(container.textContent).not.toContain('4321')
    // Outside the lines themselves the page writes no number at all.
    const around = container.cloneNode(true) as HTMLElement
    around.querySelector('table')?.remove()
    expect(around.textContent).not.toMatch(/\d/)
    const options = await openPicker(language === 'en' ? 'Admin' : 'Διαχειριστής')
    expect(options.slice(1).map((option) => option.textContent)).toEqual([MARIA.label, NIKOS.label])
  })

  it('no sentence of the page has a place for a number, in either language', () => {
    const texts = [...Object.values(en.history), ...Object.values(el.history)]
    expect(texts.length).toBeGreaterThan(20)
    // A name has a place (spec 0108's "{{name}} (closed)" in the picker); nothing else may.
    const counted = texts.map((text) => text.replace('{{name}}', ''))
    expect(counted.filter((text) => /\{\{|\btotals?\b|\bcounts?\b|σύνολο|συνολικ|πλήθος/i.test(text))).toEqual([])
  })
})

// Row 397: the order column and the sentences.
describe('History names orders by number and short code (row 397)', () => {
  it.each(['en', 'el'] as const)('%s', async (language) => {
    answers[HISTORY] = () =>
      page([
        event({
          type: 'ACCEPTED',
          messageCode: 'ACCEPTED_TOGETHER',
          messageParams: { courierId: 'cour-ana', deliveryId: LEG_ID, otherDeliveryId: BARE_ID },
          deliveryId: LEG_ID,
          orderReference: SPLIT_REFERENCE,
        }),
        event({ id: 'ev-2', deliveryId: BARE_ID, orderReference: QUOTE_ID }),
      ])
    show(language)
    const [split, portal] = (await lines()) as [HTMLElement, HTMLElement]
    await waitFor(() => expect(split).toHaveTextContent('Ana Papadopoulou'))
    expect(split).toHaveTextContent(
      createI18n(language).t('server.event.ACCEPTED_TOGETHER', {
        courierId: 'Ana Papadopoulou',
        deliveryId: 'nxykvk',
        otherDeliveryId: 'q2w3er',
      }),
    )
    expect(within(split).getByRole('link', { name: 'T358-B · nxykvk' })).toBeInTheDocument()
    expect(within(portal).getByRole('link', { name: 'q2w3er' })).toHaveAttribute('href', `/deliveries/${BARE_ID}`)
    expectNoMachineId()
  })

  it('an old line without a code is shown as stored', async () => {
    const stored = `Delivery was created delivery ${LEG_ID}`
    answers[HISTORY] = () => page([event({ messageCode: null, messageParams: null, message: stored })])
    show()
    const [line] = await lines()
    expect(line).toHaveTextContent(stored)
  })
})

// Row 390: the History page words a past line's policy by the name its code has now.
describe('the pay policy by its saved name (row 390)', () => {
  it.each([
    ['en', 'Old rain'],
    ['el', 'Παλιά βροχή'],
  ] as const)('in %s, also for a policy that left the menu', async (language, name) => {
    answers['/api/admin/v1/config/dispatch-settings'] = () => ({
      reassignmentPayoutPolicies: { FULL_COMPENSATION: 100 },
      reassignmentPayoutPolicyNames: { OLD_RAIN: { el: 'Παλιά βροχή', en: 'Old rain' } },
    })
    answers[HISTORY] = () =>
      page([
        event({
          type: 'REASSIGNED',
          messageCode: 'REASSIGNED',
          messageParams: {
            droppedCourierId: 'cour-ana',
            newCourierId: 'cour-unknown',
            policy: 'OLD_RAIN',
            amount: 350,
            currency: 'EUR',
            awardId: 'aw-1',
          },
        }),
      ])
    show(language)
    expect(await screen.findByText(new RegExp(` ${name} `))).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('OLD_RAIN')
  })
})
