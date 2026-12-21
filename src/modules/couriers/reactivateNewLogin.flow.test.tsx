// Row 297 (spec 0078, AC-18): a rider whose login was erased at their request is reactivated only with a new email, asked
// for in the Reactivate window. The real card, Redux store, courierAccountApi and hand edited SDK run here; only fetch is
// replaced, by a small server that answers in the shapes ResponseFormatMiddleware sends.
import React from 'react'
import { act as reactAct, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { Toaster, toast } from '@/admin-web-components'
import { CourierAdminDtoFromJSON } from '@/backend-admin-sdk'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { CourierAccountCard } from './CourierAccountCard'
import { CourierDetails } from './CourierDetails'

const mockFetch = jest.fn()

// Only prepareAdminSdk is replaced, so each call still goes through the real BackendAdminSdk and its error handling.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../api').prepareAdminSdk as jest.Mock
jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn() }) }))

type Language = 'en' | 'el'
const LANGUAGES: Language[] = ['en', 'el']
const LEFT_AT = '2026-12-01T09:00:00.000Z'

const WORDS = {
  en: {
    reactivate: 'Reactivate',
    deactivate: 'Deactivate',
    cancel: 'Cancel',
    reasonOptional: 'Reason (optional)',
    reason: 'Reason',
    emailBox: 'New login email',
    emailHelp: 'What they will sign in with.',
    keepsLogin: 'They keep their login and history',
    newLogin: 'Their login was erased when they asked for it',
    wrongEmail: 'Give a whole email address, like name@example.com.',
    needsEmail: "This rider's login was erased. Give a new email to reactivate the account.",
    taken: 'That email is already used by another account.',
    saveFailed: 'This could not be saved. Please try again.',
    done: "Nikos Pappas's account is active again.",
    loadFailed: 'Could not load the account.',
  },
  el: {
    reactivate: 'Επανενεργοποίηση',
    deactivate: 'Απενεργοποίηση',
    cancel: 'Άκυρο',
    reasonOptional: 'Αιτία (προαιρετικά)',
    reason: 'Αιτία',
    emailBox: 'Νέο email σύνδεσης',
    emailHelp: 'Με αυτό θα συνδέεται.',
    keepsLogin: 'Ο διανομέας κρατά τα στοιχεία σύνδεσης και το ιστορικό',
    newLogin: 'Τα στοιχεία σύνδεσης διαγράφηκαν όταν το ζήτησε',
    wrongEmail: 'Γράψτε ολόκληρη τη διεύθυνση email, π.χ. name@example.com.',
    needsEmail: 'Τα στοιχεία σύνδεσης του διανομέα διαγράφηκαν. Δώστε νέο email για να ενεργοποιηθεί ξανά ο λογαριασμός.',
    taken: 'Αυτό το email χρησιμοποιείται ήδη από άλλο λογαριασμό.',
    saveFailed: 'Δεν αποθηκεύτηκε. Δοκιμάστε ξανά.',
    done: 'Nikos Pappas: ο λογαριασμός είναι ξανά ενεργός.',
    loadFailed: 'Δεν φορτώθηκε ο λογαριασμός.',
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
// The message is never the translated sentence, so a test sees the code being translated, not the message echoed.
const refusal = (statusCode: number, code: string, message: string | string[]) =>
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

// The login email the server keeps for each rider; null once it was erased.
let emails: Record<string, string | null>
let deactivatedAt: string | null
// How the account request ends: answered, refused, or never (still loading).
let accountRead: 'answered' | 'failed' | 'pending'
let answerReactivate: (id: string, body: { email?: string }) => unknown
let writes: { route: string; body: unknown }[]

// The backend's rule (spec 0078, AC-18): no email on a rider whose login was erased is a 400; with a login it is ignored.
function reactivateAsTheServerDoes(id: string, body: { email?: string }) {
  if (!emails[id]) {
    if (!body.email) return refusal(400, 'ACCOUNT_NEEDS_EMAIL', 'server sentence')
    emails[id] = body.email.trim().toLowerCase()
  }
  return ok(riderJson(id, { deactivatedAt: null }))
}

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
  // The toast slot is shared by the whole module: empty it, so no earlier test's message is on screen.
  toast({ title: '' }).dismiss()
  emails = { 'r-1': null, 'r-2': 'maria@coop.gr' }
  deactivatedAt = LEFT_AT
  accountRead = 'answered'
  answerReactivate = reactivateAsTheServerDoes
  writes = []
  mockFetch.mockImplementation(async (url: string, init: RequestInit) => {
    const route = `${init.method} ${new URL(url).pathname}`
    const [, id = '', act] = /\/courier\/([^/]+)\/?(.*)$/.exec(new URL(url).pathname) ?? []
    if (init.method !== 'GET') {
      const body = JSON.parse(init.body as string)
      writes.push({ route, body })
      if (act === 'reactivate') return answerReactivate(id, body)
      if (act === 'deactivate') return ok(riderJson(id))
      throw new Error(`Unexpected request: ${route}`)
    }
    if (id && act === '') return ok(riderJson(id, id === 'r-2' ? { firstName: 'Maria', lastName: 'Rider' } : {}))
    if (act === 'account') {
      if (accountRead === 'pending') return new Promise(() => undefined)
      if (accountRead === 'failed') return refusal(500, 'ERROR', 'Internal server error')
      return ok({ email: emails[id], deactivatedAt, emergencyContactName: null, emergencyContactPhone: null })
    }
    if (act === 'account-changes') return ok([])
    // Orders, hours and statements: cards this row does not touch.
    return refusal(503, 'ERROR', 'not served in this test')
  })
})

function wrap(ui: React.ReactElement, language: Language) {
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

const button = (name: string) => screen.getByRole('button', { name })
const emailBox = (language: Language = 'en') => screen.getByLabelText(WORDS[language].emailBox) as HTMLInputElement
const noEmailBox = (language: Language = 'en') =>
  expect(screen.queryByLabelText(WORDS[language].emailBox)).toBeNull()
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const confirm = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }))

// The card of r-1 with its account answered, refused or still on its way, and the window open.
async function openWindow(language: Language = 'en') {
  const words = WORDS[language]
  const courier = CourierAdminDtoFromJSON(riderJson('r-1', { deactivatedAt }))
  wrap(<CourierAccountCard courier={courier} name="Nikos Pappas" />, language)
  if (accountRead === 'answered') {
    await waitFor(() => expect(button(language === 'en' ? 'Edit details' : 'Επεξεργασία στοιχείων')).toBeEnabled())
  }
  if (accountRead === 'failed') await screen.findByText(words.loadFailed)
  fireEvent.click(button(deactivatedAt ? words.reactivate : words.deactivate))
  return screen.getByRole('dialog')
}

describe('Reactivate for a rider whose login was erased (row 297, AC-18)', () => {
  it.each(LANGUAGES)(
    '%s: asks for a new email, says when it is missing or wrong before sending, then sends email and reason',
    async (language) => {
      const words = WORDS[language]
      const dialog = await openWindow(language)
      expect(dialog).toHaveTextContent(words.newLogin)
      expect(dialog).not.toHaveTextContent(words.keepsLogin)
      expect(emailBox(language)).toHaveValue('')
      expect(emailBox(language)).toHaveAccessibleDescription(words.emailHelp)
      expect(within(dialog).queryByRole('alert')).toBeNull()

      for (const wrong of ['', '  ', 'nikos', 'nikos@coop']) {
        fill(words.emailBox, wrong)
        confirm(words.reactivate)
        expect(within(dialog).getByRole('alert')).toHaveTextContent(words.wrongEmail)
      }
      expect(emailBox(language)).toHaveAttribute('aria-invalid', 'true')
      expect(emailBox(language)).toHaveAccessibleDescription(words.wrongEmail)
      expect(writes).toEqual([])

      fill(words.emailBox, '  Nikos.New@coop.gr ')
      fill(words.reasonOptional, ' Came back ')
      confirm(words.reactivate)

      expect(await screen.findByText(words.done)).toBeInTheDocument()
      expect(writes).toEqual([
        { route: 'POST /api/admin/v1/courier/r-1/reactivate', body: { email: 'Nikos.New@coop.gr', reason: 'Came back' } },
      ])
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
  )

  it.each(LANGUAGES)(
    '%s: a taken email marks the box, says so once as its description, keeps what was typed and hides the generic failure',
    async (language) => {
      const words = WORDS[language]
      answerReactivate = () => refusal(409, 'COURIER_EMAIL_TAKEN', 'server sentence')
      const dialog = await openWindow(language)
      fill(words.emailBox, 'maria@coop.gr')
      confirm(words.reactivate)

      const alerts = await within(dialog).findAllByRole('alert')
      expect(alerts).toHaveLength(1)
      expect(alerts[0]).toHaveTextContent(words.taken)
      expect(emailBox(language)).toHaveAttribute('aria-invalid', 'true')
      expect(emailBox(language)).toHaveAccessibleDescription(words.taken)
      expect(emailBox(language)).toHaveValue('maria@coop.gr')
      expect(dialog).not.toHaveTextContent(words.saveFailed)
      expect(document.body).not.toHaveTextContent('COURIER_EMAIL_TAKEN')
    }
  )

  it.each(LANGUAGES)(
    '%s: a server failure not about the address (500) does not mark the email box',
    async (language) => {
      const words = WORDS[language]
      answerReactivate = () => refusal(500, 'ERROR', 'Internal server error')
      const dialog = await openWindow(language)
      fill(words.emailBox, 'nikos.new@coop.gr')
      confirm(words.reactivate)

      const alerts = await within(dialog).findAllByRole('alert')
      expect(alerts).toHaveLength(1)
      expect(alerts[0]).toHaveTextContent('Internal server error')
      expect(emailBox(language)).toHaveAttribute('aria-invalid', 'false')
      expect(emailBox(language)).toHaveAccessibleDescription(words.emailHelp)
      expect(emailBox(language)).toHaveValue('nikos.new@coop.gr')
      expect(dialog).not.toHaveTextContent(words.wrongEmail)
    }
  )

  it.each(LANGUAGES)(
    '%s: after a taken email, sending a good email clears the mark and reactivates the rider',
    async (language) => {
      const words = WORDS[language]
      answerReactivate = () => refusal(409, 'COURIER_EMAIL_TAKEN', 'server sentence')
      const dialog = await openWindow(language)
      fill(words.emailBox, 'maria@coop.gr')
      confirm(words.reactivate)

      await within(dialog).findByRole('alert')
      expect(emailBox(language)).toHaveAttribute('aria-invalid', 'true')
      expect(emailBox(language)).toHaveAccessibleDescription(words.taken)

      // Hold the second answer briefly so we can verify the box mark clears before the dialog closes.
      let finishSecond: () => void = () => undefined
      const secondReply = new Promise<void>((resolve) => {
        finishSecond = resolve
      })
      answerReactivate = (id, body) => secondReply.then(() => reactivateAsTheServerDoes(id, body))

      fill(words.emailBox, 'nikos.new@coop.gr')
      confirm(words.reactivate)

      await waitFor(() => expect(writes).toHaveLength(2))
      expect(emailBox(language)).toHaveAttribute('aria-invalid', 'false')
      expect(emailBox(language)).toHaveAccessibleDescription(words.emailHelp)
      expect(within(dialog).queryByRole('alert')).toBeNull()

      reactAct(() => finishSecond())
      expect(await screen.findByText(words.done)).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(writes.map((write) => write.body)).toEqual([
        { email: 'maria@coop.gr' },
        { email: 'nikos.new@coop.gr' },
      ])
    }
  )

  it.each(LANGUAGES)(
    "%s: an address only the server's stricter check refuses reads as a wrong address, not as a failure",
    async (language) => {
      const words = WORDS[language]
      answerReactivate = () => refusal(400, 'ERROR', ['email must be an email'])
      const dialog = await openWindow(language)
      fill(words.emailBox, 'nikos@coop.g')
      confirm(words.reactivate)

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(words.wrongEmail)
      expect(emailBox(language)).toHaveValue('nikos@coop.g')
      expect(dialog).not.toHaveTextContent(words.saveFailed)
      expect(dialog).not.toHaveTextContent('email must be an email')
    }
  )

  it('opened again, the box is empty and its error is gone', async () => {
    const dialog = await openWindow()
    fill(WORDS.en.emailBox, 'half@typed')
    confirm(WORDS.en.reactivate)
    expect(within(dialog).getByRole('alert')).toBeInTheDocument()
    fireEvent.click(button(WORDS.en.cancel))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(button(WORDS.en.reactivate))
    expect(emailBox()).toHaveValue('')
    expect(emailBox()).toHaveAttribute('aria-invalid', 'false')
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull()
    expect(writes).toEqual([])
  })
})

describe('Reactivate when the page does not know the login is gone (row 297, AC-18)', () => {
  it.each([
    ['en' as const, 'pending' as const],
    ['el' as const, 'pending' as const],
    ['en' as const, 'failed' as const],
    ['el' as const, 'failed' as const],
  ])("%s, account %s: the server's answer brings the box into the open window, and the reason stays", async (language, read) => {
    const words = WORDS[language]
    accountRead = read
    const dialog = await openWindow(language)
    noEmailBox(language)
    expect(dialog).toHaveTextContent(words.keepsLogin)
    fill(words.reasonOptional, 'Came back')
    confirm(words.reactivate)

    expect(await within(dialog).findByLabelText(words.emailBox)).toHaveValue('')
    expect(within(dialog).getByRole('alert')).toHaveTextContent(words.needsEmail)
    expect(dialog).toHaveTextContent(words.newLogin)
    expect(dialog).not.toHaveTextContent(words.keepsLogin)
    expect(document.body).not.toHaveTextContent('ACCOUNT_NEEDS_EMAIL')

    fill(words.emailBox, 'nikos.new@coop.gr')
    confirm(words.reactivate)
    expect(await screen.findByText(words.done)).toBeInTheDocument()
    expect(writes.map((write) => write.body)).toEqual([
      { reason: 'Came back' },
      { reason: 'Came back', email: 'nikos.new@coop.gr' },
    ])
  })

  it('the box the server asked for is gone when the window is opened again', async () => {
    accountRead = 'failed'
    const dialog = await openWindow()
    confirm(WORDS.en.reactivate)
    await within(dialog).findByLabelText(WORDS.en.emailBox)
    fireEvent.click(button(WORDS.en.cancel))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(button(WORDS.en.reactivate))
    noEmailBox()
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull()
    expect(screen.getByRole('dialog')).toHaveTextContent(WORDS.en.keepsLogin)
  })
})

describe('Where no email is asked (row 297, AC-18)', () => {
  it.each(LANGUAGES)('%s: a rider who still has a login: no box, the old text, and no email sent', async (language) => {
    const words = WORDS[language]
    emails['r-1'] = 'nikos@coop.gr'
    const dialog = await openWindow(language)
    noEmailBox(language)
    expect(dialog).toHaveTextContent(words.keepsLogin)
    expect(dialog).not.toHaveTextContent(words.newLogin)
    confirm(words.reactivate)

    expect(await screen.findByText(words.done)).toBeInTheDocument()
    expect(writes.map((write) => write.body)).toEqual([{}])
  })

  it('a 400 in a window with no box is never blamed on an address', async () => {
    emails['r-1'] = 'nikos@coop.gr'
    answerReactivate = () => refusal(400, 'ERROR', ['reason must be shorter'])
    const dialog = await openWindow()
    confirm(WORDS.en.reactivate)
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(WORDS.en.saveFailed)
    expect(dialog).not.toHaveTextContent(WORDS.en.wrongEmail)
  })

  it.each(LANGUAGES)('%s: Deactivate never shows the box, even for a rider with no email', async (language) => {
    const words = WORDS[language]
    deactivatedAt = null
    await openWindow(language)
    noEmailBox(language)
    fill(words.reason, 'Left the co-op')
    confirm(words.deactivate)
    await waitFor(() =>
      expect(writes).toEqual([
        { route: 'POST /api/admin/v1/courier/r-1/deactivate', body: { reason: 'Left the co-op' } },
      ])
    )
  })

  it("one rider's erased login never decides for the next rider's page, while their account loads", async () => {
    // Maria still has her login, but her account never answers. Her page was opened before, so going back to it draws at
    // once, with no "Loading…" between the two riders to clear what Nikos's card knew.
    accountRead = 'pending'
    const { show } = wrap(<CourierDetails courierId="r-2" />, 'en')
    await screen.findByRole('heading', { level: 1, name: 'Maria Rider' })

    accountRead = 'answered'
    show(<CourierDetails courierId="r-1" />)
    await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
    await waitFor(() => expect(button('Edit details')).toBeEnabled())
    fireEvent.click(button(WORDS.en.reactivate))
    expect(emailBox()).toBeInTheDocument()
    fireEvent.click(button(WORDS.en.cancel))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    show(<CourierDetails courierId="r-2" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Maria Rider' })).toBeInTheDocument()
    fireEvent.click(button(WORDS.en.reactivate))
    noEmailBox()
    expect(screen.getByRole('dialog')).toHaveTextContent(WORDS.en.keepsLogin)
    confirm(WORDS.en.reactivate)
    await waitFor(() =>
      expect(writes).toEqual([{ route: 'POST /api/admin/v1/courier/r-2/reactivate', body: {} }])
    )
  })
})
