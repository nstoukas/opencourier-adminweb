import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { RetentionJobAdminDto, RetentionRunsAdminDto } from '@/backend-admin-sdk'
import PrivacyPage from '../../pages/privacy'

// Spec 0078: the Privacy page's list of erasing jobs (AC-12) and the deliveries that wait for a case (AC-3).
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

const mockUseGetRetentionRunsQuery = jest.fn()
jest.mock('../../api/retentionRunApi', () => ({
  useGetRetentionRunsQuery: (arg: unknown, options: unknown) => mockUseGetRetentionRunsQuery(arg, options),
}))

// The page also draws the privacy notices card (slice 4); it has its own tests, so it draws nothing here.
jest.mock('../../modules/privacy/notices/PrivacyNoticesCard', () => ({ PrivacyNoticesCard: () => null }))

let mockPageVisible = true
jest.mock('../../hooks/usePageVisible', () => ({ usePageVisible: () => mockPageVisible }))

const job = (name: string, overrides: Partial<RetentionJobAdminDto> = {}): RetentionJobAdminDto => ({
  job: name,
  // 02:40 UTC is 04:40 in Athens in winter.
  lastSuccessAt: '2026-12-15T02:40:00.000Z',
  lastErasedCount: 3,
  warning: false,
  ...overrides,
})

const answer = (overrides: Partial<RetentionRunsAdminDto> = {}): RetentionRunsAdminDto => {
  const jobs = overrides.jobs ?? [job('customer-details-retention'), job('chat-retention')]
  return {
    jobs,
    warning: jobs.some((one) => one.warning),
    deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null },
    ...overrides,
  }
}

function given(data: RetentionRunsAdminDto | undefined, isError = false) {
  mockUseGetRetentionRunsQuery.mockReturnValue({ data, isError, isLoading: !data && !isError })
}

function renderPage(language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PrivacyPage />
    </I18nextProvider>
  )
}

// The row of the table that names the job, as its cells' texts.
const cellsOf = (name: string) =>
  within(screen.getByText(name).closest('tr') as HTMLElement)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

describe('Privacy page (spec 0078)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockPageVisible = true
    given(answer())
  })

  describe('the job list (AC-12)', () => {
    it('has one h1 and lists each job in words with its last success (Athens time), how many, and "On time"', () => {
      given(answer({ jobs: [job('customer-details-retention', { lastErasedCount: 1234 }), job('chat-retention', { lastErasedCount: 0 })] }))
      renderPage()

      expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Privacy'])
      const customer = cellsOf('Customer details on old deliveries')
      expect(customer[1]).toMatch(/15.*04:40/)
      expect(customer[2]).toBe('1,234')
      expect(customer[3]).toBe('On time')
      // 0 erased is a real answer, not a missing one.
      expect(cellsOf('Chat messages')[2]).toBe('0')
      // Nothing is wrong, so nothing warns.
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByText(/48 hours/)).toBeNull()
    })

    it('a job late for 48 hours is named in a warning and in its row, and only that job', () => {
      given(
        answer({
          jobs: [job('customer-details-retention', { warning: true, lastSuccessAt: '2026-12-12T02:40:00.000Z' }), job('chat-retention')],
        })
      )
      renderPage()

      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('An erasing job has stopped')
      expect(alert).toHaveTextContent('No success for 48 hours: Customer details on old deliveries.')
      expect(alert).not.toHaveTextContent('Chat messages')

      const late = cellsOf('Customer details on old deliveries')
      // Its last success is still shown, so the admin sees since when.
      expect(late[1]).toMatch(/12.*04:40/)
      expect(late[3]).toBe('No success for 48 hours')
      expect(cellsOf('Chat messages')[3]).toBe('On time')
    })

    it('two late jobs are counted and both named', () => {
      given(
        answer({ jobs: [job('customer-details-retention', { warning: true }), job('chat-retention', { warning: true })] })
      )
      renderPage()
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('2 erasing jobs have stopped')
      expect(alert).toHaveTextContent('Customer details on old deliveries, Chat messages')
    })

    it('a job that never ran says "Never" and waits for its first run, until 48 hours have passed', () => {
      given(answer({ jobs: [job('customer-details-retention', { lastSuccessAt: null, lastErasedCount: null })] }))
      const { unmount } = renderPage()
      expect(cellsOf('Customer details on old deliveries').slice(1)).toEqual(['Never', '—', 'Waiting for its first run'])
      expect(screen.queryByRole('alert')).toBeNull()
      unmount()

      given(answer({ jobs: [job('customer-details-retention', { lastSuccessAt: null, lastErasedCount: null, warning: true })] }))
      renderPage()
      expect(cellsOf('Customer details on old deliveries').slice(1)).toEqual(['Never', '—', 'No success for 48 hours'])
      expect(screen.getByRole('alert')).toHaveTextContent('An erasing job has stopped')
    })

    it('a job this page does not know yet still shows, under the server\'s own name', () => {
      given(answer({ jobs: [job('some-future-retention', { warning: true })] }))
      renderPage()
      expect(cellsOf('some-future-retention')[3]).toBe('No success for 48 hours')
      expect(screen.getByRole('alert')).toHaveTextContent('some-future-retention')
      expect(document.body).not.toHaveTextContent('privacy.jobs')
    })

    // The four jobs that existed, the seven of spec 0078 and the one of spec 0079 (AC-14), by the names the server
    // records them under.
    const ALL_JOBS = [
      'address-note-retention',
      'saved-customer-retention',
      'sos-location-retention',
      'chat-retention',
      'customer-details-retention',
      'unused-quote-retention',
      'case-text-retention',
      'offer-comparison-retention',
      'old-records-retention',
      'former-people-retention',
      'live-position-retention',
      'partner-webhook-message-retention',
    ]

    // Spec 0079, AC-14: the Privacy page names the nightly step for messages to restaurants' own systems.
    it.each([
      ['en', "Messages to restaurants' own systems, 7 days after delivery, 30 after giving up"],
      ['el', 'Μηνύματα στα συστήματα των καταστημάτων, 7 ημέρες μετά την παράδοση, 30 μετά την εγκατάλειψη'],
    ] as const)('%s: names the partner-webhook-message-retention job in words', (language, words) => {
      given(answer({ jobs: [job('partner-webhook-message-retention', { lastErasedCount: 12 })] }))
      renderPage(language)
      expect(cellsOf(words).slice(2)).toEqual(['12', language === 'en' ? 'On time' : 'Στην ώρα της'])
      expect(document.body).not.toHaveTextContent('partner-webhook-message-retention')
    })

    it.each(['en', 'el'] as const)('%s: every job is named in words, in the list and in the warning, never by its raw name', (language) => {
      given(answer({ jobs: ALL_JOBS.map((name) => job(name, { warning: true })) }))
      renderPage(language)

      const names = screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0]?.textContent ?? '')
      expect(names).toHaveLength(ALL_JOBS.length)
      // No two jobs share a name, or a stopped one could not be told from another.
      expect(new Set(names).size).toBe(ALL_JOBS.length)
      for (const name of names) {
        expect(name).toMatch(language === 'el' ? /^[Α-ΩΆ-Ώ]/ : /^[A-Z]/)
        expect(screen.getByRole('alert')).toHaveTextContent(name)
      }
      expect(document.body).not.toHaveTextContent(/-retention|privacy\.jobs/)
    })

    it('says all of it in Greek', () => {
      given(
        answer({
          jobs: [
            job('customer-details-retention', { warning: true }),
            job('chat-retention', { lastErasedCount: 1234 }),
            job('sos-location-retention', { lastSuccessAt: null, lastErasedCount: null }),
          ],
        })
      )
      renderPage('el')
      expect(screen.getByRole('heading', { level: 1, name: 'Απόρρητο' })).toBeInTheDocument()
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('Μια εργασία διαγραφής έχει σταματήσει')
      expect(alert).toHaveTextContent('Στοιχεία πελάτη σε παλιές παραγγελίες')
      expect(cellsOf('Στοιχεία πελάτη σε παλιές παραγγελίες')[3]).toBe('Καμία επιτυχία εδώ και 48 ώρες')
      expect(cellsOf('Μηνύματα').slice(2)).toEqual(['1.234', 'Στην ώρα της'])
      expect(cellsOf('Θέσεις από SOS').slice(1)).toEqual(['Ποτέ', '—', 'Περιμένει την πρώτη εκτέλεση'])
    })

    it('links to the periods on the settings page', () => {
      renderPage()
      expect(screen.getByRole('link', { name: 'Change the periods' })).toHaveAttribute(
        'href',
        '/instance-configuration#privacy'
      )
    })
  })

  describe('deliveries waiting for a case (AC-3)', () => {
    // 22:30 UTC on 31 May is already 1 June in Athens, the day the co-op saw the delivery end.
    const oldestEndedAt = '2026-05-31T22:30:00.000Z'
    const section = (title: string) => screen.getByRole('heading', { name: title }).parentElement as HTMLElement

    it('says none wait when none do', () => {
      renderPage()
      expect(section('Waiting for a case to close')).toHaveTextContent('No delivery is waiting.')
    })

    it('says how many wait and the date the oldest ended, on Athens time', () => {
      given(answer({ deliveriesWaitingOnCase: { count: 4, oldestEndedAt } }))
      renderPage()
      const waiting = section('Waiting for a case to close')
      expect(waiting).toHaveTextContent('4 deliveries keep their customer details until their open cases close.')
      expect(waiting).toHaveTextContent(/The oldest ended on 0?1[/ ](0?6|Jun)/)
      expect(waiting).not.toHaveTextContent('No delivery is waiting.')
    })

    it('words one delivery in the singular', () => {
      given(answer({ deliveriesWaitingOnCase: { count: 1, oldestEndedAt } }))
      renderPage()
      expect(section('Waiting for a case to close')).toHaveTextContent(
        '1 delivery keeps its customer details until its open case closes.'
      )
    })

    it('in Greek, one and many', () => {
      given(answer({ deliveriesWaitingOnCase: { count: 4, oldestEndedAt } }))
      const { unmount } = renderPage('el')
      const many = section('Περιμένουν να κλείσει μια υπόθεση')
      expect(many).toHaveTextContent('4 παραγγελίες κρατούν τα στοιχεία του πελάτη')
      expect(many).toHaveTextContent(/Η παλαιότερη τελείωσε στις 0?1[/ ](0?6|Ιουν)/)
      unmount()
      given(answer({ deliveriesWaitingOnCase: { count: 1, oldestEndedAt } }))
      renderPage('el')
      expect(section('Περιμένουν να κλείσει μια υπόθεση')).toHaveTextContent('1 παραγγελία κρατά τα στοιχεία του πελάτη')
    })
  })

  describe('when the server does not answer', () => {
    it.each([
      ['en', 'The erasing jobs could not be loaded. Try again in a moment.'],
      ['el', 'Οι εργασίες διαγραφής δεν φορτώθηκαν. Δοκιμάστε ξανά σε λίγο.'],
    ] as const)('%s: says the jobs could not be loaded, with no table, no "none waiting" and no endless loading', (language, sentence) => {
      given(undefined, true)
      renderPage(language)
      expect(screen.getByRole('alert')).toHaveTextContent(sentence)
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
      expect(screen.queryByText(/No delivery is waiting|Καμία παραγγελία δεν περιμένει/)).toBeNull()
    })

    it('a failed refresh keeps the last answer and says it may be old', () => {
      given(answer(), true)
      renderPage()
      expect(screen.getByRole('alert')).toHaveTextContent('Could not be refreshed. What you see below may be out of date.')
      expect(cellsOf('Chat messages')[3]).toBe('On time')
    })

    it('while it loads it says so, and claims nothing', () => {
      given(undefined)
      renderPage()
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  it('asks again on its own while the tab is in front, and not while it is hidden', () => {
    renderPage()
    expect(mockUseGetRetentionRunsQuery.mock.calls[0][1].pollingInterval).toBeGreaterThan(0)
    mockUseGetRetentionRunsQuery.mockClear()
    mockPageVisible = false
    renderPage()
    expect(mockUseGetRetentionRunsQuery.mock.calls[0][1].pollingInterval).toBe(0)
  })
})
