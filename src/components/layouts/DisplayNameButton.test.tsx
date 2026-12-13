import React from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { makeStore } from '../../redux/store'
import { setAccessToken } from '../../modules/auth/slices/authSlice'
import { adminLabelsApi } from '../../api/adminLabelsApi'
import { DisplayNameButton } from './DisplayNameButton'

// Row 268 (adminweb half): an admin sets the name that audit and history lines show, from the sidebar's footer.
// Everything here runs the real path: the real store, the real RTK Query endpoints, the real hand edited SDK and
// its error middleware. Only `fetch` is replaced, and it answers the way the backend does (ResponseFormatMiddleware:
// `{ error: false, result }` on success, `{ error: true, result: [{ code, message, statusCode }] }` on a refusal).

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

// JSDOM has neither `fetch` nor `Response`; the SDK needs both. A small Response that the SDK's middleware can
// read, clone and rebuild.
class TestResponse {
  status: number
  ok: boolean
  headers: { get: (name: string) => string | null }
  private readonly text_: string
  constructor(body: string | null = null, init: { status?: number } = {}) {
    this.text_ = body ?? ''
    this.status = init.status ?? 200
    this.ok = this.status >= 200 && this.status < 300
    this.headers = { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) }
  }
  json() {
    return Promise.resolve(JSON.parse(this.text_))
  }
  text() {
    return Promise.resolve(this.text_)
  }
  clone() {
    return new TestResponse(this.text_, { status: this.status })
  }
}

const g = globalThis as unknown as { fetch?: unknown; Response?: unknown }
const realFetch = g.fetch
const realResponse = g.Response

type Me = { id: string; role: string; email: string; displayName: string | null }
let me: Me
let putAnswer: { status: number; body: unknown } | null
const fetchMock = jest.fn()

const ok = (result: unknown) => new TestResponse(JSON.stringify({ error: false, result }), { status: 200 })
const refused = (code: string, message: string, status = 400) =>
  new TestResponse(JSON.stringify({ error: true, result: [{ code, message, statusCode: status }] }), { status })

const calls = (tail: string, method = 'GET') =>
  fetchMock.mock.calls.filter(
    ([url, init]: [string, RequestInit | undefined]) => String(url).includes(tail) && (init?.method ?? 'GET') === method
  )
const putBodies = () => calls('/api/admin/v1/auth/display-name', 'PUT').map(([, init]) => JSON.parse(init.body))

beforeAll(() => {
  g.Response = TestResponse
  g.fetch = fetchMock
})

afterAll(() => {
  g.fetch = realFetch
  g.Response = realResponse
})

beforeEach(() => {
  jest.clearAllMocks()
  // makeStore keeps the token in localStorage (redux-persist): a token left by the last test would come back.
  window.localStorage.clear()
  me = { id: 'admin-maria', role: 'ADMIN', email: 'maria@coop.gr', displayName: null }
  putAnswer = null
  // Answers as a promise, as a real fetch does.
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => Promise.resolve(answer(url, init)))
})

function answer(url: string, init: RequestInit): TestResponse {
  const method = init.method ?? 'GET'
  if (url.includes('/api/admin/v1/auth/me') && method === 'GET') return ok(me)
  if (url.includes('/api/admin/v1/auth/display-name') && method === 'PUT') {
    if (putAnswer) {
      const body = putAnswer.body as { code: string; message: string }
      return refused(body.code, body.message, putAnswer.status)
    }
    // What the backend stores: trimmed, empty as null.
    const sent = JSON.parse(String(init.body)).displayName as string
    me = { ...me, displayName: sent.trim() || null }
    return ok({ displayName: me.displayName })
  }
  if (url.includes('/api/admin/v1/users/admin-labels')) {
    return ok([{ id: 'admin-maria', label: me.displayName ? `${me.displayName} (${me.email})` : me.email }])
  }
  throw new Error(`unexpected request ${method} ${url}`)
}

function renderButton(language: 'en' | 'el' = 'en', token: string | null = 'admin-token') {
  const store = makeStore()
  if (token) store.dispatch(setAccessToken(token))
  const view = render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <DisplayNameButton />
      </I18nextProvider>
    </Provider>
  )
  return { store, ...view }
}

const ROW = {
  en: 'Your name in records',
  el: 'Το όνομά σας στα αρχεία',
}

async function openDialog(language: 'en' | 'el', shown: string) {
  const row = await screen.findByRole('button', { name: `${ROW[language]}: ${shown}` })
  fireEvent.click(row)
  return screen.getByRole('dialog')
}

const nameBox = () => screen.getByRole('textbox') as HTMLInputElement
const type = (value: string) => fireEvent.change(nameBox(), { target: { value } })

describe('DisplayNameButton (row 268, adminweb half)', () => {
  describe('the sidebar row: the name, else the login', () => {
    it('shows the display name when the admin has one, and not the login', async () => {
      me.displayName = 'Maria Papa'
      renderButton()

      const row = await screen.findByRole('button', { name: `${ROW.en}: Maria Papa` })
      expect(row).toHaveTextContent('Maria Papa')
      expect(row).not.toHaveTextContent('maria@coop.gr')
    })

    it('falls back to the login email when no name is set', async () => {
      renderButton()

      const row = await screen.findByRole('button', { name: `${ROW.en}: maria@coop.gr` })
      expect(row).toHaveTextContent('maria@coop.gr')
    })

    it('a name of only spaces counts as empty: the login shows', async () => {
      me.displayName = '   '
      renderButton()

      const row = await screen.findByRole('button', { name: `${ROW.en}: maria@coop.gr` })
      expect(row).toHaveTextContent('maria@coop.gr')
    })

    it('reads the name from GET admin/v1/auth/me through the real SDK (UserAdminDto keeps displayName)', async () => {
      me.displayName = 'Maria Papa'
      renderButton()

      await screen.findByText('Maria Papa')
      expect(calls('/api/admin/v1/auth/me')).toHaveLength(1)
    })

    it('in Greek the row is labelled in Greek', async () => {
      me.displayName = 'Μαρία'
      renderButton('el')

      expect(await screen.findByRole('button', { name: `${ROW.el}: Μαρία` })).toHaveTextContent('Μαρία')
    })

    it('asks for nothing without a token (Sign Out empties the cache; this row must not fill it again)', async () => {
      renderButton('en', null)

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      expect(calls('/api/admin/v1/auth/me')).toHaveLength(0)
      expect(screen.queryByRole('button')).toBeNull()
    })
  })

  describe('the dialog', () => {
    it.each([
      [
        'en' as const,
        'Your name in records',
        'Shown in history instead of your login (maria@coop.gr). Leave empty to show the login.',
      ],
      [
        'el' as const,
        'Το όνομά σας στα αρχεία',
        'Φαίνεται στο ιστορικό αντί για τη σύνδεσή σας (maria@coop.gr). Αφήστε κενό για να φαίνεται η σύνδεση.',
      ],
    ])('(%s) opens titled, naming the login that shows while the box is empty, with the saved name in the box', async (language, title, body) => {
      me.displayName = 'Maria Papa'
      renderButton(language)

      const dialog = await openDialog(language, 'Maria Papa')
      expect(dialog).toHaveTextContent(title)
      expect(dialog).toHaveTextContent(body)
      expect(nameBox().value).toBe('Maria Papa')
    })

    it('the box stops at the backend limit of 60 characters', async () => {
      renderButton()
      await openDialog('en', 'maria@coop.gr')
      expect(nameBox()).toHaveAttribute('maxLength', '60')
    })
  })

  describe('saving', () => {
    it('Save sends the trimmed name to PUT admin/v1/auth/display-name with the admin token', async () => {
      renderButton()
      await openDialog('en', 'maria@coop.gr')

      type('   Maria Papa  ')
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(putBodies()).toEqual([{ displayName: 'Maria Papa' }]))
      const [[url, init]] = calls('/api/admin/v1/auth/display-name', 'PUT')
      expect(url).toBe('http://localhost:3000/api/admin/v1/auth/display-name')
      expect(init.headers.Authorization).toBe('Bearer admin-token')
    })

    it('after a save "me" is read again, so the row shows the new name at once (no reload)', async () => {
      renderButton()
      await openDialog('en', 'maria@coop.gr')
      expect(calls('/api/admin/v1/auth/me')).toHaveLength(1)

      type('Maria Papa')
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(await screen.findByRole('button', { name: `${ROW.en}: Maria Papa` })).toHaveTextContent('Maria Papa')
      expect(calls('/api/admin/v1/auth/me')).toHaveLength(2)
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it("after a save the admin labels (row 255's history lines) are read again, so they show the new name", async () => {
      const { store } = renderButton()
      // A history line elsewhere on the page holds the labels of this admin.
      const labels = store.dispatch(adminLabelsApi.endpoints.getAdminLabels.initiate('admin-maria'))
      await waitFor(() => expect(calls('/api/admin/v1/users/admin-labels')).toHaveLength(1))
      await openDialog('en', 'maria@coop.gr')

      type('Maria Papa')
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(calls('/api/admin/v1/users/admin-labels')).toHaveLength(2))
      await waitFor(() =>
        expect(adminLabelsApi.endpoints.getAdminLabels.select('admin-maria')(store.getState()).data).toEqual([
          { id: 'admin-maria', label: 'Maria Papa (maria@coop.gr)' },
        ])
      )
      labels.unsubscribe()
    })

    it.each([
      ['en' as const, 'Save', 'Name saved'],
      ['el' as const, 'Αποθήκευση', 'Το όνομα αποθηκεύτηκε'],
    ])('(%s) a saved name is confirmed in the reader\'s language', async (language, save, saved) => {
      renderButton(language)
      await openDialog(language, 'maria@coop.gr')

      type('Maria')
      fireEvent.click(screen.getByRole('button', { name: save }))

      await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: saved }))
    })
  })

  describe('clearing: an empty box sends the field empty, never leaves it out (review ruling)', () => {
    it.each([
      ['en' as const, 'Save', 'Name cleared, your login shows'],
      ['el' as const, 'Αποθήκευση', 'Το όνομα σβήστηκε, φαίνεται η σύνδεσή σας'],
    ])('(%s) emptying the box sends { displayName: "" } and says the login shows again', async (language, save, cleared) => {
      me.displayName = 'Maria Papa'
      renderButton(language)
      await openDialog(language, 'Maria Papa')

      type('   ')
      fireEvent.click(screen.getByRole('button', { name: save }))

      await waitFor(() => expect(putBodies()).toEqual([{ displayName: '' }]))
      // The field is there, empty: a body without it is refused by the backend (ADMIN_DISPLAY_NAME_MISSING).
      expect(Object.prototype.hasOwnProperty.call(putBodies()[0], 'displayName')).toBe(true)
      await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: cleared }))
      // The row falls back to the login once "me" is read again.
      expect(await screen.findByRole('button', { name: `${ROW[language]}: maria@coop.gr` })).toBeInTheDocument()
    })
  })

  describe("a refusal is said in the dialog, in the reader's language, from its code", () => {
    it.each([
      ['en' as const, 'ADMIN_DISPLAY_NAME_LENGTH', 'Save', 'Write your name in 60 characters or fewer.'],
      ['el' as const, 'ADMIN_DISPLAY_NAME_LENGTH', 'Αποθήκευση', 'Γράψτε το όνομά σας με έως 60 χαρακτήρες.'],
      ['en' as const, 'ADMIN_DISPLAY_NAME_MISSING', 'Save', 'Send a name, or an empty one to clear it.'],
      ['el' as const, 'ADMIN_DISPLAY_NAME_MISSING', 'Αποθήκευση', 'Στείλτε ένα όνομα, ή ένα κενό για να το σβήσετε.'],
    ])('(%s) %s: the sentence shows in the open dialog, the typed name stays, no toast', async (language, code, save, sentence) => {
      // The backend's message is always English; the Greek reader must get the Greek sentence from the code.
      putAnswer = {
        status: 400,
        body: {
          code,
          message:
            code === 'ADMIN_DISPLAY_NAME_LENGTH'
              ? 'Write your name in 60 characters or fewer.'
              : 'Send a name, or an empty one to clear it.',
        },
      }
      renderButton(language)
      await openDialog(language, 'maria@coop.gr')

      type('Maria Papa')
      fireEvent.click(screen.getByRole('button', { name: save }))

      expect(await screen.findByRole('alert')).toHaveTextContent(sentence)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(nameBox().value).toBe('Maria Papa')
      expect(mockToast).not.toHaveBeenCalled()
    })

    it('a refusal with no known code still says the save failed, in words', async () => {
      putAnswer = { status: 500, body: { code: 'SOMETHING_NEW', message: '' } }
      renderButton()
      await openDialog('en', 'maria@coop.gr')

      type('Maria')
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('The name could not be saved. Try again.')
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
  })
})
