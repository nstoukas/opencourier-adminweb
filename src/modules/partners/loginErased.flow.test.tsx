// Row 297 (spec 0078, AC-19): a restaurant whose login was erased at its request comes back only with a new email, given
// in the same step as Enable; one whose name was erased too is offered nothing the server would refuse.
// The real page, Redux store, partnersApi and hand edited SDK run here. Only fetch is replaced, by a small server that
// keeps one restaurant and answers in the shapes ResponseFormatMiddleware sends.
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { Toaster, toast } from '@/admin-web-components'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import { RestaurantDetails } from './RestaurantDetails'

const mockFetch = jest.fn()

// Only prepareAdminSdk is replaced, so each call still goes through the real BackendAdminSdk and its error handling.
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../api').prepareAdminSdk as jest.Mock

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn() }) }))
// Leaflet needs a real browser; the map has its own tests.
jest.mock('next/dynamic', () => () => () => <div data-testid="pickup-pin-map" />)

type Language = 'en' | 'el'
const LANGUAGES: Language[] = ['en', 'el']

const NAME = 'Ταβέρνα Βόλος'
const ERASED_NAME = 'Πρώην κατάστημα'
const DISABLED_AT = '2026-12-01T09:00:00.000Z'
const ENABLE = 'POST /api/admin/v1/partner/p-1/enable'

const WORDS = {
  en: {
    enable: 'Enable',
    disable: 'Disable',
    cancel: 'Cancel',
    close: 'Close',
    edit: 'Edit Details',
    setPassword: 'Set New Password',
    newKey: 'New API key',
    removeKey: 'Remove key',
    newSecret: 'New secret',
    webhookTitle: 'Messages to its own system',
    webhookNoAddress:
      "No webhook address. Add one in Edit details to send status updates to the restaurant's own system.",
    webhookNoAddressErased: 'No webhook address.',
    webhookWaiting: '2 waiting.',
    message: 'Message',
    adopt: 'Use 25 min as the usual prep time',
    loginErased: 'Its login was erased when it asked for it. Enable asks for a new email.',
    title: `Enable ${NAME}`,
    emailBox: 'New sign-in email',
    wrongEmail: 'Give a whole email address, like name@example.com.',
    enabled: `${NAME} is enabled.`,
    enabledSetPassword: `${NAME} is enabled. Now set a password with “Set New Password”.`,
    enabledOtherEmail: `${NAME} is enabled, but not with this email. Look at its sign-in email on this page.`,
    enableFailed: 'Could not enable this restaurant.',
    needsEmail: "This restaurant's login was erased. Give a new email to enable it.",
    taken: 'That email is already used by another account.',
    nameErased: "This restaurant's details were erased. It can't be enabled or changed.",
    noLogin: 'This restaurant has no sign in, so it could never read a reply.',
  },
  el: {
    enable: 'Ενεργοποίηση',
    disable: 'Απενεργοποίηση',
    cancel: 'Άκυρο',
    close: 'Κλείσιμο',
    edit: 'Επεξεργασία στοιχείων',
    setPassword: 'Νέος κωδικός πρόσβασης',
    newKey: 'Νέο κλειδί API',
    removeKey: 'Αφαίρεση κλειδιού',
    newSecret: 'Νέο μυστικό',
    webhookTitle: 'Μηνύματα στο δικό του σύστημα',
    webhookNoAddress:
      'Δεν υπάρχει διεύθυνση webhook. Προσθέστε μία στην Επεξεργασία στοιχείων για να στέλνονται οι αλλαγές στο σύστημα του καταστήματος.',
    webhookNoAddressErased: 'Δεν υπάρχει διεύθυνση webhook.',
    webhookWaiting: '2 σε αναμονή.',
    message: 'Μήνυμα',
    adopt: 'Να γίνουν 25 λεπτά ο συνηθισμένος χρόνος προετοιμασίας',
    loginErased: 'Τα στοιχεία σύνδεσης διαγράφηκαν όταν το ζήτησε. Η ενεργοποίηση ζητά νέο email.',
    title: `Ενεργοποίηση: ${NAME}`,
    emailBox: 'Νέο email σύνδεσης',
    wrongEmail: 'Γράψτε ολόκληρη τη διεύθυνση email, π.χ. name@example.com.',
    enabled: `Το κατάστημα ${NAME} ενεργοποιήθηκε.`,
    enabledSetPassword: `Ενεργοποιήθηκε: ${NAME}. Ορίστε τώρα κωδικό από το «Νέος κωδικός πρόσβασης».`,
    enabledOtherEmail: `Ενεργοποιήθηκε: ${NAME}, αλλά όχι με αυτό το email. Δείτε το email σύνδεσης στη σελίδα.`,
    enableFailed: 'Το κατάστημα δεν ενεργοποιήθηκε.',
    needsEmail: 'Τα στοιχεία σύνδεσης του καταστήματος διαγράφηκαν. Δώστε νέο email για να ενεργοποιηθεί ξανά.',
    taken: 'Αυτό το email χρησιμοποιείται ήδη από άλλο λογαριασμό.',
    nameErased: 'Τα στοιχεία του καταστήματος διαγράφηκαν. Δεν ενεργοποιείται ούτε αλλάζει.',
    noLogin: 'Αυτό το κατάστημα δεν έχει λογαριασμό σύνδεσης, οπότε δεν θα μπορούσε να διαβάσει απάντηση.',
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

// The one restaurant the server keeps, as JSON. A test changes it to play another admin or an erase.
let stored: Record<string, any>
// What the server does with an enable; a test may replace it.
let answerEnable: (email: string | undefined) => unknown
type Sent = { route: string; body: unknown; hasBody: boolean }
let writes: Sent[]
const enables = () => writes.filter((write) => write.route === ENABLE)

const enabledNow = () => ({
  busyExtraMinutes: null,
  pausedUntil: null,
  disabledAt: null,
  disabledReason: null,
  acceptingOrders: true,
  notAcceptingReason: null,
})

// A disabled restaurant that still has its login, as the server sends it.
const restaurant = (overrides: Record<string, unknown> = {}) => ({
  id: 'p-1',
  name: NAME,
  phoneNumber: null,
  logo: null,
  webhookUrl: null,
  usualPrepMinutes: 15,
  userId: 'u-1',
  email: 'old@taverna.gr',
  apiKeyCreatedAt: null,
  apiKeyRemovedByResetAt: null,
  personalErasedAt: null,
  pickupAddress: null,
  createdAt: '2020-03-15T10:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  availability: {
    ...enabledNow(),
    disabledAt: DISABLED_AT,
    acceptingOrders: false,
    notAcceptingReason: 'The co-op has disabled this restaurant.',
  },
  ...overrides,
})
const loginErased = (overrides: Record<string, unknown> = {}) => restaurant({ email: null, ...overrides })

// The backend's rule (spec 0078, AC-19): an enabled restaurant is answered as it is, one whose login was erased needs an
// email, which is saved trimmed and in small letters, and any other ignores the email.
function enableAsTheServerDoes(email: string | undefined) {
  if (stored.availability.disabledAt) {
    const needsEmail = stored.userId && !stored.email
    if (needsEmail && !email) return refusal(400, 'RESTAURANT_NEEDS_EMAIL', 'server sentence')
    stored = {
      ...stored,
      availability: enabledNow(),
      email: needsEmail ? email?.trim().toLowerCase() : stored.email,
    }
  }
  return ok(stored)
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
  stored = loginErased()
  answerEnable = enableAsTheServerDoes
  writes = []
  mockFetch.mockImplementation((url: string, init: RequestInit) => {
    const route = `${init.method} ${new URL(url).pathname}`
    if (init.method !== 'GET') {
      const hasBody = init.body !== undefined
      const body = hasBody ? JSON.parse(init.body as string) : undefined
      writes.push({ route, body, hasBody })
      if (route === ENABLE) return Promise.resolve(answerEnable(body?.email))
      if (route === 'DELETE /api/admin/v1/partner/p-1/api-key') {
        stored = { ...stored, apiKeyCreatedAt: null }
        return Promise.resolve(reply(204))
      }
      if (route === 'POST /api/admin/v1/partner/p-1/webhook-secret') {
        return Promise.resolve(
          ok({
            secret: 'whsec_flow_test_secret',
            createdAt: '2026-12-22T00:00:00.000Z',
            previousValidUntil: null,
          })
        )
      }
      return Promise.reject(new Error(`Unexpected request: ${route}`))
    }
    if (route === 'GET /api/admin/v1/partner/p-1') return Promise.resolve(ok(stored))
    if (route === 'GET /api/admin/v1/partner/p-1/availability-changes') return Promise.resolve(ok([]))
    if (route === 'GET /api/admin/v1/partner/p-1/webhook-messages') {
      return Promise.resolve(
        ok({
          lastDeliveredAt: null,
          waitingCount: 2,
          givenUpCount: 0,
          givenUp: [],
        })
      )
    }
    if (route === 'GET /api/admin/v1/partner/p-1/wait-record') {
      return Promise.resolve(
        ok({
          days: 30,
          orderCount: 40,
          waitSamples: 40,
          averageWaitMinutes: 3,
          lateShare: 0.1,
          prepSamples: 40,
          medianPrepMinutes: 25,
          usualPrepMinutes: 15,
        })
      )
    }
    // Orders, charges and customers: cards this row does not touch.
    return Promise.resolve(refusal(503, 'ERROR', 'not served in this test'))
  })
})

async function openPage(language: Language = 'en') {
  const store = makeStore()
  store.dispatch(setAccessToken('admin-token'))
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockFetch })
  )
  render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <RestaurantDetails partnerId="p-1" />
        <Toaster />
      </I18nextProvider>
    </Provider>
  )
  await screen.findByRole('heading', { level: 1, name: stored.name })
  // The wait record comes in its own request: wait for its figure, so "no adopt button" is never just "not loaded yet".
  await waitFor(() => expect(screen.getByTestId('wait-record').querySelector('dl')).not.toBeNull())
  // The webhook card also loads in its own request: wait for its figures so the whole card has settled.
  await screen.findByTestId('webhook-figures')
}

const button = (name: string) => screen.getByRole('button', { name })
const noButton = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull()
// "Edit details" is a link to the Edit page (spec 0105, AC-2), no longer a button.
const editLink = (language: Language = 'en') => screen.queryByRole('link', { name: WORDS[language].edit })
const expectEditLink = (language: Language = 'en') =>
  expect(editLink(language)).toHaveAttribute('href', '/partners/p-1/edit')
const emailBox = (language: Language = 'en') => screen.getByLabelText(WORDS[language].emailBox) as HTMLInputElement
const type = (value: string, language: Language = 'en') =>
  fireEvent.change(emailBox(language), { target: { value } })
const submit = (language: Language = 'en') =>
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: WORDS[language].enable }))

async function openWindow(language: Language = 'en') {
  await openPage(language)
  fireEvent.click(button(WORDS[language].enable))
  return screen.getByRole('dialog')
}

describe('Enable for a restaurant whose login was erased (row 297, AC-19)', () => {
  it.each(LANGUAGES)(
    '%s: the card says so, the window asks for a whole email before it sends anything, then says to set a password',
    async (language) => {
      const words = WORDS[language]
      await openPage(language)
      expect(screen.getByText(words.loginErased)).toBeInTheDocument()

      fireEvent.click(button(words.enable))
      const dialog = screen.getByRole('dialog', { name: words.title })
      // The step after this one is named as the page names it.
      expect(dialog).toHaveTextContent(words.setPassword)
      expect(emailBox(language)).toHaveValue('')
      expect(within(dialog).queryByRole('alert')).toBeNull()

      for (const wrong of ['', '   ', 'info', 'info@taverna', 'in fo@taverna.gr']) {
        type(wrong, language)
        submit(language)
        expect(within(dialog).getByRole('alert')).toHaveTextContent(words.wrongEmail)
      }
      // The sentence belongs to the box, for a screen reader too.
      expect(emailBox(language)).toHaveAttribute('aria-invalid', 'true')
      expect(emailBox(language)).toHaveAccessibleDescription(words.wrongEmail)
      expect(writes).toEqual([])

      type('  Info@Taverna.gr ', language)
      submit(language)

      expect(await screen.findByText(words.enabledSetPassword)).toBeInTheDocument()
      expect(enables()).toEqual([{ route: ENABLE, body: { email: 'Info@Taverna.gr' }, hasBody: true }])
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      // Back in business: the page offers the very button the message named, and the new email.
      const passwordButton = await screen.findByRole('button', { name: words.setPassword })
      expect(words.enabledSetPassword).toContain(passwordButton.textContent)
      expect(screen.getByText('info@taverna.gr')).toBeInTheDocument()
      expect(screen.queryByText(words.loginErased)).toBeNull()
    }
  )

  it('Enter in the box sends it, as the button does', async () => {
    const dialog = await openWindow()
    type('info@taverna.gr')
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    expect(await screen.findByText(WORDS.en.enabledSetPassword)).toBeInTheDocument()
    expect(enables()).toHaveLength(1)
  })

  it('always starts empty, with no old error, whatever was typed before', async () => {
    const dialog = await openWindow()
    type('half@typed')
    submit()
    expect(within(dialog).getByRole('alert')).toBeInTheDocument()
    fireEvent.click(button(WORDS.en.cancel))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    fireEvent.click(button(WORDS.en.enable))
    expect(emailBox()).toHaveValue('')
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull()
    expect(writes).toEqual([])
  })

  it.each([
    ['Cancel', () => fireEvent.click(button(WORDS.en.cancel))],
    ['Escape', () => fireEvent.keyDown(emailBox(), { key: 'Escape' })],
  ])('%s closes it, sends nothing and gives focus back to Enable', async (_way, close) => {
    await openWindow()
    type('info@taverna.gr')
    close()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(button(WORDS.en.enable)).toHaveFocus())
    expect(writes).toEqual([])
  })

  it('cannot be closed, or sent twice, while the request runs', async () => {
    let finish: () => void = () => undefined
    const held = new Promise<void>((resolve) => (finish = resolve))
    answerEnable = (email) => held.then(() => enableAsTheServerDoes(email))
    const dialog = await openWindow()
    type('info@taverna.gr')
    submit()
    await waitFor(() => expect(enables()).toHaveLength(1))

    const cancel = within(dialog).getByRole('button', { name: WORDS.en.cancel })
    expect(cancel).toBeDisabled()
    fireEvent.click(cancel)
    fireEvent.keyDown(emailBox(), { key: 'Escape' })
    fireEvent.click(within(dialog).getByRole('button', { name: WORDS.en.close }))
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(emailBox()).toHaveValue('info@taverna.gr')

    act(() => finish())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(enables()).toHaveLength(1)
  })
})

describe('Enable for a restaurant with nothing to ask (row 297, AC-19)', () => {
  it.each([
    ['still has its login', { email: 'old@taverna.gr' }],
    ['never had a login', { userId: null, email: null }],
  ])('a restaurant that %s is enabled at once: no window, no body, the plain message', async (_case, overrides) => {
    stored = restaurant(overrides)
    await openPage()
    expect(screen.queryByText(WORDS.en.loginErased)).toBeNull()

    fireEvent.click(button(WORDS.en.enable))
    expect(screen.queryByRole('dialog')).toBeNull()

    expect(await screen.findByText(WORDS.en.enabled)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(enables()).toEqual([{ route: ENABLE, body: undefined, hasBody: false }])
  })
})

describe("The server's refusals, inside the window (row 297, AC-19)", () => {
  it.each(LANGUAGES)('%s: an email another login has is said in words, and what was typed stays', async (language) => {
    answerEnable = () => refusal(409, 'COURIER_EMAIL_TAKEN', 'server sentence')
    const dialog = await openWindow(language)
    type('info@taverna.gr', language)
    submit(language)

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(WORDS[language].taken)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(emailBox(language)).toHaveValue('info@taverna.gr')
    expect(document.body).not.toHaveTextContent('COURIER_EMAIL_TAKEN')
    expect(document.body).not.toHaveTextContent(WORDS[language].enabledSetPassword)
  })

  it.each(LANGUAGES)(
    "%s: an address only the server's stricter check refuses reads as a wrong address, not as a failure",
    async (language) => {
      // Nest's validation answer: a list, and no code of its own.
      answerEnable = () => refusal(400, 'ERROR', ['email must be an email'])
      const dialog = await openWindow(language)
      type('info@taverna.g', language)
      submit(language)

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(WORDS[language].wrongEmail)
      expect(emailBox(language)).toHaveValue('info@taverna.g')
      expect(document.body).not.toHaveTextContent(WORDS[language].enableFailed)
      expect(document.body).not.toHaveTextContent('email must be an email')
    }
  )

  it.each([
    ['en' as const, "This restaurant's details were erased, so it can't be enabled or changed. Create a new one."],
    ['el' as const, 'Τα στοιχεία του καταστήματος διαγράφηκαν, οπότε δεν ενεργοποιείται ούτε αλλάζει. Φτιάξτε νέο.'],
  ])('%s: its name erased while the window was open is said in words', async (language, sentence) => {
    answerEnable = () => refusal(409, 'RESTAURANT_ERASED', 'server sentence')
    const dialog = await openWindow(language)
    type('info@taverna.gr', language)
    submit(language)
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(sentence)
  })

  it.each(LANGUAGES)('%s: a lost connection is not blamed on the address', async (language) => {
    answerEnable = () => Promise.reject(new TypeError('Failed to fetch'))
    const dialog = await openWindow(language)
    type('info@taverna.gr', language)
    submit(language)

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(WORDS[language].enableFailed)
    expect(dialog).not.toHaveTextContent(WORDS[language].wrongEmail)
  })
})

describe('A page older than what the server knows (row 297, AC-19)', () => {
  it.each(LANGUAGES)('%s: erased since the page loaded, Enable opens the window with no error message', async (language) => {
    const words = WORDS[language]
    stored = restaurant()
    await openPage(language)
    stored = loginErased()

    fireEvent.click(button(words.enable))
    const dialog = await screen.findByRole('dialog', { name: words.title })
    expect(enables()).toEqual([{ route: ENABLE, body: undefined, hasBody: false }])
    expect(within(dialog).queryByRole('alert')).toBeNull()
    for (const error of [words.needsEmail, words.enableFailed, 'RESTAURANT_NEEDS_EMAIL', 'server sentence']) {
      expect(document.body).not.toHaveTextContent(error)
    }

    type('info@taverna.gr', language)
    submit(language)
    expect(await screen.findByText(words.enabledSetPassword)).toBeInTheDocument()
    expect(enables()[1]?.body).toEqual({ email: 'info@taverna.gr' })
  })

  it.each(LANGUAGES)('%s: another admin was faster with another email, and the message says this one was not saved', async (language) => {
    const words = WORDS[language]
    await openWindow(language)
    stored = restaurant({ email: 'other@taverna.gr', availability: enabledNow() })
    type('mine@taverna.gr', language)
    submit(language)

    expect(await screen.findByText(words.enabledOtherEmail)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(words.enabledSetPassword)
    // "Look at its sign-in email on this page": it is there.
    expect(await screen.findByText('other@taverna.gr')).toBeInTheDocument()
  })

  it('an answer with no email at all is not called saved either (an older server that ignores it)', async () => {
    answerEnable = () => {
      stored = { ...stored, availability: enabledNow() }
      return ok(stored)
    }
    await openWindow()
    type('mine@taverna.gr')
    submit()
    expect(await screen.findByText(WORDS.en.enabledOtherEmail)).toBeInTheDocument()
  })
})

describe('What the page offers once something was erased (row 297, AC-19)', () => {
  it.each(LANGUAGES)('%s: with its name erased, it says so and offers no change; a key can still be removed', async (language) => {
    const words = WORDS[language]
    stored = loginErased({
      name: ERASED_NAME,
      personalErasedAt: '2026-12-10T02:40:00.000Z',
      apiKeyCreatedAt: '2025-01-01T10:00:00.000Z',
    })
    await openPage(language)

    expect(screen.getByText(words.nameErased)).toBeInTheDocument()
    expect(screen.queryByText(words.loginErased)).toBeNull()
    for (const name of [
      words.enable,
      words.disable,
      words.setPassword,
      words.newKey,
      words.newSecret,
      words.message,
      words.adopt,
    ]) {
      noButton(name)
    }
    expect(editLink(language)).toBeNull()
    // The webhook card itself, its first sentence (with no Edit details hint) and its figures stay even though New secret is gone (spec 0079 AC-8, AC-11).
    expect(screen.getByRole('heading', { name: words.webhookTitle })).toBeInTheDocument()
    expect(screen.getByTestId('webhook-signing').textContent).toBe(words.webhookNoAddressErased)
    expect(screen.getByTestId('webhook-signing').textContent).not.toMatch(/Edit details|Επεξεργασία στοιχείων/i)
    expect(screen.getByTestId('webhook-figures')).toHaveTextContent(words.webhookWaiting)

    fireEvent.click(button(words.removeKey))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.removeKey }))
    await waitFor(() =>
      expect(writes.map((write) => write.route)).toEqual(['DELETE /api/admin/v1/partner/p-1/api-key'])
    )
  })

  it("the same when its login is also an admin's, which an erase leaves alone, so it still has an email", async () => {
    stored = restaurant({ name: ERASED_NAME, email: 'admin@coop.gr', personalErasedAt: '2026-12-10T02:40:00.000Z' })
    await openPage()
    expect(screen.getByText(WORDS.en.nameErased)).toBeInTheDocument()
    for (const name of [
      WORDS.en.enable,
      WORDS.en.setPassword,
      WORDS.en.newKey,
      WORDS.en.newSecret,
      WORDS.en.message,
    ]) {
      noButton(name)
    }
    expect(editLink()).toBeNull()
  })

  it("only the server's date says a name was erased, never the name itself, which anyone could type", async () => {
    stored = restaurant({ name: ERASED_NAME })
    await openPage()
    expect(screen.queryByText(WORDS.en.nameErased)).toBeNull()
    expect(button(WORDS.en.enable)).toBeEnabled()
    expectEditLink()
    expect(button(WORDS.en.newSecret)).toBeInTheDocument()
  })

  it.each(LANGUAGES)('%s: with only its login erased, no password or key, Message is off and says why, Edit stays', async (language) => {
    const words = WORDS[language]
    stored = loginErased()
    await openPage(language)

    noButton(words.setPassword)
    noButton(words.newKey)
    expect(button(words.message)).toBeDisabled()
    expect(button(words.message)).toHaveAccessibleDescription(words.noLogin)
    expectEditLink(language)
    expect(button(words.adopt)).toBeEnabled()
    expect(button(words.enable)).toBeEnabled()
    // The server still allows a new webhook secret when only the login was erased (spec 0079 AC-8), and Edit details stays.
    expect(button(words.newSecret)).toBeInTheDocument()
    expect(screen.getByTestId('webhook-signing').textContent).toBe(words.webhookNoAddress)
  })

  it.each(LANGUAGES)(
    '%s: with a webhook address, New secret stays enabled for a disabled restaurant and one whose login alone was erased',
    async (language) => {
      const words = WORDS[language]
      stored = loginErased({ webhookUrl: 'https://taverna.example/hook', webhookSigning: 'UNSIGNED' })
      await openPage(language)

      expect(button(words.newSecret)).toBeEnabled()
      fireEvent.click(button(words.newSecret))
      expect(await screen.findByDisplayValue('whsec_flow_test_secret')).toBeInTheDocument()
      expect(writes.map((write) => write.route)).toEqual(['POST /api/admin/v1/partner/p-1/webhook-secret'])
    }
  )

  it('for a disabled restaurant that still has its login and a webhook address, New secret stays enabled', async () => {
    stored = restaurant({ webhookUrl: 'https://taverna.example/hook', webhookSigning: 'UNSIGNED' })
    await openPage()
    expect(button(WORDS.en.newSecret)).toBeEnabled()
  })

  it.each(LANGUAGES)('%s: an older server that sends no personalErasedAt leaves everything as it was', async (language) => {
    const words = WORDS[language]
    const { personalErasedAt: _notSent, ...older } = restaurant({ apiKeyCreatedAt: '2025-01-01T10:00:00.000Z' })
    stored = older
    await openPage(language)

    for (const name of [
      words.enable,
      words.setPassword,
      words.newKey,
      words.removeKey,
      words.message,
      words.adopt,
    ]) {
      expect(button(name)).toBeEnabled()
    }
    expectEditLink(language)
    expect(button(words.newSecret)).toBeInTheDocument()
    expect(screen.queryByText(words.nameErased)).toBeNull()
    expect(screen.queryByText(words.loginErased)).toBeNull()
  })
})
