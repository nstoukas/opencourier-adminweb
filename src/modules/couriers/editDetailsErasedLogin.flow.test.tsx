// Row 301 (spec 0078, AC-18): Edit details for a rider who left and had their login erased hides the login email box and
// explains why; only Reactivate gives them a new email. The real page, card, Redux store, API slice and hand edited SDK
// run here; only fetch is replaced, by a small server that answers in the shapes ResponseFormatMiddleware sends.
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

// Only prepareAdminSdk is replaced, so every call still goes through the real BackendAdminSdk and its error handling.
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
    editDetails: 'Edit details',
    reactivate: 'Reactivate',
    save: 'Save',
    cancel: 'Cancel',
    firstName: 'First name',
    lastName: 'Last name',
    phone: 'Phone',
    email: 'Login email',
    emergencyName: 'Emergency contact name',
    emergencyPhone: 'Emergency contact phone',
    newEmail: 'New login email',
    loginErased: 'Their login was erased when they asked for it. Reactivate asks for a new email.',
    emailNote: 'A new login email signs the rider out on every phone. Their old address is told about the change.',
    emailProblem: 'Not a valid email address.',
    needsEmail: "This rider's login was erased. Give a new email to reactivate the account.",
    editSaved: 'Details saved.',
    editFailed: 'The details could not be saved. Please try again.',
    reactivated: "Nikos Pappas's account is active again.",
  },
  el: {
    editDetails: 'Επεξεργασία στοιχείων',
    reactivate: 'Επανενεργοποίηση',
    save: 'Αποθήκευση',
    cancel: 'Άκυρο',
    firstName: 'Όνομα',
    lastName: 'Επώνυμο',
    phone: 'Τηλέφωνο',
    email: 'Email σύνδεσης',
    emergencyName: 'Όνομα επαφής έκτακτης ανάγκης',
    emergencyPhone: 'Τηλέφωνο επαφής έκτακτης ανάγκης',
    newEmail: 'Νέο email σύνδεσης',
    loginErased: 'Τα στοιχεία σύνδεσης διαγράφηκαν όταν το ζήτησε. Η επανενεργοποίηση ζητά νέο email.',
    emailNote:
      'Ένα νέο email σύνδεσης αποσυνδέει τον διανομέα από κάθε τηλέφωνο. Η παλιά διεύθυνση ενημερώνεται για την αλλαγή.',
    emailProblem: 'Μη έγκυρη διεύθυνση email.',
    needsEmail: 'Τα στοιχεία σύνδεσης του διανομέα διαγράφηκαν. Δώστε νέο email για να ενεργοποιηθεί ξανά ο λογαριασμός.',
    editSaved: 'Τα στοιχεία αποθηκεύτηκαν.',
    editFailed: 'Τα στοιχεία δεν αποθηκεύτηκαν. Δοκιμάστε ξανά.',
    reactivated: 'Nikos Pappas: ο λογαριασμός είναι ξανά ενεργός.',
  },
} as const

// Minimal fetch Response shape read by the hand edited SDK.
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
// The message is deliberately not the translated sentence, so tests prove the code is translated rather than echoed.
const refusal = (statusCode: number, code: string, message: string) =>
  reply(statusCode, { error: true, result: [{ code, message, statusCode }] })

const riderJson = (overrides: Record<string, unknown> = {}) => ({
  id: 'r-1',
  firstName: 'Nikos',
  lastName: 'Pappas',
  phoneNumber: '+306912345678',
  status: 'OFFLINE',
  deliverySetting: 'MANUAL',
  userId: 'u-r-1',
  createdAt: '2019-07-15T10:00:00.000Z',
  deactivatedAt: LEFT_AT as string | null,
  personalErasedAt: null as string | null,
  ...overrides,
})

const accountJson = (overrides: Record<string, unknown> = {}) => ({
  email: null as string | null,
  deactivatedAt: LEFT_AT as string | null,
  emergencyContactName: null as string | null,
  emergencyContactPhone: null as string | null,
  ...overrides,
})

let riderState: ReturnType<typeof riderJson>
let accountState: ReturnType<typeof accountJson>
let answerPatch: (body: Record<string, unknown>) => unknown
let writes: { method: string; path: string; body: Record<string, unknown> }[]
let gets: string[]

function patchAsServerDoes(body: Record<string, unknown>) {
  riderState = {
    ...riderState,
    firstName: (body.firstName as string | undefined) ?? riderState.firstName,
    lastName: (body.lastName as string | undefined) ?? riderState.lastName,
    phoneNumber: (body.phoneNumber as string | undefined) ?? riderState.phoneNumber,
  }
  if (typeof body.email === 'string') {
    accountState = { ...accountState, email: body.email.trim().toLowerCase() }
  }
  if ('emergencyContactName' in body) {
    accountState = { ...accountState, emergencyContactName: (body.emergencyContactName as string) || null }
  }
  if ('emergencyContactPhone' in body) {
    accountState = { ...accountState, emergencyContactPhone: (body.emergencyContactPhone as string) || null }
  }
  return ok(riderState)
}

function reactivateAsServerDoes(body: Record<string, unknown>) {
  if (!accountState.email) {
    if (!body.email) return refusal(400, 'ACCOUNT_NEEDS_EMAIL', 'server sentence')
    accountState = { ...accountState, email: String(body.email).trim().toLowerCase() }
  }
  riderState = { ...riderState, deactivatedAt: null }
  accountState = { ...accountState, deactivatedAt: null }
  return ok(riderState)
}

// jsdom has no global Response, and the SDK creates one while unwrapping `result`.
const globals = globalThis as unknown as { Response: unknown }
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
  // The toast slot is shared across tests; clear any leftover toast before each test starts.
  toast({ title: '' }).dismiss()
  riderState = riderJson()
  accountState = accountJson()
  answerPatch = patchAsServerDoes
  writes = []
  gets = []

  mockFetch.mockImplementation((url: string, init: RequestInit) => {
    const method = (init.method ?? 'GET').toUpperCase()
    const path = new URL(url).pathname
    const [, id = '', act = ''] = /\/courier\/([^/]+)\/?(.*)$/.exec(path) ?? []

    if (method === 'GET') {
      gets.push(path)
      if (id === 'r-1' && act === '') return Promise.resolve(ok(riderState))
      if (id === 'r-1' && act === 'account') return Promise.resolve(ok(accountState))
      if (id === 'r-1' && act === 'account-changes') return Promise.resolve(ok([]))
      // Deliveries, time worked and statements are unrelated to Edit details.
      return Promise.resolve(refusal(503, 'ERROR', 'not served in this test'))
    }

    const body = JSON.parse(init.body as string) as Record<string, unknown>
    writes.push({ method, path, body })
    if (method === 'PATCH' && id === 'r-1' && act === '') return Promise.resolve(answerPatch(body))
    if (method === 'POST' && id === 'r-1' && act === 'reactivate') return Promise.resolve(reactivateAsServerDoes(body))
    return Promise.reject(new Error(`Unexpected request: ${method} ${path}`))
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
  const view = render(
    <Provider store={store}>
      <I18nextProvider i18n={i18n}>
        {ui}
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
  return { view }
}

const fill = (dialog: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })

function sentBody(index = 0): Record<string, unknown> {
  const entry = writes[index]
  if (!entry) throw new Error(`Expected write at index ${index}, saw ${writes.length}`)
  return entry.body
}

async function openEditCard(language: Language) {
  const words = WORDS[language]
  const courier = CourierAdminDtoFromJSON(riderState)
  wrap(<CourierAccountCard courier={courier} name="Nikos Pappas" />, language)
  const editButton = screen.getByRole('button', { name: words.editDetails })
  await waitFor(() => expect(editButton).toBeEnabled())
  fireEvent.click(editButton)
  return screen.getByRole('dialog')
}

describe('Edit details for a deactivated rider whose login was erased (row 301, clauses 1 and 2)', () => {
  it.each(LANGUAGES)(
    '%s: hides the email box, explains why inside the dialog, and keeps the other fields',
    async (language) => {
      const words = WORDS[language]
      const dialog = await openEditCard(language)

      expect(within(dialog).queryByLabelText(words.email)).toBeNull()
      const notes = within(dialog).getAllByRole('note')
      expect(notes).toHaveLength(1)
      expect(notes[0]).toHaveTextContent(words.loginErased)
      expect(dialog).not.toHaveTextContent(words.emailNote)
      expect(within(dialog).getByLabelText(words.firstName)).toHaveValue('Nikos')
      expect(within(dialog).getByLabelText(words.lastName)).toHaveValue('Pappas')
      expect(within(dialog).getByLabelText(words.phone)).toHaveValue('+306912345678')
      expect(within(dialog).getByLabelText(words.emergencyName)).toHaveValue('')
      expect(within(dialog).getByLabelText(words.emergencyPhone)).toHaveValue('')
      expect(within(dialog).getByRole('button', { name: words.save })).toBeEnabled()
    }
  )

  it.each(LANGUAGES)(
    '%s: saves other details and sends no email key in the PATCH request',
    async (language) => {
      const words = WORDS[language]
      const dialog = await openEditCard(language)

      fill(dialog, words.firstName, 'Nikolaos')
      fill(dialog, words.phone, '+30 691 111 1111')
      fill(dialog, words.emergencyName, 'Maria Pappa')
      fireEvent.click(within(dialog).getByRole('button', { name: words.save }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(await screen.findByText(words.editSaved)).toBeInTheDocument()
      expect(writes).toHaveLength(1)
      expect(writes[0]).toEqual({
        method: 'PATCH',
        path: '/api/admin/v1/courier/r-1',
        body: {
          firstName: 'Nikolaos',
          lastName: 'Pappas',
          phoneNumber: '+306911111111',
          emergencyContactName: 'Maria Pappa',
        },
      })
      expect(Object.prototype.hasOwnProperty.call(sentBody(), 'email')).toBe(false)
    }
  )
})

describe('Edit details for riders who still get the email box (row 301, clause 3)', () => {
  it.each([
    ['active with a login', 'en' as const, null, 'nikos@coop.gr'],
    ['active with a login', 'el' as const, null, 'nikos@coop.gr'],
    ['deactivated with a login', 'en' as const, LEFT_AT, 'nikos@coop.gr'],
    ['deactivated with a login', 'el' as const, LEFT_AT, 'nikos@coop.gr'],
  ])(
    '%s (%s): shows the email box, shows the sign out note only when changed, and sends the new email',
    async (_caseName, language, deactivatedAt, storedEmail) => {
      const words = WORDS[language]
      riderState = riderJson({ deactivatedAt })
      accountState = accountJson({ deactivatedAt, email: storedEmail })

      const dialog = await openEditCard(language)

      const emailBox = within(dialog).getByLabelText(words.email) as HTMLInputElement
      expect(emailBox).toHaveValue(storedEmail)
      expect(within(dialog).queryByRole('note')).toBeNull()
      expect(dialog).not.toHaveTextContent(words.loginErased)

      // Same address in different capitals or with surrounding spaces is not a change: no sign out note.
      fill(dialog, words.email, '  NIKOS@Coop.GR ')
      expect(within(dialog).queryByRole('note')).toBeNull()

      // A genuinely different email shows the sign out note.
      fill(dialog, words.email, 'nikos.new@coop.gr')
      expect(within(dialog).getByRole('note')).toHaveTextContent(words.emailNote)

      // Putting the original address back hides the sign out note again.
      fill(dialog, words.email, storedEmail)
      expect(within(dialog).queryByRole('note')).toBeNull()

      // Changing it again and saving sends the new email.
      fill(dialog, words.email, 'nikos.new@coop.gr')
      fireEvent.click(within(dialog).getByRole('button', { name: words.save }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(writes).toEqual([
        {
          method: 'PATCH',
          path: '/api/admin/v1/courier/r-1',
          body: { firstName: 'Nikos', lastName: 'Pappas', email: 'nikos.new@coop.gr' },
        },
      ])
    }
  )

  it.each(LANGUAGES)(
    '%s: an active rider with no email still has the email box and can be given one',
    async (language) => {
      const words = WORDS[language]
      riderState = riderJson({ deactivatedAt: null })
      accountState = accountJson({ deactivatedAt: null, email: null })

      const dialog = await openEditCard(language)

      const emailBox = within(dialog).getByLabelText(words.email) as HTMLInputElement
      expect(emailBox).toHaveValue('')
      expect(within(dialog).queryByRole('note')).toBeNull()
      expect(dialog).not.toHaveTextContent(words.loginErased)
      expect(within(dialog).getByRole('button', { name: words.save })).toBeEnabled()

      fill(dialog, words.email, 'nikos.given@coop.gr')
      expect(within(dialog).getByRole('note')).toHaveTextContent(words.emailNote)

      fireEvent.click(within(dialog).getByRole('button', { name: words.save }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(writes).toEqual([
        {
          method: 'PATCH',
          path: '/api/admin/v1/courier/r-1',
          body: { firstName: 'Nikos', lastName: 'Pappas', email: 'nikos.given@coop.gr' },
        },
      ])
    }
  )
})

describe('Login erased or restored on the 30 s poll while Edit details is open (row 301, clauses 4 and 5)', () => {
  // Lets in-flight fetches resolve without firing the 30 s poll timer.
  const flush = () => reactAct(async () => void (await jest.advanceTimersByTimeAsync(50)))
  // Advances one 30 s poll interval and lets the refetched rider and account land.
  const advance30s = () => reactAct(async () => void (await jest.advanceTimersByTimeAsync(30_000)))
  const countGets = (path: string) => gets.filter((p) => p === path).length

  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it.each([
    ['a valid address', 'nikos.new@coop.gr', true, false],
    ['an invalid address', 'not-an-email', false, true],
    ['an emptied box', '   ', false, false],
  ])(
    'login erased while dialog is open after typing %s: box goes, note shows, Save is not locked, saving sends no email',
    async (_caseName, typedEmail, expectedSaveBefore, expectedProblemBefore) => {
      const words = WORDS.en
      riderState = riderJson({ deactivatedAt: LEFT_AT })
      accountState = accountJson({ deactivatedAt: LEFT_AT, email: 'nikos@coop.gr' })

      wrap(<CourierDetails courierId="r-1" />, 'en')
      await flush()

      fireEvent.click(screen.getByRole('button', { name: words.editDetails }))
      const dialog = screen.getByRole('dialog')

      fill(dialog, words.firstName, 'Nikolaos')
      fill(dialog, words.email, typedEmail)

      // Before the erase lands, Save and the email problem behave normally for what was typed.
      const saveButton = within(dialog).getByRole('button', { name: words.save })
      if (expectedSaveBefore) {
        expect(saveButton).toBeEnabled()
        expect(within(dialog).getByRole('note')).toHaveTextContent(words.emailNote)
      } else {
        expect(saveButton).toBeDisabled()
      }
      if (expectedProblemBefore) {
        expect(within(dialog).getByText(words.emailProblem)).toBeInTheDocument()
      }

      // Another admin erases the rider's login; the next 30 s poll updates the account on this open page.
      accountState = accountJson({ deactivatedAt: LEFT_AT, email: null })
      await advance30s()

      expect(countGets('/api/admin/v1/courier/r-1/account')).toBe(2)
      const stillOpen = screen.getByRole('dialog')
      expect(within(stillOpen).queryByLabelText(words.email)).toBeNull()
      const notes = within(stillOpen).getAllByRole('note')
      expect(notes).toHaveLength(1)
      expect(notes[0]).toHaveTextContent(words.loginErased)
      expect(stillOpen).not.toHaveTextContent(words.emailNote)
      expect(within(stillOpen).queryByText(words.emailProblem)).toBeNull()
      expect(within(stillOpen).getByLabelText(words.firstName)).toHaveValue('Nikolaos')
      expect(within(stillOpen).getByRole('button', { name: words.save })).toBeEnabled()

      fireEvent.click(within(stillOpen).getByRole('button', { name: words.save }))
      await flush()

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(writes).toEqual([
        {
          method: 'PATCH',
          path: '/api/admin/v1/courier/r-1',
          body: { firstName: 'Nikolaos', lastName: 'Pappas' },
        },
      ])
      expect(Object.prototype.hasOwnProperty.call(sentBody(), 'email')).toBe(false)
    }
  )

  it('login erased while dialog is open without touching the email box: hides box, shows erased note, never shows sign out note', async () => {
    const words = WORDS.en
    riderState = riderJson({ deactivatedAt: LEFT_AT })
    accountState = accountJson({ deactivatedAt: LEFT_AT, email: 'nikos@coop.gr' })

    wrap(<CourierDetails courierId="r-1" />, 'en')
    await flush()

    fireEvent.click(screen.getByRole('button', { name: words.editDetails }))
    const dialog = screen.getByRole('dialog')
    fill(dialog, words.firstName, 'Nikolaos')

    accountState = accountJson({ deactivatedAt: LEFT_AT, email: null })
    await advance30s()

    const stillOpen = screen.getByRole('dialog')
    expect(within(stillOpen).queryByLabelText(words.email)).toBeNull()
    const notes = within(stillOpen).getAllByRole('note')
    expect(notes).toHaveLength(1)
    expect(notes[0]).toHaveTextContent(words.loginErased)
    expect(stillOpen).not.toHaveTextContent(words.emailNote)
    expect(within(stillOpen).getByRole('button', { name: words.save })).toBeEnabled()

    fireEvent.click(within(stillOpen).getByRole('button', { name: words.save }))
    await flush()

    expect(writes).toEqual([
      {
        method: 'PATCH',
        path: '/api/admin/v1/courier/r-1',
        body: { firstName: 'Nikolaos', lastName: 'Pappas' },
      },
    ])
    expect(Object.prototype.hasOwnProperty.call(sentBody(), 'email')).toBe(false)
  })

  it.each(LANGUAGES)(
    '%s: reverse — dialog opened while login was erased, then rider came back with a new email: box appears and no sign out note shows until admin types',
    async (language) => {
      const words = WORDS[language]
      riderState = riderJson({ deactivatedAt: LEFT_AT })
      accountState = accountJson({ deactivatedAt: LEFT_AT, email: null })

      wrap(<CourierDetails courierId="r-1" />, language)
      await flush()

      fireEvent.click(screen.getByRole('button', { name: words.editDetails }))
      const dialog = screen.getByRole('dialog')
      expect(within(dialog).queryByLabelText(words.email)).toBeNull()
      expect(within(dialog).getByRole('note')).toHaveTextContent(words.loginErased)

      // Another admin reactivates the rider with a new email; the next 30 s poll brings both updates here.
      riderState = riderJson({ deactivatedAt: null })
      accountState = accountJson({ deactivatedAt: null, email: 'nikos.back@coop.gr' })
      await advance30s()

      expect(countGets('/api/admin/v1/courier/r-1/account')).toBe(2)
      const stillOpen = screen.getByRole('dialog')
      expect(within(stillOpen).getByLabelText(words.email)).toBeInTheDocument()
      // Neither the erased note nor the sign out note may show until the admin actually types a different email.
      expect(within(stillOpen).queryByRole('note')).toBeNull()
      expect(stillOpen).not.toHaveTextContent(words.loginErased)
      expect(stillOpen).not.toHaveTextContent(words.emailNote)
      expect(within(stillOpen).getByRole('button', { name: words.save })).toBeEnabled()

      // Typing the exact email the rider came back with is not a change, so still no sign out note.
      fill(stillOpen, words.email, 'nikos.back@coop.gr')
      expect(within(stillOpen).queryByRole('note')).toBeNull()

      // Typing a different email brings the sign out note and sends that email on Save.
      fill(stillOpen, words.email, 'nikos.other@coop.gr')
      expect(within(stillOpen).getByRole('note')).toHaveTextContent(words.emailNote)

      fireEvent.click(within(stillOpen).getByRole('button', { name: words.save }))
      await flush()

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(writes).toEqual([
        {
          method: 'PATCH',
          path: '/api/admin/v1/courier/r-1',
          body: { firstName: 'Nikos', lastName: 'Pappas', email: 'nikos.other@coop.gr' },
        },
      ])
    }
  )

  it('reverse — saving another detail after the rider came back without touching the email box sends no email key', async () => {
    const words = WORDS.en
    riderState = riderJson({ deactivatedAt: LEFT_AT })
    accountState = accountJson({ deactivatedAt: LEFT_AT, email: null })

    wrap(<CourierDetails courierId="r-1" />, 'en')
    await flush()

    fireEvent.click(screen.getByRole('button', { name: words.editDetails }))
    const dialog = screen.getByRole('dialog')
    fill(dialog, words.firstName, 'Nikolaos')

    riderState = riderJson({ deactivatedAt: null })
    accountState = accountJson({ deactivatedAt: null, email: 'nikos.back@coop.gr' })
    await advance30s()

    const stillOpen = screen.getByRole('dialog')
    expect(within(stillOpen).getByLabelText(words.email)).toBeInTheDocument()
    expect(within(stillOpen).queryByRole('note')).toBeNull()
    expect(within(stillOpen).getByRole('button', { name: words.save })).toBeEnabled()

    fireEvent.click(within(stillOpen).getByRole('button', { name: words.save }))
    await flush()

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(writes).toEqual([
      {
        method: 'PATCH',
        path: '/api/admin/v1/courier/r-1',
        body: { firstName: 'Nikolaos', lastName: 'Pappas' },
      },
    ])
    expect(Object.prototype.hasOwnProperty.call(sentBody(), 'email')).toBe(false)
  })
})

describe('Stale page refused by the server with ACCOUNT_NEEDS_EMAIL (row 301, clause 6)', () => {
  it.each(LANGUAGES)(
    '%s: shows the translated ACCOUNT_NEEDS_EMAIL sentence and keeps the dialog open with what was typed',
    async (language) => {
      const words = WORDS[language]
      // Page still thinks the deactivated rider has a login, so the email box is shown.
      riderState = riderJson({ deactivatedAt: LEFT_AT })
      accountState = accountJson({ deactivatedAt: LEFT_AT, email: 'nikos@coop.gr' })
      answerPatch = () => refusal(400, 'ACCOUNT_NEEDS_EMAIL', 'server sentence')

      const dialog = await openEditCard(language)
      fill(dialog, words.email, 'nikos.new@coop.gr')
      fireEvent.click(within(dialog).getByRole('button', { name: words.save }))

      const alert = await within(dialog).findByRole('alert')
      expect(alert).toHaveTextContent(words.needsEmail)
      expect(dialog).not.toHaveTextContent('ACCOUNT_NEEDS_EMAIL')
      expect(dialog).not.toHaveTextContent('server sentence')
      expect(dialog).not.toHaveTextContent(words.editFailed)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(within(dialog).getByLabelText(words.email)).toHaveValue('nikos.new@coop.gr')
      expect(screen.queryByText(words.editSaved)).toBeNull()
    }
  )
})

describe('Reactivate with a new email brings back the email box in Edit details (row 301, clause 7)', () => {
  it.each(LANGUAGES)(
    '%s: after reactivating an erased rider with a new email, Edit details shows the email box with that email and saves changes',
    async (language) => {
      const words = WORDS[language]
      riderState = riderJson({ deactivatedAt: LEFT_AT })
      accountState = accountJson({ deactivatedAt: LEFT_AT, email: null })

      wrap(<CourierDetails courierId="r-1" />, language)
      await screen.findByRole('heading', { level: 1, name: 'Nikos Pappas' })
      await waitFor(() => expect(screen.getByRole('button', { name: words.editDetails })).toBeEnabled())

      // Before Reactivate, Edit details has no email box and shows the erased note.
      fireEvent.click(screen.getByRole('button', { name: words.editDetails }))
      const beforeDialog = screen.getByRole('dialog')
      expect(within(beforeDialog).queryByLabelText(words.email)).toBeNull()
      expect(within(beforeDialog).getByRole('note')).toHaveTextContent(words.loginErased)
      fireEvent.click(within(beforeDialog).getByRole('button', { name: words.cancel }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      // Reactivate gives the rider their new login email.
      fireEvent.click(screen.getByRole('button', { name: words.reactivate }))
      const reactivateDialog = screen.getByRole('dialog')
      fill(reactivateDialog, words.newEmail, 'nikos.back@coop.gr')
      fireEvent.click(within(reactivateDialog).getByRole('button', { name: words.reactivate }))

      expect(await screen.findByText(words.reactivated)).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      // Wait for the refreshed account to show the new email on the card.
      expect(await screen.findByText('nikos.back@coop.gr')).toBeInTheDocument()

      // Edit details now offers the email box prefilled with the new email, and accepts an edit.
      fireEvent.click(screen.getByRole('button', { name: words.editDetails }))
      const afterDialog = screen.getByRole('dialog')
      expect(within(afterDialog).getByLabelText(words.email)).toHaveValue('nikos.back@coop.gr')
      expect(within(afterDialog).queryByRole('note')).toBeNull()

      fill(afterDialog, words.email, 'nikos.second@coop.gr')
      expect(within(afterDialog).getByRole('note')).toHaveTextContent(words.emailNote)
      fireEvent.click(within(afterDialog).getByRole('button', { name: words.save }))

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(writes).toEqual([
        {
          method: 'POST',
          path: '/api/admin/v1/courier/r-1/reactivate',
          body: { email: 'nikos.back@coop.gr' },
        },
        {
          method: 'PATCH',
          path: '/api/admin/v1/courier/r-1',
          body: { firstName: 'Nikos', lastName: 'Pappas', email: 'nikos.second@coop.gr' },
        },
      ])
    }
  )
})
