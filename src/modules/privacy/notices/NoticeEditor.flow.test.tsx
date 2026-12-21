// Spec 0078, slice 4 (AC-22, AC-23): the privacy notice editor on the real store, the real RTK slice and the real SDK.
// Only the network (fetch) and the toast are replaced, so what these tests pin is what really reaches the server and
// what the admin really reads back.
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

const greekBox = () => screen.getByLabelText('Greek (Markdown)') as HTMLTextAreaElement
const englishBox = () => screen.getByLabelText('English (Markdown)') as HTMLTextAreaElement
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
  afterEach(() => jest.restoreAllMocks())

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
      const list = screen.getByText('Approved versions').closest('div')?.parentElement as HTMLElement
      const items = within(list).getAllByRole('listitem')
      expect(items).toHaveLength(2)
      expect(items[0]).toHaveTextContent('12/12/2026 12:00, by Nikos (nikos)')
      expect(items[0]).toHaveTextContent('readers see this one')
      expect(items[0]).toHaveTextContent('shown to everyone again')
      expect(items[1]).toHaveTextContent('10/12/2026 12:00, by Maria Papa (maria)')
      expect(items[1]).not.toHaveTextContent('readers see this one')
      expect(items[1]).toHaveTextContent('The first wording')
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
      const approve = screen.getByRole('button', { name: 'Approve' })
      expect(approve).toBeEnabled()
      fireEvent.change(englishBox(), { target: { value: 'something else' } })
      expect(approve).toBeDisabled()
      expect(screen.getByText('Save before approving.')).toBeInTheDocument()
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
        const button = screen.getByRole('button', { name: 'Load the latest (your changes here are dropped)' })
        expect(englishBox().value).toBe('MY OWN EDIT')
        fireEvent.click(button)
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
      it('puts focus on the status card, not on the body of the page', async () => {
        routes['POST /RIDER/approve'] = () => reply(200, approvedVersion({ id: 'v-1' }))
        renderEditor('riders')
        await loaded()
        fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
        const dialog = await screen.findByRole('dialog')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
        await waitFor(() => expect(mockToast).toHaveBeenCalled())
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        await waitFor(() => {
          const focused = document.activeElement as HTMLElement
          expect(focused).not.toBe(document.body)
          expect(focused).toHaveAttribute('tabindex', '-1')
          expect(focused).toHaveTextContent(/Approved|Not approved yet/)
        })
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
      fireEvent.click(screen.getByRole('button', { name: 'English' }))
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
      expect(within(status).getByRole('link', { name: 'Fill it in on Instance configuration' })).toHaveAttribute(
        'href',
        '/instance-configuration#privacy',
      )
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
      expect(screen.getByRole('link', { name: 'Change the values on Instance configuration' })).toHaveAttribute(
        'href',
        '/instance-configuration#privacy',
      )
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
})
