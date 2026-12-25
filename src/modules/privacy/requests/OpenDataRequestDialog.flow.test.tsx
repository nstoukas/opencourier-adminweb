// Spec 0078 (AC-13) on the real store, the real RTK slice and the real SDK: only the network, the router and the two
// pickers' lists are replaced. It pins what reaches the server when an admin opens a request: the kind, who it is
// about, the day it arrived, and only the one field for that kind of person.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { OpenDataRequestButton } from './OpenDataRequestDialog'

const mockFetch = jest.fn()
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../../api').prepareAdminSdk as jest.Mock

const mockUseGetAllCouriersQuery = jest.fn()
jest.mock('../../../api/couriersApi', () => ({
  ...jest.requireActual('../../../api/couriersApi'),
  useGetAllCouriersQuery: (arg: unknown, opts: unknown) => mockUseGetAllCouriersQuery(arg, opts),
}))
const mockUseGetPartnersQuery = jest.fn()
jest.mock('../../../api/partnersApi', () => ({
  ...jest.requireActual('../../../api/partnersApi'),
  useGetPartnersQuery: (arg: unknown, opts: unknown) => mockUseGetPartnersQuery(arg, opts),
}))

const mockPush = jest.fn()
jest.mock('next/router', () => ({ useRouter: () => ({ push: mockPush }) }))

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

// The backend's refusal, as its exception filter sends it.
const refusal = (statusCode: number, code: string, message: string) =>
  reply(statusCode, { error: true, result: { code, message, statusCode } })

const created = {
  id: 'dr-new',
  kind: 'ERASURE',
  subjectKind: 'CUSTOMER',
  phone: '+306912345678',
  courierId: null,
  partnerId: null,
  subjectName: null,
  receivedAt: '2026-12-17T22:00:00.000Z',
  dueAt: '2027-01-18T21:59:59.999Z',
  identityConfirmedAt: null,
  status: 'OPEN',
  outcome: null,
  refusalReason: null,
  closedAt: null,
  closedBy: null,
  createdAt: '2026-12-17T23:30:00.000Z',
}

// 23:30 UTC on 17 December is already 18 December in Athens: the form's day is the co-op's, not UTC's.
const NOW = new Date('2026-12-17T23:30:00.000Z')
const ATHENS_TODAY = '2026-12-18'

function renderButton(language: 'en' | 'el' = 'en') {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockFetch })
  )
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <OpenDataRequestButton />
      </I18nextProvider>
    </Provider>
  )
}

const posts = () => mockFetch.mock.calls.filter(([, init]) => init.method === 'POST')
const bodyOf = (call: [string, RequestInit]) => JSON.parse(call[1].body as string)

describe('opening a data request (spec 0078, AC-13)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    // Only the clock is fixed: the store's own timers keep running.
    jest.useFakeTimers({
      now: NOW,
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    })
    mockUseGetAllCouriersQuery.mockReturnValue({
      data: [
        { id: 'c-1', firstName: 'Nikos', lastName: 'Rider', deactivatedAt: null },
        { id: 'c-2', firstName: 'Maria', lastName: 'Papa', deactivatedAt: '2026-10-01T00:00:00.000Z' },
      ],
    })
    mockUseGetPartnersQuery.mockReturnValue({ data: { data: [{ id: 'p-1', name: 'Volos Kitchen' }] } })
    mockFetch.mockResolvedValue(reply(201, created))
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  const openDialog = () => {
    fireEvent.click(screen.getByRole('button', { name: 'New Request' }))
    return screen.getByRole('dialog')
  }
  const submit = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Open Request' }))

  it('the day it arrived is Athens today by default, and no later day can be picked', () => {
    renderButton()
    const dialog = openDialog()
    const day = within(dialog).getByLabelText('Day it arrived')
    expect(day).toHaveValue(ATHENS_TODAY)
    expect(day).toHaveAttribute('max', ATHENS_TODAY)
  })

  it('a customer request sends the phone and no rider or restaurant id, then goes to the new request', async () => {
    renderButton()
    const dialog = openDialog()
    fireEvent.change(within(dialog).getByLabelText('What they ask'), { target: { value: 'ERASURE' } })
    fireEvent.change(within(dialog).getByLabelText('Their phone number'), { target: { value: '691 234 5678' } })
    submit(dialog)

    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1))
    expect(posts()).toHaveLength(1)
    const [url, init] = posts()[0]
    expect(url).toBe('http://api.test/api/admin/v1/data-requests')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer admin-token')
    expect(bodyOf(posts()[0])).toEqual({
      kind: 'ERASURE',
      subjectKind: 'CUSTOMER',
      receivedDay: ATHENS_TODAY,
      phone: '691 234 5678',
    })
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/data-requests/[requestId]', query: { requestId: 'dr-new' } })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a rider request sends only the rider, lists riders who left as "(left)", and asks for riders only then', async () => {
    renderButton()
    const dialog = openDialog()
    expect(mockUseGetAllCouriersQuery).toHaveBeenLastCalledWith(undefined, { skip: true })
    fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: 'RIDER' } })
    expect(mockUseGetAllCouriersQuery).toHaveBeenLastCalledWith(undefined, { skip: false })
    expect(within(dialog).queryByLabelText('Their phone number')).toBeNull()

    const rider = within(dialog).getByLabelText('Rider')
    expect(within(rider).getByRole('option', { name: 'Nikos Rider' })).toBeInTheDocument()
    expect(within(rider).getByRole('option', { name: 'Maria Papa (left)' })).toBeInTheDocument()
    fireEvent.change(rider, { target: { value: 'c-2' } })
    fireEvent.change(within(dialog).getByLabelText('Day it arrived'), { target: { value: '2026-12-10' } })
    submit(dialog)

    await waitFor(() => expect(mockPush).toHaveBeenCalled())
    expect(bodyOf(posts()[0])).toEqual({
      kind: 'ACCESS',
      subjectKind: 'RIDER',
      receivedDay: '2026-12-10',
      courierId: 'c-2',
    })
  })

  it('in Greek a rider who left reads "(αποχώρησε)"', () => {
    renderButton('el')
    fireEvent.click(screen.getByRole('button', { name: 'Νέο Αίτημα' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Ποιον αφορά'), { target: { value: 'RIDER' } })
    expect(within(dialog).getByRole('option', { name: 'Maria Papa (αποχώρησε)' })).toBeInTheDocument()
  })

  it('a restaurant request sends only the restaurant, even after a phone was typed', async () => {
    renderButton()
    const dialog = openDialog()
    fireEvent.change(within(dialog).getByLabelText('Their phone number'), { target: { value: '6912345678' } })
    fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: 'RESTAURANT' } })
    fireEvent.change(within(dialog).getByLabelText('Restaurant'), { target: { value: 'p-1' } })
    fireEvent.change(within(dialog).getByLabelText('What they ask'), { target: { value: 'OBJECTION' } })
    submit(dialog)

    await waitFor(() => expect(mockPush).toHaveBeenCalled())
    expect(bodyOf(posts()[0])).toEqual({
      kind: 'OBJECTION',
      subjectKind: 'RESTAURANT',
      receivedDay: ATHENS_TODAY,
      partnerId: 'p-1',
    })
  })

  // Row 408: two people with one name must not be mixed up, since an erase can't be undone.
  describe('people who share a name are told apart (row 408)', () => {
    // Real ids are 25 characters; the end is what the list shows.
    const id = (end: string) => `cmabcdefghijklmnopq${end}`
    const choose = (who: 'RIDER' | 'RESTAURANT') => {
      const dialog = openDialog()
      fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: who } })
      const picker = within(dialog).getByLabelText(who === 'RIDER' ? 'Rider' : 'Restaurant') as HTMLSelectElement
      // The first option is the empty "choose" one.
      const lines = () => Array.from(picker.options).slice(1).map((option) => option.textContent ?? '')
      return { dialog, picker, lines }
    }
    const rider = (end: string, first: string, last: string, phoneNumber?: string | null, left = false) => ({
      id: id(end),
      firstName: first,
      lastName: last,
      phoneNumber,
      deactivatedAt: left ? '2026-10-01T00:00:00.000Z' : null,
    })

    it('riders: by phone and the end of the id; one whose name nobody shares stands alone', async () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          rider('aaa111', 'Nikos', 'Pappas', '+306900000001'),
          rider('bbb222', 'Nikos', 'Pappas', '+306900000002'),
          rider('ccc333', 'Maria', 'Papa', '+306900000003'),
        ],
      })
      renderButton()
      const { dialog, picker, lines } = choose('RIDER')
      const [first = '', second = '', alone] = lines()

      expect(first).toContain('Nikos Pappas')
      expect(first).toContain('+306900000001')
      expect(first).toContain('aaa111')
      expect(second).toContain('Nikos Pappas')
      expect(second).toContain('+306900000002')
      expect(second).toContain('bbb222')
      expect(alone).toBe('Maria Papa')

      // The id sent is the one picked, by the words the admin reads.
      fireEvent.change(picker, { target: { value: (within(picker).getByText(second) as HTMLOptionElement).value } })
      submit(dialog)
      await waitFor(() => expect(posts()).toHaveLength(1))
      expect(bodyOf(posts()[0])).toMatchObject({ subjectKind: 'RIDER', courierId: id('bbb222') })
    })

    it('riders who share the phone too still read differently', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          rider('aaa111', 'Nikos', 'Pappas', '+306900000001'),
          rider('bbb222', 'Nikos', 'Pappas', '+306900000001'),
        ],
      })
      renderButton()
      const { lines } = choose('RIDER')
      expect(new Set(lines()).size).toBe(2)
    })

    it.each([[null], [undefined], ['']])('without a phone (%j) there is no stray separator', (phone) => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [rider('aaa111', 'Nikos', 'Pappas', phone), rider('bbb222', 'Nikos', 'Pappas', '+306900000002')],
      })
      renderButton()
      expect(choose('RIDER').lines()[0]).toBe('Nikos Pappas · aaa111')
    })

    it('a name shared with a rider who left: both are told apart, and "(left)" stays', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          rider('aaa111', 'Nikos', 'Pappas', '+306900000001'),
          rider('bbb222', 'Nikos', 'Pappas', '+306900000002', true),
        ],
      })
      renderButton()
      const [stays = '', left = ''] = choose('RIDER').lines()
      expect(stays).toContain('aaa111')
      expect(stays).not.toContain('(left)')
      expect(left).toContain('+306900000002')
      expect(left).toContain('bbb222')
      expect(left).toMatch(/\(left\)$/)
    })

    // The same person can be typed in capitals or without accents. A capital Σ ends a word as ς, never σ.
    it.each([
      ['Greek capitals', ['Νίκος', 'Παππάς'], ['ΝΙΚΟΣ', 'ΠΑΠΠΑΣ']],
      ['Greek with no accents', ['Νίκος', 'Παππάς'], ['Νικος', 'Παππας']],
      ['only the surname in capitals', ['Νίκος', 'Παππάς'], ['Νίκος', 'ΠΑΠΠΑΣ']],
      ['Latin capitals', ['Nikos', 'Pappas'], ['NIKOS', 'PAPPAS']],
      ['a Latin accent', ['José', 'Pérez'], ['Jose', 'Perez']],
    ] as const)('riders whose names differ only by %s are told apart, each as it was written', (_label, one, two) => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          rider('aaa111', one[0], one[1], '+306900000001'),
          rider('bbb222', two[0], two[1], '+306900000002'),
        ],
      })
      renderButton()
      expect(choose('RIDER').lines()).toEqual([
        `${one[0]} ${one[1]} · +306900000001 · aaa111`,
        `${two[0]} ${two[1]} · +306900000002 · bbb222`,
      ])
    })

    it('restaurants whose names differ only by capitals and accents are told apart too', () => {
      mockUseGetPartnersQuery.mockReturnValue({
        data: {
          data: [
            { id: id('aaa111'), name: 'Ο Γλάρος', phoneNumber: '+302421000001' },
            { id: id('bbb222'), name: 'Ο ΓΛΑΡΟΣ', phoneNumber: '+302421000002' },
          ],
        },
      })
      renderButton()
      expect(choose('RESTAURANT').lines()).toEqual([
        'Ο Γλάρος · +302421000001 · aaa111',
        'Ο ΓΛΑΡΟΣ · +302421000002 · bbb222',
      ])
    })

    it('riders and restaurants whose names differ only in the spaces inside are told apart', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          rider('aaa111', 'Nikos ', 'Pappas', '+306900000001'),
          rider('bbb222', 'Nikos', 'Pappas', '+306900000002'),
        ],
      })
      mockUseGetPartnersQuery.mockReturnValue({
        data: {
          data: [
            { id: id('ccc333'), name: 'Volos  Kitchen', phoneNumber: '+302421000003' },
            { id: id('ddd444'), name: 'Volos Kitchen', phoneNumber: '+302421000004' },
          ],
        },
      })
      renderButton()
      const { dialog, lines } = choose('RIDER')
      expect(lines()).toEqual(['Nikos  Pappas · +306900000001 · aaa111', 'Nikos Pappas · +306900000002 · bbb222'])

      fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: 'RESTAURANT' } })
      const restaurants = Array.from((within(dialog).getByLabelText('Restaurant') as HTMLSelectElement).options)
      expect(restaurants.slice(1).map((option) => option.textContent)).toEqual([
        'Volos  Kitchen · +302421000003 · ccc333',
        'Volos Kitchen · +302421000004 · ddd444',
      ])
    })

    it('really different names stand alone, however close', () => {
      mockUseGetAllCouriersQuery.mockReturnValue({
        data: [
          rider('aaa111', 'Νίκος', 'Παππάς', '+306900000001'),
          rider('bbb222', 'ΝΙΚΟΣ', 'ΠΑΠΠΑ', '+306900000002'),
        ],
      })
      renderButton()
      expect(choose('RIDER').lines()).toEqual(['Νίκος Παππάς', 'ΝΙΚΟΣ ΠΑΠΠΑ'])
    })

    it('restaurants: the same, and the one picked is the one sent', async () => {
      mockUseGetPartnersQuery.mockReturnValue({
        data: {
          data: [
            { id: id('aaa111'), name: 'Taverna', phoneNumber: '+302421000001' },
            { id: id('bbb222'), name: 'Taverna', phoneNumber: '+302421000001' },
            { id: id('ccc333'), name: 'Taverna', phoneNumber: null },
            { id: id('ddd444'), name: 'Volos Kitchen', phoneNumber: '+302421000004' },
          ],
        },
      })
      renderButton()
      const { dialog, picker, lines } = choose('RESTAURANT')
      const [first = '', second = '', noPhone, alone] = lines()
      expect(first).toContain('Taverna')
      expect(first).toContain('+302421000001')
      expect(first).toContain('aaa111')
      expect(second).toContain('bbb222')
      expect(noPhone).toBe('Taverna · ccc333')
      expect(alone).toBe('Volos Kitchen')

      fireEvent.change(picker, { target: { value: (within(picker).getByText(second) as HTMLOptionElement).value } })
      submit(dialog)
      await waitFor(() => expect(posts()).toHaveLength(1))
      expect(bodyOf(posts()[0])).toMatchObject({ subjectKind: 'RESTAURANT', partnerId: id('bbb222') })
    })
  })

  it('the phone stops at 40 characters', () => {
    renderButton()
    const dialog = openDialog()
    expect(within(dialog).getByLabelText('Their phone number')).toHaveAttribute('maxLength', '40')
  })

  it('a rider list that failed to load says so', () => {
    mockUseGetAllCouriersQuery.mockReturnValue({ data: undefined, isError: true })
    renderButton()
    const dialog = openDialog()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: 'RIDER' } })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('The list could not be loaded. Close and try again.')
  })

  it('a restaurant list that failed to load says so, in Greek too', () => {
    mockUseGetPartnersQuery.mockReturnValue({ data: undefined, isError: true })
    renderButton('el')
    fireEvent.click(screen.getByRole('button', { name: 'Νέο Αίτημα' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Ποιον αφορά'), { target: { value: 'RESTAURANT' } })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Η λίστα δεν φορτώθηκε. Κλείστε και δοκιμάστε ξανά.')
  })

  it('lists that loaded show no such line', () => {
    renderButton()
    const dialog = openDialog()
    fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: 'RIDER' } })
    expect(within(dialog).queryByRole('alert')).toBeNull()
    fireEvent.change(within(dialog).getByLabelText('Who it is about'), { target: { value: 'RESTAURANT' } })
    expect(within(dialog).queryByRole('alert')).toBeNull()
  })

  it('cancelling gives focus back to New Request', async () => {
    renderButton()
    const dialog = openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'New Request' })).toHaveFocus())
  })

  it.each([
    ['en', 'Write the whole phone number. A number from another country needs its country code.'],
    ['el', 'Γράψτε ολόκληρο τον αριθμό τηλεφώνου. Ένας αριθμός άλλης χώρας χρειάζεται τον κωδικό της χώρας.'],
  ] as const)('%s: a refused phone shows the server’s sentence in the reader’s language, and stays open', async (language, words) => {
    mockFetch.mockResolvedValue(refusal(400, 'DATA_REQUEST_PHONE', 'Write the whole phone number. (server English)'))
    renderButton(language)
    fireEvent.click(screen.getByRole('button', { name: language === 'en' ? 'New Request' : 'Νέο Αίτημα' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: language === 'en' ? 'Open Request' : 'Άνοιγμα Αιτήματος' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(words)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(mockPush).not.toHaveBeenCalled()
  })
})
