import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { ComplaintDetails } from './ComplaintDetails'
import { complaintApi } from '@/api/complaintApi'
import { authSlice } from '@/modules/auth/slices/authSlice'
import type { ComplaintAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'

// Spec 0075 (row 267, AC-2, AC-5) through the path the app uses: the Decide form, the real RTK Query
// mutation and the real hand edited SDK. Only `fetch` is replaced, so what is checked is the request the
// backend would receive and the refusal the admin would read.

const mockFetch = jest.fn()
jest.mock('../../api', () => {
  const actual = jest.requireActual('../../api')
  const { BackendAdminSdk: Sdk } = jest.requireActual('../../backend-admin-sdk')
  return {
    ...actual,
    prepareAdminSdk: (token: string) =>
      new Sdk({ basePath: 'http://localhost:3000', fetchApi: mockFetch, accessToken: () => token }),
  }
})

jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    return (
      <a href={typeof href === 'string' ? href : href?.pathname} {...rest}>
        {children}
      </a>
    )
  }
})

// No polling while the test runs.
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => false }))

const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (header: string) => (header.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone() {
      return this
    },
  }
}

const openComplaint: ComplaintAdminDto = {
  id: 'cmp-301',
  delivery: { id: 'del-301', pickupName: 'Taverna Ouzeri', createdAt: '2026-11-20T12:00:00Z' },
  filedBy: 'RESTAURANT',
  filerName: 'Nikos Manager',
  filerCourierId: null,
  filerPartnerId: 'p-1',
  about: 'RIDER',
  aboutCourierId: 'c-33',
  aboutCourierName: 'Panos Moped',
  aboutCourierDeactivated: false,
  category: 'FOOD_DAMAGED',
  text: 'Soup spilled inside the food bag.',
  hasPhoto: false,
  status: 'OPEN',
  createdAt: '2026-11-20T12:30:00Z',
  riderReply: 'The lid was already loose.',
  repliedAt: '2026-11-20T13:00:00Z',
  replyEnteredBy: null,
  replyEnteredForRider: false,
  finding: null,
  outcome: null,
  decidedAt: null,
  decidedBy: null,
  withdrawnReason: null,
  withdrawnAt: null,
  withdrawnBy: null,
}

// The server: the complaint (open until a decide succeeds), and the decide answer the test gives.
function serve(decideAnswer: (body: unknown) => ReturnType<typeof jsonResponse>) {
  let current: ComplaintAdminDto = openComplaint
  mockFetch.mockImplementation(async (url: string, init: RequestInit) => {
    if (url.endsWith('/api/admin/v1/complaints/cmp-301/decide') && init.method === 'POST') {
      const answer = decideAnswer(JSON.parse(init.body as string))
      if (answer.ok) current = (await answer.json()) as ComplaintAdminDto
      return answer
    }
    if (url.endsWith('/api/admin/v1/complaints/cmp-301') && init.method === 'GET') return jsonResponse(current)
    throw new Error(`unexpected request ${init.method} ${url}`)
  })
}

function renderPage(language: 'en' | 'el' = 'en') {
  const store = configureStore({
    reducer: { [complaintApi.reducerPath]: complaintApi.reducer, [authSlice.name]: authSlice.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(complaintApi.middleware),
    preloadedState: { auth: { accessToken: 'admin-token' } } as any,
  })
  return render(
    <Provider store={store}>
      <I18nextProvider i18n={createI18n(language)}>
        <ComplaintDetails complaintId="cmp-301" />
      </I18nextProvider>
    </Provider>
  )
}

const decideRequests = () =>
  mockFetch.mock.calls.filter(([url, init]) => String(url).endsWith('/decide') && init.method === 'POST')

async function decide(language: 'en' | 'el', findingWord: string, note?: string) {
  const card = await screen.findByTestId('complaint-decision')
  fireEvent.click(within(card).getByRole('radio', { name: findingWord }))
  if (note !== undefined) {
    fireEvent.change(within(card).getByLabelText(language === 'en' ? 'Note' : 'Σημείωμα'), { target: { value: note } })
  }
  const record = language === 'en' ? 'Record the decision' : 'Καταγραφή απόφασης'
  fireEvent.click(within(card).getByRole('button', { name: record }))
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: record }))
}

describe('Deciding a complaint with a finding, through the real mutation and SDK (spec 0075, row 267)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('No fault with an empty note posts exactly { finding: "NO_FAULT" }, then shows the finding word (AC-5)', async () => {
    serve((body) =>
      jsonResponse({
        ...openComplaint,
        status: 'DECIDED',
        finding: (body as { finding: string }).finding,
        outcome: null,
        decidedAt: '2026-11-20T15:00:00Z',
        decidedBy: 'Admin Maria',
      })
    )
    renderPage('en')

    await decide('en', 'No fault')

    await waitFor(() => expect(decideRequests()).toHaveLength(1))
    const [url, init] = decideRequests()[0]
    expect(url).toBe('http://localhost:3000/api/admin/v1/complaints/cmp-301/decide')
    // The note is left out of the body entirely, not sent as "" or null.
    expect(init.body).toBe('{"finding":"NO_FAULT"}')
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: 'Decision recorded.' }))
    // The page reads the complaint again and shows the finding.
    expect(await screen.findByTestId('complaint-finding')).toHaveTextContent('No fault')
  })

  it('Upheld with a note posts the finding and the trimmed note (AC-5)', async () => {
    serve(() =>
      jsonResponse({ ...openComplaint, status: 'DECIDED', finding: 'UPHELD', outcome: 'Seen on the camera.' })
    )
    renderPage('en')

    await decide('en', 'Upheld', '  Seen on the camera.  ')

    await waitFor(() => expect(decideRequests()).toHaveLength(1))
    expect(JSON.parse(decideRequests()[0][1].body)).toEqual({ finding: 'UPHELD', outcome: 'Seen on the camera.' })
  })

  it.each([
    ['en', 'COMPLAINT_FINDING', 'Choose a finding.'],
    ['el', 'COMPLAINT_FINDING', 'Επιλέξτε εύρημα.'],
    ['en', 'COMPLAINT_UPHELD_NOTE', 'An upheld complaint needs a note saying why.'],
    ['el', 'COMPLAINT_UPHELD_NOTE', 'Μια βάσιμη καταγγελία χρειάζεται σημείωμα με την αιτία.'],
    ['en', 'COMPLAINT_NOTE_LENGTH', 'Write the note in 1 to 1000 characters.'],
    ['el', 'COMPLAINT_NOTE_LENGTH', 'Γράψτε το σημείωμα σε 1 έως 1000 χαρακτήρες.'],
  ] as const)('(%s) a %s refusal is shown in the reader\'s language, and the form keeps the choice (AC-2)', async (language, code, sentence) => {
    // The backend's 400 body (ResponseFormatMiddleware), with the English sentence the backend throws.
    const english: Record<string, string> = {
      COMPLAINT_FINDING: 'Choose a finding.',
      COMPLAINT_UPHELD_NOTE: 'An upheld complaint needs a note saying why.',
      COMPLAINT_NOTE_LENGTH: 'Write the note in 1 to 1000 characters.',
    }
    serve(() => jsonResponse({ error: true, result: [{ code, message: english[code], statusCode: 400 }] }, 400))
    renderPage(language)

    await decide(language, language === 'en' ? 'Upheld' : 'Βάσιμη', 'A reason.')

    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: sentence, variant: 'destructive' }))
    // Nothing was recorded: the form is still there with the finding chosen.
    const card = screen.getByTestId('complaint-decision')
    expect(within(card).getByRole('radio', { name: language === 'en' ? 'Upheld' : 'Βάσιμη' })).toBeChecked()
    expect(within(card).queryByTestId('complaint-finding')).toBeNull()
  })
})
