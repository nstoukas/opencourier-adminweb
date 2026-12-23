// Spec 0078, slice 4 (AC-22, AC-23), in the look of spec 0104 (AC-6 to AC-12): the privacy notice editor on the
// real store, the real RTK slice and the real SDK.
// Only the network (fetch) and the toast are replaced, so what these tests pin is what really reaches the server and
// what the admin really reads back.
import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { makeStore } from '@/redux/store'
import { api } from '@/api'
import { Tags } from '@/api/utils/tags'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { createI18n } from '@/i18n/createI18n'
import { BackendAdminSdk } from '@/backend-admin-sdk/src/backend-admin-sdk'
import type {
  PrivacyNoticeAudience,
  PrivacyNoticeAudienceAdminDto,
  PrivacyNoticeVersionAdminDto,
  PrivacyNoticesAdminDto,
} from '@/backend-admin-sdk'
import { NoticeEditor } from './NoticeEditor'

const mockFetch = jest.fn()
// jest.mock replaces a module; the real one is kept (requireActual) except for prepareAdminSdk, which now talks to mockFetch.
jest.mock('../../../api', () => {
  const actual = jest.requireActual('../../../api')
  return { ...actual, prepareAdminSdk: jest.fn() }
})
const mockPrepareAdminSdk = jest.requireMock('../../../api').prepareAdminSdk as jest.Mock

// react-markdown is an ES module Jest cannot load; the preview only needs its text.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div data-testid="markdown">{children}</div>,
}))

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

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
const refusal = (statusCode: number, code: string, params?: Record<string, unknown>) =>
  reply(statusCode, { error: true, result: { code, message: `${code} (server English)`, statusCode, params } })

const version = (overrides: Partial<PrivacyNoticeVersionAdminDto> = {}): PrivacyNoticeVersionAdminDto => ({
  id: 'v-1',
  audience: 'RIDER',
  contentEl: 'Ελληνικό κείμενο',
  contentEn: 'English text',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
  approvedAt: null,
  approvedBy: null,
  showAgain: false,
  ...overrides,
})

const approvedVersion = (overrides: Partial<PrivacyNoticeVersionAdminDto> = {}) =>
  // 10:00 UTC on 10 December is 12:00 in Athens.
  version({ id: 'v-old', approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: 'Maria Papa (maria)', ...overrides })

const emptyNotice = (audience: PrivacyNoticeAudience): PrivacyNoticeAudienceAdminDto => ({
  audience,
  draft: null,
  published: null,
  versions: [],
  showVersion: null,
})

const markers = [
  { name: 'privacyEmail', el: 'privacy@volos.coop', en: 'privacy@volos.coop' },
  { name: 'privacyControllerName', el: 'Συνεταιρισμός Βόλου', en: 'Volos Co-op' },
  { name: 'privacyPhone', el: '', en: '' },
]

let answer: PrivacyNoticesAdminDto
const setNotice = (notice: PrivacyNoticeAudienceAdminDto) => {
  answer = {
    markers,
    notices: (['RIDER', 'RESTAURANT', 'CUSTOMER'] as const).map((a) => (a === notice.audience ? notice : emptyNotice(a))),
  }
}

// One route table, keyed "METHOD path-after-the-API-root". A test replaces a route to make the server refuse.
const routes: Record<string, () => unknown> = {}
const callsTo = (key: string) =>
  mockFetch.mock.calls
    .filter(([url, init]) => `${init.method} ${String(url).replace('http://api.test/api/admin/v1/privacy-notices', '')}` === key)
    .map(([, init]) => (init.body ? JSON.parse(init.body as string) : undefined))

// `existingStore`: render again on a store that already holds an earlier answer (RTK Query's cache lives in the store).
function renderEditor(path: string, language: 'en' | 'el' = 'en', existingStore?: ReturnType<typeof makeStore>) {
  const store = existingStore ?? makeStore()
  store.dispatch(setAccessToken('admin-token'))
  mockPrepareAdminSdk.mockImplementation(
    (accessToken: string) =>
      new BackendAdminSdk({ basePath: 'http://api.test', accessToken: () => accessToken, fetchApi: mockFetch }),
  )
  const rendered = render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <NoticeEditor path={path} />
      </I18nextProvider>
    </Provider>,
  )
  return { ...rendered, store }
}

// Only the box of the tab on show is on the page. A tab turns on mouse down, not on click.
const showTab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 })
const greekBox = () => {
  showTab(/^Greek/)
  return screen.getByLabelText('Greek (Markdown)') as HTMLTextAreaElement
}
const englishBox = () => {
  showTab(/^English/)
  return screen.getByLabelText('English (Markdown)') as HTMLTextAreaElement
}
const button = (name: string) => screen.getByRole('button', { name })
// A button that is off keeps the keyboard's place, so it says so with aria-disabled.
const expectOff = (name: string) => {
  expect(button(name)).toHaveAttribute('aria-disabled', 'true')
  expect(button(name)).toBeEnabled()
}
const expectOn = (name: string) => expect(button(name)).not.toHaveAttribute('aria-disabled', 'true')
const versionsCard = () => screen.getByRole('group', { name: 'Approved versions' })
const present = <T,>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('expected a value')
  return value
}
const pause = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)))
// The admin goes to another browser tab and comes back.
const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}
const leaveAndComeBack = () => {
  setVisibility('hidden')
  setVisibility('visible')
}
const fails = () => reply(500, { error: true, result: { code: 'BOOM', message: 'boom', statusCode: 500 } })
const loaded = () => screen.findByLabelText('Greek (Markdown)')

describe('the privacy notice editor (spec 0078, AC-22, AC-23)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    Object.keys(routes).forEach((key) => delete routes[key])
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockFetch.mockImplementation((url: string, init: RequestInit) => {
      const key = `${init.method} ${url.replace('http://api.test/api/admin/v1/privacy-notices', '')}`
      const handler = routes[key]
      if (handler) return Promise.resolve(handler())
      if (key === 'GET ') return Promise.resolve(reply(200, answer))
      return Promise.resolve(reply(500, { error: true, result: { code: 'UNEXPECTED', message: key, statusCode: 500 } }))
    })
    setNotice({ ...emptyNotice('RIDER'), draft: version() })
  })
  afterEach(() => {
    // Back to what jsdom says on its own.
    delete (document as { visibilityState?: string }).visibilityState
    jest.restoreAllMocks()
  })

  describe('AC-22: the text, the draft and the approval', () => {
    it('shows the Greek and the English text of the draft in two boxes', async () => {
      renderEditor('riders')
      await loaded()
      expect(greekBox().value).toBe('Ελληνικό κείμενο')
      expect(englishBox().value).toBe('English text')
      expect(screen.getByRole('heading', { level: 1, name: "Riders' privacy notice" })).toBeInTheDocument()
    })

    it('with no draft, starts from the approved text readers see now', async () => {
      setNotice({
        ...emptyNotice('RIDER'),
        published: approvedVersion({ contentEl: 'Εγκεκριμένο', contentEn: 'Approved text' }),
        versions: [approvedVersion({ contentEl: 'Εγκεκριμένο', contentEn: 'Approved text' })],
      })
      renderEditor('riders')
      await loaded()
      expect(greekBox().value).toBe('Εγκεκριμένο')
      expect(englishBox().value).toBe('Approved text')
    })

    it('says it is not approved yet when it never was', async () => {
      renderEditor('riders')
      await loaded()
      expect(screen.getByText('Not approved yet. Readers see the draft, marked Draft.')).toBeInTheDocument()
    })

    it('shows the approval date (Athens time) and who approved it', async () => {
      setNotice({ ...emptyNotice('RIDER'), published: approvedVersion(), versions: [approvedVersion()] })
      renderEditor('riders')
      await loaded()
      expect(screen.getByText('Approved 10/12/2026 12:00 by Maria Papa (maria)')).toBeInTheDocument()
    })

    it('lists every approved version with its date and approver, newest first, and opens its text in place', async () => {
      const newer = approvedVersion({ id: 'v-new', approvedAt: '2026-12-12T10:00:00.000Z', approvedBy: 'Nikos (nikos)', showAgain: true })
      const older = approvedVersion({ contentEn: 'The first wording' })
      setNotice({ ...emptyNotice('RIDER'), published: newer, versions: [newer, older] })
      renderEditor('riders')
      await loaded()
      const items = within(versionsCard()).getAllByRole('listitem')
      expect(items).toHaveLength(2)
      const first = present(items[0])
      const second = present(items[1])
      for (const part of ['12/12/2026', '12:00', 'Nikos (nikos)', 'Readers see this one', 'shown to everyone again']) {
        expect(first).toHaveTextContent(part)
      }
      for (const part of ['10/12/2026', '12:00', 'Maria Papa (maria)']) expect(second).toHaveTextContent(part)
      expect(second).not.toHaveTextContent('Readers see this one')
      expect(second).not.toHaveTextContent('shown to everyone again')
      // Both languages, closed until the admin opens them.
      const details = present(second.querySelector('details'))
      expect(details).not.toHaveAttribute('open')
      expect(details).toHaveTextContent('Ελληνικό κείμενο')
      expect(details).toHaveTextContent('The first wording')
      fireEvent.click(within(second).getByText('Show the text'))
      expect(details).toHaveAttribute('open')
    })

    it('saves a draft: both texts go to the server, with the draft’s updatedAt so another admin’s change is caught', async () => {
      routes['PUT /RIDER/draft'] = () => reply(200, version({ contentEn: 'English text, edited', updatedAt: '2026-12-02T08:00:00.000Z' }))
      renderEditor('riders')
      await loaded()
      fireEvent.change(englishBox(), { target: { value: 'English text, edited' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
      await waitFor(() => expect(callsTo('PUT /RIDER/draft')).toHaveLength(1))
      expect(callsTo('PUT /RIDER/draft')[0]).toEqual({
        contentEl: 'Ελληνικό κείμενο',
        contentEn: 'English text, edited',
        // The draft was never approved over anything, so the page started from no published version.
        basedOnVersionId: null,
        updatedAt: '2026-12-01T08:00:00.000Z',
      })
      await waitFor(() => expect(mockToast).toHaveBeenCalled())
    })

    it('sends no updatedAt (but the version it started from) when there was no draft yet', async () => {
      setNotice(emptyNotice('RIDER'))
      routes['PUT /RIDER/draft'] = () => reply(200, version({ contentEl: 'Νέο', contentEn: 'New' }))
      renderEditor('riders')
      await loaded()
      fireEvent.change(greekBox(), { target: { value: 'Νέο' } })
      fireEvent.change(englishBox(), { target: { value: 'New' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
      await waitFor(() => expect(callsTo('PUT /RIDER/draft')).toHaveLength(1))
      expect(callsTo('PUT /RIDER/draft')[0]).toEqual({ contentEl: 'Νέο', contentEn: 'New', basedOnVersionId: null })
    })

    it('keeps Approve off while there are unsaved changes, so only saved text is approved', async () => {
      renderEditor('riders')
      await loaded()
      expectOn('Approve')
      fireEvent.change(englishBox(), { target: { value: 'something else' } })
      expectOff('Approve')
      expect(screen.getByText('Save before approving.')).toBeInTheDocument()
      fireEvent.click(button('Approve'))
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    describe('approving', () => {
      const approveAnswer = () => reply(200, approvedVersion({ id: 'v-1' }))

      it('a first approval sends showAgain false and offers no tick (everyone sees it once anyway)', async () => {
        routes['POST /RIDER/approve'] = approveAnswer
        renderEditor('riders')
        await loaded()
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).queryByRole('checkbox')).toBeNull()
        expect(within(dialog).getByText(/see it once, the next time/)).toBeInTheDocument()
        fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
        await waitFor(() => expect(callsTo('POST /RIDER/approve')).toHaveLength(1))
        expect(callsTo('POST /RIDER/approve')[0]).toEqual({
          draftId: 'v-1',
          updatedAt: '2026-12-01T08:00:00.000Z',
          showAgain: false,
        })
      })

      describe('after a first approval', () => {
        beforeEach(() => {
          const old = approvedVersion()
          setNotice({
            ...emptyNotice('RIDER'),
            draft: version({ id: 'v-draft', updatedAt: '2026-12-11T08:00:00.000Z' }),
            published: old,
            versions: [old],
          })
          routes['POST /RIDER/approve'] = approveAnswer
        })

        it('offers "Show this to everyone again", unticked, and sends showAgain false when left alone', async () => {
          renderEditor('riders')
          await loaded()
          fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
          const dialog = await screen.findByRole('dialog')
          expect(within(dialog).getByLabelText('Show this to everyone again')).not.toBeChecked()
          fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
          await waitFor(() => expect(callsTo('POST /RIDER/approve')).toHaveLength(1))
          expect(callsTo('POST /RIDER/approve')[0]).toEqual({
            draftId: 'v-draft',
            updatedAt: '2026-12-11T08:00:00.000Z',
            showAgain: false,
          })
        })

        it('sends showAgain true when the tick is set', async () => {
          renderEditor('riders')
          await loaded()
          fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
          const dialog = await screen.findByRole('dialog')
          fireEvent.click(within(dialog).getByLabelText('Show this to everyone again'))
          fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
          await waitFor(() => expect(callsTo('POST /RIDER/approve')).toHaveLength(1))
          expect(callsTo('POST /RIDER/approve')[0].showAgain).toBe(true)
        })

        it('offers the tick to restaurants too', async () => {
          const old = approvedVersion({ audience: 'RESTAURANT' })
          setNotice({ ...emptyNotice('RESTAURANT'), draft: version({ audience: 'RESTAURANT' }), published: old, versions: [old] })
          renderEditor('restaurants')
          await loaded()
          fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
          const dialog = await screen.findByRole('dialog')
          expect(within(dialog).getByLabelText('Show this to everyone again')).toBeInTheDocument()
        })

        it('never offers the tick for the customers’ notice, and sends showAgain false', async () => {
          const old = approvedVersion({ audience: 'CUSTOMER' })
          setNotice({ ...emptyNotice('CUSTOMER'), draft: version({ id: 'v-c', audience: 'CUSTOMER' }), published: old, versions: [old] })
          routes['POST /CUSTOMER/approve'] = approveAnswer
          renderEditor('customers')
          await loaded()
          fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
          const dialog = await screen.findByRole('dialog')
          expect(within(dialog).queryByRole('checkbox')).toBeNull()
          fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
          await waitFor(() => expect(callsTo('POST /CUSTOMER/approve')).toHaveLength(1))
          expect(callsTo('POST /CUSTOMER/approve')[0].showAgain).toBe(false)
        })
      })
    })

    describe('someone else changed the notice meanwhile (409)', () => {
      const typeAndSave = async () => {
        routes['PUT /RIDER/draft'] = () => refusal(409, 'NOTICE_CHANGED')
        renderEditor('riders')
        await loaded()
        fireEvent.change(englishBox(), { target: { value: 'MY OWN EDIT' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
        await screen.findByRole('alert')
      }

      it('says so, and keeps what the admin typed instead of overwriting it', async () => {
        await typeAndSave()
        expect(screen.getByRole('alert')).toHaveTextContent('Someone else changed or approved this notice meanwhile.')
        expect(englishBox().value).toBe('MY OWN EDIT')
        expect(callsTo('PUT /RIDER/draft')).toHaveLength(1)
      })

      it('offers to load the latest, saying the admin’s changes are dropped, and does so only on the click', async () => {
        await typeAndSave()
        // The server now holds another admin's text.
        setNotice({
          ...emptyNotice('RIDER'),
          draft: version({ contentEn: 'THEIR TEXT', updatedAt: '2026-12-03T08:00:00.000Z' }),
        })
        const latest = screen.getByRole('button', { name: 'Load the latest (your changes here are dropped)' })
        expect(englishBox().value).toBe('MY OWN EDIT')
        fireEvent.click(latest)
        await waitFor(() => expect(englishBox().value).toBe('THEIR TEXT'))
        expect(screen.queryByRole('alert')).toBeNull()
      })

      it('says it in Greek for a Greek reader', async () => {
        routes['PUT /RIDER/draft'] = () => refusal(409, 'NOTICE_CHANGED')
        renderEditor('riders', 'el')
        const el = (await screen.findByLabelText('Ελληνικά (Markdown)')) as HTMLTextAreaElement
        fireEvent.change(el, { target: { value: 'ΔΙΚΗ ΜΟΥ ΑΛΛΑΓΗ' } })
        fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση προσχεδίου' }))
        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('Κάποιος άλλος άλλαξε ή ενέκρινε αυτή την ενημέρωση')
        expect(screen.getByRole('button', { name: 'Φόρτωση του τελευταίου (οι αλλαγές σας εδώ χάνονται)' })).toBeInTheDocument()
      })

      it('offers no "load the latest" for a failure that is not a 409', async () => {
        routes['PUT /RIDER/draft'] = () => refusal(500, 'SOMETHING_ELSE')
        renderEditor('riders')
        await loaded()
        fireEvent.change(englishBox(), { target: { value: 'edit' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
        await screen.findByRole('alert')
        expect(screen.queryByRole('button', { name: /Load the latest/ })).toBeNull()
      })
    })

    describe('the editor starts from the server’s answer, not from a cached one (review of slice 4)', () => {
      it('with an older answer in the cache and a newer one coming, the boxes show the newer text', async () => {
        setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEl: 'ΠΑΛΙΟ', contentEn: 'OLD TEXT' }) })
        const first = renderEditor('riders')
        await loaded()
        expect(englishBox().value).toBe('OLD TEXT')
        first.unmount()

        // A colleague saved a newer draft; the answer for the second visit is held back until the test lets it go.
        setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEl: 'ΝΕΟ', contentEn: 'NEWER TEXT', updatedAt: '2026-12-05T08:00:00.000Z' }) })
        let release: () => void = () => undefined
        const gate = new Promise<void>((resolve) => (release = resolve))
        routes['GET '] = () => gate.then(() => reply(200, answer))
        // Wait a moment so the cached answer is clearly older than the second visit.
        await new Promise((resolve) => setTimeout(resolve, 20))
        renderEditor('riders', 'en', first.store)

        // While the fresh answer is on its way the old text must not be drawn into the boxes.
        expect(await screen.findByText('Loading…')).toBeInTheDocument()
        expect(screen.queryByLabelText('English (Markdown)')).toBeNull()
        release()
        await loaded()
        expect(englishBox().value).toBe('NEWER TEXT')
        expect(greekBox().value).toBe('ΝΕΟ')
      })

      it('text typed in the boxes survives a later background refetch', async () => {
        const { store } = renderEditor('riders')
        await loaded()
        fireEvent.change(englishBox(), { target: { value: 'MY OWN EDIT' } })
        setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEn: 'SERVER NEWER', updatedAt: '2026-12-06T08:00:00.000Z' }) })
        const before = mockFetch.mock.calls.length
        // Ask RTK Query for the answer again, the way a save elsewhere on the page would.
        await store.dispatch(api.util.invalidateTags([Tags.privacyNotices]))
        await waitFor(() => expect(mockFetch.mock.calls.length).toBeGreaterThan(before))
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(englishBox().value).toBe('MY OWN EDIT')
      })
    })

    describe('a save names the approved version the page started from (basedOnVersionId)', () => {
      const saveEdit = async () => {
        fireEvent.change(englishBox(), { target: { value: 'an edit' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
        await waitFor(() => expect(callsTo('PUT /RIDER/draft').length).toBeGreaterThan(0))
        return callsTo('PUT /RIDER/draft').slice(-1)[0]
      }

      it('sends the id of the published version the page opened on', async () => {
        const old = approvedVersion({ id: 'v-published' })
        setNotice({ ...emptyNotice('RIDER'), draft: version({ id: 'v-draft' }), published: old, versions: [old] })
        routes['PUT /RIDER/draft'] = () => reply(200, version({ id: 'v-draft' }))
        renderEditor('riders')
        await loaded()
        expect((await saveEdit()).basedOnVersionId).toBe('v-published')
      })

      it('sends it with no draft too (the case this field exists for)', async () => {
        const old = approvedVersion({ id: 'v-published' })
        setNotice({ ...emptyNotice('RIDER'), published: old, versions: [old] })
        routes['PUT /RIDER/draft'] = () => reply(200, version({ id: 'v-new-draft' }))
        renderEditor('riders')
        await loaded()
        const body = await saveEdit()
        expect(body.basedOnVersionId).toBe('v-published')
        expect(body).not.toHaveProperty('updatedAt')
      })

      it('sends null when nothing was ever approved', async () => {
        routes['PUT /RIDER/draft'] = () => reply(200, version())
        renderEditor('riders')
        await loaded()
        expect((await saveEdit()).basedOnVersionId).toBeNull()
      })

      it('after "Load the latest" sends the latest published id, not the one the page opened on', async () => {
        const old = approvedVersion({ id: 'v-published' })
        setNotice({ ...emptyNotice('RIDER'), draft: version({ id: 'v-draft' }), published: old, versions: [old] })
        routes['PUT /RIDER/draft'] = () => refusal(409, 'NOTICE_CHANGED')
        renderEditor('riders')
        await loaded()
        fireEvent.change(englishBox(), { target: { value: 'mine' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
        await screen.findByRole('alert')
        // A colleague approved a newer version meanwhile.
        const newer = approvedVersion({ id: 'v-newer', contentEn: 'Colleague text' })
        setNotice({ ...emptyNotice('RIDER'), published: newer, versions: [newer, old] })
        fireEvent.click(screen.getByRole('button', { name: /Load the latest/ }))
        await waitFor(() => expect(englishBox().value).toBe('Colleague text'))
        routes['PUT /RIDER/draft'] = () => reply(200, version({ id: 'v-after' }))
        expect((await saveEdit()).basedOnVersionId).toBe('v-newer')
      })

      it('after this page’s own approval sends the version just approved', async () => {
        const old = approvedVersion({ id: 'v-published' })
        setNotice({ ...emptyNotice('RIDER'), draft: version({ id: 'v-draft' }), published: old, versions: [old] })
        routes['POST /RIDER/approve'] = () => reply(200, approvedVersion({ id: 'v-draft' }))
        routes['PUT /RIDER/draft'] = () => reply(200, version({ id: 'v-next-draft' }))
        renderEditor('riders')
        await loaded()
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
        const dialog = await screen.findByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
        await waitFor(() => expect(callsTo('POST /RIDER/approve')).toHaveLength(1))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        const body = await saveEdit()
        expect(body.basedOnVersionId).toBe('v-draft')
        expect(body).not.toHaveProperty('updatedAt')
      })
    })

    describe('approving: a refusal because someone else changed the notice (409)', () => {
      const approveRefused = async (status: number, code: string) => {
        routes['POST /RIDER/approve'] = () => refusal(status, code)
        renderEditor('riders')
        await loaded()
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
        const dialog = await screen.findByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
      }

      it('closes the dialog, says why, and offers "Load the latest"', async () => {
        await approveRefused(409, 'NOTICE_CHANGED')
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(screen.getByRole('alert')).toHaveTextContent('Someone else changed or approved this notice meanwhile.')
        expect(screen.getByRole('button', { name: 'Load the latest (your changes here are dropped)' })).toBeInTheDocument()
        expect(mockToast).not.toHaveBeenCalled()
      })

      it('"Load the latest" then starts again from what the server holds', async () => {
        await approveRefused(409, 'NOTICE_CHANGED')
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEn: 'THEIR TEXT', updatedAt: '2026-12-03T08:00:00.000Z' }) })
        fireEvent.click(screen.getByRole('button', { name: /Load the latest/ }))
        await waitFor(() => expect(englishBox().value).toBe('THEIR TEXT'))
        expect(screen.queryByRole('alert')).toBeNull()
      })

      it('another error keeps the dialog open and offers no "Load the latest"', async () => {
        await approveRefused(500, 'SOMETHING_ELSE')
        const dialog = await screen.findByRole('dialog')
        expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Load the latest/ })).toBeNull()
      })
    })

    describe('after a successful approval', () => {
      it('puts focus on the versions card, not on the body of the page', async () => {
        routes['POST /RIDER/approve'] = () => reply(200, approvedVersion({ id: 'v-1' }))
        renderEditor('riders')
        await loaded()
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
        const dialog = await screen.findByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
        await waitFor(() => expect(mockToast).toHaveBeenCalled())
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        await waitFor(() => expect(versionsCard()).toHaveFocus())
      })
    })

    describe('the preview says which Markdown is supported', () => {
      it('in English', async () => {
        renderEditor('riders')
        await loaded()
        expect(screen.getByText(/Use headings \(#\), paragraphs, lists \(-\), bold/)).toBeInTheDocument()
      })

      it('in Greek', async () => {
        renderEditor('riders', 'el')
        await screen.findByLabelText('Ελληνικά (Markdown)')
        expect(screen.getByText(/Γράψτε με επικεφαλίδες \(#\)/)).toBeInTheDocument()
      })
    })

    it('says there is no such notice for an unknown address', async () => {
      renderEditor('nope')
      expect(await screen.findByText('There is no such notice.')).toBeInTheDocument()
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('AC-23: markers', () => {
    const withText = (contentEl: string, contentEn: string) =>
      setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEl, contentEn }) })

    it('fills each marker in the preview with the live value of that language', async () => {
      withText('Γράψτε στο {{privacyEmail}} — {{privacyControllerName}}', 'Write to {{privacyEmail}} — {{privacyControllerName}}')
      renderEditor('riders')
      await loaded()
      // The preview starts in Greek.
      expect(screen.getByTestId('markdown')).toHaveTextContent('Γράψτε στο privacy@volos.coop — Συνεταιρισμός Βόλου')
      showTab(/^English/)
      expect(screen.getByTestId('markdown')).toHaveTextContent('Write to privacy@volos.coop — Volos Co-op')
    })

    it('leaves a marker without a value written as it is in the preview, so the gap shows', async () => {
      withText('Τηλ. {{privacyPhone}} {{nope}}', 'Call {{privacyPhone}} {{nope}}')
      renderEditor('riders')
      await loaded()
      expect(screen.getByTestId('markdown')).toHaveTextContent('Τηλ. {{privacyPhone}} {{nope}}')
    })

    it('warns while writing about a marker that does not exist and one whose setting is empty', async () => {
      withText('Α {{privacyEmial}}', 'B {{privacyPhone}}')
      renderEditor('riders')
      await loaded()
      const status = screen.getByRole('status')
      expect(status).toHaveTextContent('{{privacyEmial}} does not exist. Correct it or remove it.')
      expect(status).toHaveTextContent('{{privacyPhone}} has no value yet.')
      expect(within(status).getByRole('link', { name: 'Fill it in on Instance configuration (opens in a new tab)' })).toHaveAttribute(
        'href',
        '/instance-configuration#privacy',
      )
      expect(within(status).getByRole('link', { name: /^Fill it in/ })).toHaveAttribute('target', '_blank')
    })

    it('does not warn when every marker exists and has a value', async () => {
      withText('{{privacyEmail}}', '{{privacyEmail}}')
      renderEditor('riders')
      await loaded()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('lists every marker with what it says now, and marks an empty one', async () => {
      renderEditor('riders')
      await loaded()
      expect(screen.getByText('{{privacyEmail}}')).toBeInTheDocument()
      expect(screen.getByText('{{privacyPhone}}').nextElementSibling).toHaveTextContent('Empty')
      expect(screen.getByText('{{privacyControllerName}}').nextElementSibling).toHaveTextContent('Συνεταιρισμός Βόλου')
      expect(screen.getByRole('link', { name: 'Change the values on Instance configuration (opens in a new tab)' })).toHaveAttribute(
        'href',
        '/instance-configuration#privacy',
      )
      expect(screen.getByRole('link', { name: /^Change the values/ })).toHaveAttribute('target', '_blank')
    })

    describe('approval refused (400): the page shows the server’s reason, naming the marker, in the admin’s language', () => {
      const approveAndRead = async (code: string, params: Record<string, unknown> | undefined, language: 'en' | 'el') => {
        routes['POST /RIDER/approve'] = () => refusal(400, code, params)
        renderEditor('riders', language)
        const box = await screen.findByLabelText(language === 'en' ? 'Greek (Markdown)' : 'Ελληνικά (Markdown)')
        expect(box).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: language === 'en' ? 'Approve' : 'Έγκριση' }))
        const dialog = await screen.findByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: language === 'en' ? 'Approve' : 'Έγκριση' }))
        return within(dialog).findByRole('alert')
      }

      it('an unknown marker, in English', async () => {
        const alert = await approveAndRead('NOTICE_MARKER_UNKNOWN', { marker: '{{privacyEmial}}' }, 'en')
        expect(alert).toHaveTextContent('The marker {{privacyEmial}} does not exist. Correct it or remove it.')
      })

      it('an unknown marker, in Greek', async () => {
        const alert = await approveAndRead('NOTICE_MARKER_UNKNOWN', { marker: '{{privacyEmial}}' }, 'el')
        expect(alert).toHaveTextContent('Το πεδίο {{privacyEmial}} δεν υπάρχει.')
        expect(alert).not.toHaveTextContent('server English')
      })

      it('a marker whose setting is empty, naming it and sending the admin to Instance configuration', async () => {
        const alert = await approveAndRead('NOTICE_MARKER_EMPTY', { marker: '{{privacyPhone}}' }, 'en')
        expect(alert).toHaveTextContent('The marker {{privacyPhone}} has no value yet. Fill it in on Instance configuration first.')
      })

      it('a blank language', async () => {
        const alert = await approveAndRead('NOTICE_GREEK_BLANK', undefined, 'en')
        expect(alert).toHaveTextContent('The Greek text is empty. Write both before approving.')
      })

      it('keeps the dialog open after a refusal, so nothing looks approved', async () => {
        await approveAndRead('NOTICE_MARKER_UNKNOWN', { marker: '{{x}}' }, 'en')
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(mockToast).not.toHaveBeenCalled()
      })
    })
  })

  describe('spec 0104, AC-6: the head of the page and its loading', () => {
    it('has the way back to Privacy, the title, who approved it under it, then Save draft and Approve', async () => {
      setNotice({ ...emptyNotice('RIDER'), published: approvedVersion(), versions: [approvedVersion()] })
      renderEditor('riders')
      await loaded()
      expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
      const title = screen.getByRole('heading', { level: 1 })
      const line = screen.getByText('Approved 10/12/2026 12:00 by Maria Papa (maria)')
      const follows = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
      expect(follows(title, line)).toBe(true)
      expect(follows(line, button('Save draft'))).toBe(true)
      expect(follows(button('Save draft'), button('Approve'))).toBe(true)
      expect(follows(button('Approve'), greekBox())).toBe(true)
    })

    it('names the approval without an admin when that admin is gone', async () => {
      const gone = approvedVersion({ approvedBy: null })
      setNotice({ ...emptyNotice('RIDER'), published: gone, versions: [gone] })
      renderEditor('riders')
      await loaded()
      expect(screen.getByText('Approved 10/12/2026 12:00')).toBeInTheDocument()
      expect(within(versionsCard()).getAllByRole('listitem')).toHaveLength(1)
      expect(versionsCard()).not.toHaveTextContent('null')
    })

    it('says there is no approved version yet', async () => {
      renderEditor('riders')
      await loaded()
      expect(versionsCard()).toHaveTextContent('None yet.')
    })

    it.each([
      ['en', 'There is no such notice.', 'Privacy', /Try again/],
      ['el', 'Δεν υπάρχει τέτοια ενημέρωση.', 'Απόρρητο', /Δοκιμάστε ξανά|Δοκιμή ξανά|Ξανά/],
    ] as const)('a wrong address says so without Try again (%s)', async (language, sentence, _back, retry) => {
      renderEditor('nope', language)
      expect(await screen.findByText(sentence)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: retry })).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
      expect(screen.queryByRole('textbox')).toBeNull()
    })

    it('a failed load says so with Try again, and after it works the keyboard’s place is not lost', async () => {
      routes['GET '] = fails
      renderEditor('riders')
      expect(await screen.findByRole('alert')).toHaveTextContent('The notices could not be loaded.')
      expect(screen.queryByRole('textbox')).toBeNull()
      delete routes['GET ']
      button('Try again').focus()
      fireEvent.click(button('Try again'))
      await loaded()
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
      expect(document.activeElement).not.toBe(document.body)
      expect(document.activeElement).toContainElement(screen.getByLabelText('Greek (Markdown)'))
    })

    it('when the fresh load fails, an older answer in memory never opens the editor', async () => {
      const first = renderEditor('riders')
      await loaded()
      first.unmount()
      routes['GET '] = fails
      await pause()
      renderEditor('riders', 'en', first.store)

      expect(await screen.findByRole('alert')).toHaveTextContent('The notices could not be loaded.')
      expect(button('Try again')).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryByRole('tab')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
      // Not the yellow line over an old answer.
      expect(screen.queryByRole('status')).toBeNull()

      delete routes['GET ']
      setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEl: 'ΝΕΟ' }) })
      fireEvent.click(button('Try again'))
      await loaded()
      expect(greekBox().value).toBe('ΝΕΟ')
    })

    it('a refresh that fails after the editor opened keeps the editor and the typed text, with a yellow line', async () => {
      renderEditor('riders')
      await loaded()
      fireEvent.change(greekBox(), { target: { value: 'ΔΙΚΟ ΜΟΥ' } })
      routes['GET '] = fails
      leaveAndComeBack()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument())
      expect(screen.getByRole('status')).toContainElement(button('Try again'))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(greekBox().value).toBe('ΔΙΚΟ ΜΟΥ')

      delete routes['GET ']
      button('Try again').focus()
      fireEvent.click(button('Try again'))
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull())
      expect(document.activeElement).not.toBe(document.body)
      expect(greekBox().value).toBe('ΔΙΚΟ ΜΟΥ')
    })
  })

  describe('spec 0104, AC-7: changes that wait for approval', () => {
    const note = () => screen.queryByRole('note')

    it('are said in a note when there is a draft over an approved text', async () => {
      setNotice({ ...emptyNotice('RIDER'), draft: version({ id: 'd' }), published: approvedVersion(), versions: [approvedVersion()] })
      renderEditor('riders')
      await loaded()
      expect(note()).toHaveTextContent('Changes wait for approval.')
    })

    it('are not said for a first draft', async () => {
      renderEditor('riders')
      await loaded()
      expect(note()).toBeNull()
    })

    it('are not said when nothing waits', async () => {
      setNotice({ ...emptyNotice('RIDER'), published: approvedVersion(), versions: [approvedVersion()] })
      renderEditor('riders')
      await loaded()
      expect(note()).toBeNull()
    })
  })

  describe('spec 0104, AC-8: one set of tabs', () => {
    it('turns the text box and the preview together, and keeps what was typed in both', async () => {
      routes['PUT /RIDER/draft'] = () => reply(200, version())
      renderEditor('riders')
      await loaded()
      expect(screen.getAllByRole('tablist')).toHaveLength(1)
      expect(screen.queryByLabelText('English (Markdown)')).toBeNull()

      fireEvent.change(greekBox(), { target: { value: 'ΝΕΑ ΕΛΛΗΝΙΚΑ' } })
      expect(screen.getByTestId('markdown')).toHaveTextContent('ΝΕΑ ΕΛΛΗΝΙΚΑ')
      fireEvent.change(englishBox(), { target: { value: 'NEW ENGLISH' } })
      expect(screen.queryByLabelText('Greek (Markdown)')).toBeNull()
      expect(screen.getByTestId('markdown')).toHaveTextContent('NEW ENGLISH')
      expect(screen.getByTestId('markdown')).not.toHaveTextContent('ΝΕΑ ΕΛΛΗΝΙΚΑ')
      expect(greekBox().value).toBe('ΝΕΑ ΕΛΛΗΝΙΚΑ')
      expect(screen.getByTestId('markdown')).toHaveTextContent('ΝΕΑ ΕΛΛΗΝΙΚΑ')
      expect(englishBox().value).toBe('NEW ENGLISH')

      fireEvent.click(button('Save draft'))
      await waitFor(() => expect(callsTo('PUT /RIDER/draft')).toHaveLength(1))
      expect(callsTo('PUT /RIDER/draft')[0]).toMatchObject({ contentEl: 'ΝΕΑ ΕΛΛΗΝΙΚΑ', contentEn: 'NEW ENGLISH' })
    })

    it.each([
      ['a blank text', '   '],
      ['a marker that does not exist', 'A {{nope}}'],
      ['a marker without a value', 'A {{privacyPhone}}'],
    ])('marks the tab that is not on show for %s, in words too', async (_what, english) => {
      setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEn: english }) })
      renderEditor('riders')
      await loaded()
      const englishTab = screen.getByRole('tab', { name: /^English ?, has something to correct$/ })
      expect(englishTab.querySelector('svg')).not.toBeNull()
      expect(screen.getByRole('tab', { name: 'Greek' }).querySelector('svg')).toBeNull()
      // On show, the text speaks for itself.
      showTab(/^English/)
      expect(screen.getByRole('tab', { name: 'English' }).querySelector('svg')).toBeNull()
      expect(screen.getByRole('tab', { name: 'Greek' })).toBeInTheDocument()
    })

    it('says the tab warning in Greek', async () => {
      setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEn: '' }) })
      renderEditor('riders', 'el')
      await screen.findByLabelText('Ελληνικά (Markdown)')
      expect(screen.getByRole('tab', { name: /^Αγγλικά ?, έχει κάτι για διόρθωση$/ })).toBeInTheDocument()
    })
  })

  describe('spec 0104, AC-9: what stops an approval', () => {
    const box = () => screen.getByRole('status')
    const withText = (contentEl: string, contentEn: string) =>
      setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEl, contentEn }) })

    it.each([
      ['a blank language', 'Α', '  ', 'The English text is empty.'],
      ['a marker that does not exist', 'Α {{nope}}', 'B', '{{nope}} does not exist.'],
      ['a marker without a value', 'Α', 'B {{privacyPhone}}', '{{privacyPhone}} has no value yet.'],
    ])('%s: said in the yellow box above the text, and Approve refuses', async (_what, el, en, words) => {
      withText(el, en)
      renderEditor('riders')
      await loaded()
      expect(box()).toHaveTextContent(words)
      expect(box().compareDocumentPosition(screen.getByLabelText('Greek (Markdown)'))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expectOff('Approve')
      fireEvent.click(button('Approve'))
      await pause()
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(callsTo('POST /RIDER/approve')).toHaveLength(0)
    })

    it('names the language of a problem only when its text is not on show', async () => {
      withText('Α {{greekOnly}}', 'B {{englishOnly}}')
      renderEditor('riders')
      await loaded()
      const line = (marker: string) => within(box()).getByText(new RegExp(marker))
      expect(line('greekOnly')).not.toHaveTextContent('(Greek)')
      expect(line('englishOnly')).toHaveTextContent('{{englishOnly}} does not exist. Correct it or remove it. (English)')
      showTab(/^English/)
      expect(line('greekOnly')).toHaveTextContent('(Greek)')
      expect(line('englishOnly')).not.toHaveTextContent('(English)')
    })

    // The sentence about a blank text names its language, so nothing in brackets follows it.
    const onlyLine = () => present(box().querySelector('p')).textContent

    it('says a blank text of the other language once, with no language in brackets after it', async () => {
      withText('Α', '')
      renderEditor('riders')
      await loaded()
      expect(box().querySelectorAll('p')).toHaveLength(1)
      expect(onlyLine()).toBe('The English text is empty.')
      // And the same words while that text is on show.
      showTab(/^English/)
      expect(onlyLine()).toBe('The English text is empty.')
    })

    it('names a blank language in Greek, once', async () => {
      withText('Α', '')
      renderEditor('riders', 'el')
      await screen.findByLabelText('Ελληνικά (Markdown)')
      expect(box().querySelectorAll('p')).toHaveLength(1)
      expect(onlyLine()).toBe('Το κείμενο στα Αγγλικά είναι κενό.')
    })

    it('follows the typing: it comes and goes as the text changes', async () => {
      renderEditor('riders')
      await loaded()
      expect(screen.queryByRole('status')).toBeNull()
      fireEvent.change(greekBox(), { target: { value: '' } })
      expect(box()).toHaveTextContent('The Greek text is empty.')
      fireEvent.change(greekBox(), { target: { value: 'Πάλι' } })
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('reads the values again when the browser tab comes back, and leaves the typed text alone', async () => {
      withText('Α {{privacyPhone}}', 'B')
      renderEditor('riders')
      await loaded()
      fireEvent.change(englishBox(), { target: { value: 'MY OWN EDIT' } })
      showTab(/^Greek/)
      expect(box()).toHaveTextContent('has no value yet.')
      expect(callsTo('GET ')).toHaveLength(1)

      // Meanwhile the number was filled in under Settings, and a colleague saved another draft.
      withText('ΑΛΛΟ', 'THEIR TEXT')
      answer.markers = markers.map((marker) =>
        marker.name === 'privacyPhone' ? { name: marker.name, el: '24210 00000', en: '24210 00000' } : marker,
      )
      setVisibility('hidden')
      await pause()
      expect(callsTo('GET ')).toHaveLength(1)
      setVisibility('visible')
      await waitFor(() => expect(screen.getByTestId('markdown')).toHaveTextContent('Α 24210 00000'))
      expect(callsTo('GET ')).toHaveLength(2)
      expect(greekBox().value).toBe('Α {{privacyPhone}}')
      expect(englishBox().value).toBe('MY OWN EDIT')
    })
  })

  describe('spec 0104, AC-10: Approve and Save when they are off', () => {
    it('Save with nothing to save is off and sends nothing', async () => {
      renderEditor('riders')
      await loaded()
      expectOff('Save draft')
      fireEvent.click(button('Save draft'))
      await pause()
      expect(callsTo('PUT /RIDER/draft')).toHaveLength(0)
      fireEvent.change(englishBox(), { target: { value: 'changed' } })
      expectOn('Save draft')
    })

    it('says under the head that there is nothing to approve, and refuses', async () => {
      setNotice({ ...emptyNotice('RIDER'), published: approvedVersion(), versions: [approvedVersion()] })
      renderEditor('riders')
      await loaded()
      expect(screen.getByText('No changes since the last approval.')).toBeInTheDocument()
      expectOff('Approve')
      fireEvent.click(button('Approve'))
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('says neither line when the draft can be approved', async () => {
      renderEditor('riders')
      await loaded()
      expect(screen.queryByText('Save before approving.')).toBeNull()
      expect(screen.queryByText('No changes since the last approval.')).toBeNull()
      expectOn('Approve')
    })

    it('Save keeps the keyboard’s place while it saves and after, and cannot be pressed twice', async () => {
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => (release = resolve))
      routes['PUT /RIDER/draft'] = () => gate.then(() => reply(200, version({ contentEn: 'changed' })))
      renderEditor('riders')
      await loaded()
      fireEvent.change(englishBox(), { target: { value: 'changed' } })
      const save = button('Save draft')
      save.focus()
      fireEvent.click(save)
      await waitFor(() => expect(save).toHaveTextContent('Saving'))
      expect(save).toHaveAttribute('aria-disabled', 'true')
      expect(save).toHaveFocus()
      expectOff('Approve')
      fireEvent.click(save)
      await pause()
      expect(callsTo('PUT /RIDER/draft')).toHaveLength(1)
      release()
      await waitFor(() => expect(save).toHaveTextContent('Save draft'))
      expect(save).toHaveAttribute('aria-disabled', 'true')
      expect(save).toHaveFocus()
    })

    it('Approve keeps the keyboard’s place when typing turns it off', async () => {
      renderEditor('riders')
      await loaded()
      const approve = button('Approve')
      approve.focus()
      fireEvent.change(greekBox(), { target: { value: 'άλλο' } })
      expectOff('Approve')
      expect(approve).toHaveFocus()
    })
  })

  describe('spec 0104, AC-11: two columns', () => {
    it('has the text and the markers in one, the preview and the approved versions in the other', async () => {
      renderEditor('riders')
      await loaded()
      const main = present(screen.getByRole('tablist').closest('.flex-col'))
      expect(main).toContainElement(screen.getByLabelText('Greek (Markdown)'))
      expect(main).toHaveTextContent('{{privacyEmail}}')
      const side = present(versionsCard().parentElement)
      expect(side).not.toBe(main)
      expect(side).toContainElement(screen.getByTestId('markdown'))
      expect(main).not.toContainElement(screen.getByTestId('markdown'))
      expect(main).not.toContainElement(versionsCard())
    })
  })

  describe('spec 0104, AC-12: the keyboard’s place when the approve dialog is closed without approving', () => {
    const openDialog = async () => {
      // As a real press does: the button has the keyboard's place when the dialog opens.
      button('Approve').focus()
      fireEvent.click(button('Approve'))
      return screen.findByRole('dialog')
    }
    const cancel = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    const escape = (dialog: HTMLElement) => fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' })

    it.each([
      ['Cancel', cancel],
      ['Escape', escape],
    ])('goes back to the Approve button after %s', async (_what, close) => {
      renderEditor('riders')
      await loaded()
      close(await openDialog())
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(button('Approve')).toHaveFocus())
      expect(callsTo('POST /RIDER/approve')).toHaveLength(0)
    })

    it('goes back to the Approve button on Cancel, also after an earlier try ended in a 409', async () => {
      routes['POST /RIDER/approve'] = () => refusal(409, 'NOTICE_CHANGED')
      renderEditor('riders')
      await loaded()
      fireEvent.click(within(await openDialog()).getByRole('button', { name: 'Approve' }))
      await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
      cancel(await openDialog())
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(button('Approve')).toHaveFocus())
    })
  })

  describe('spec 0104, AC-12: the Tab key goes from the open tab to the text box', () => {
    // jsdom does not move the keyboard's place on Tab, so this works out where a browser would go next: the first
    // element after this one, in page order, that the Tab key stops at.
    const nextStop = (from: HTMLElement) =>
      Array.from(document.querySelectorAll<HTMLElement>('a[href], button, input, textarea, select, summary, [tabindex]')).find(
        (element) =>
          element.tabIndex >= 0 &&
          !element.closest('[hidden]') &&
          Boolean(from.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING),
      )

    it.each([
      ['Greek', 'Greek (Markdown)'],
      ['English', 'English (Markdown)'],
    ])('with no stop on the panel between them (%s)', async (name, label) => {
      renderEditor('riders')
      await loaded()
      showTab(new RegExp(`^${name}`))
      const tab = screen.getByRole('tab', { name })
      act(() => tab.focus())
      expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex', '-1')
      expect(nextStop(tab)).toBe(screen.getByLabelText(label))
    })
  })

  describe('spec 0104, AC-12: the keyboard’s place after a 409', () => {
    const refuseApproval = async () => {
      routes['POST /RIDER/approve'] = () => refusal(409, 'NOTICE_CHANGED')
      renderEditor('riders')
      await loaded()
      showTab(/^English/)
      fireEvent.click(button('Approve'))
      const dialog = await screen.findByRole('dialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }

    it('moves to the red box after a 409 on approval', async () => {
      await refuseApproval()
      await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
      expect(screen.getByRole('alert')).toHaveTextContent('Someone else changed or approved this notice meanwhile.')
    })

    it('moves to the text box on show after "Load the latest"', async () => {
      await refuseApproval()
      setNotice({ ...emptyNotice('RIDER'), draft: version({ contentEn: 'THEIR TEXT', updatedAt: '2026-12-03T08:00:00.000Z' }) })
      const latest = screen.getByRole('button', { name: /Load the latest/ })
      latest.focus()
      fireEvent.click(latest)
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
      const box = screen.getByLabelText('English (Markdown)')
      expect(box).toHaveValue('THEIR TEXT')
      expect(box).toHaveFocus()
    })
  })
})
