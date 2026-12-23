import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { RetentionJobAdminDto, RetentionRunsAdminDto } from '@/backend-admin-sdk'
import PrivacyPage from '../../pages/privacy'

// Spec 0078: the Privacy page's list of erasing jobs (AC-12) and the deliveries that wait for a case (AC-3).
// Spec 0104: the same content in the new design (AC-1 to AC-5, AC-26, AC-27).
jest.mock('../../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

const mockUseGetRetentionRunsQuery = jest.fn()
jest.mock('../../api/retentionRunApi', () => ({
  useGetRetentionRunsQuery: (arg: unknown, options: unknown) => mockUseGetRetentionRunsQuery(arg, options),
}))

// The page draws the real notices card too, so one section's failure can be held against the other.
const mockUseGetPrivacyNoticesQuery = jest.fn()
jest.mock('../../api/privacyNoticeApi', () => ({
  useGetPrivacyNoticesQuery: () => mockUseGetPrivacyNoticesQuery(),
}))

// next/link refuses an address such as /privacy/notices/[audience] outside a real app; a plain link stands in.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: unknown; children: React.ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#notice'} {...rest}>
      {children}
    </a>
  ),
}))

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

// An answer as RTK Query hands it over: `currentData` is the answer, `error` stays set after a failed try.
const query = (data: unknown, isError = false) => ({
  data,
  currentData: data,
  error: isError ? { status: 500 } : undefined,
  isError,
  isLoading: !data && !isError,
  isFetching: false,
  fulfilledTimeStamp: data ? Date.now() : undefined,
  refetch: mockRefetch,
})

const mockRefetch = jest.fn()

function given(data: RetentionRunsAdminDto | undefined, isError = false) {
  mockUseGetRetentionRunsQuery.mockReturnValue(query(data, isError))
}

const NOTICES = {
  markers: [],
  notices: (['RIDER', 'RESTAURANT', 'CUSTOMER'] as const).map((audience) => ({
    audience,
    draft: null,
    published: null,
    versions: [],
    showVersion: null,
  })),
}

function givenNotices(data: typeof NOTICES | undefined, isError = false) {
  mockUseGetPrivacyNoticesQuery.mockReturnValue(query(data, isError))
}

function renderPage(language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PrivacyPage />
    </I18nextProvider>
  )
}

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected something here')
  return value
}

// What a cell says, without the words a phone puts before the value (those are hidden from a screen reader).
const valueOf = (cell: HTMLElement) => present(cell.querySelector(':scope > div')).textContent

const table = () => screen.getByRole('table', { name: /Automatic erasing|Αυτόματη διαγραφή/ })
const bodyRows = () => within(table()).getAllByRole('row').slice(1)
const firstCells = () => bodyRows().map((row) => valueOf(present(within(row).getAllByRole('cell')[0])))

// The row of the table that names the job, as its cells' texts. Looked up in the table only: the warning
// at the top of the page names stopped jobs too.
const cellsOf = (name: string) =>
  within(present(within(table()).getByText(name).closest('tr')))
    .getAllByRole('cell')
    .map(valueOf)

describe('Privacy page (spec 0078)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockPageVisible = true
    given(answer())
    givenNotices(NOTICES)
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

      const names = firstCells().map(present)
      expect(names).toHaveLength(ALL_JOBS.length)
      // No two jobs share a name, or a stopped one could not be told from another.
      expect(new Set(names).size).toBe(ALL_JOBS.length)
      for (const name of names) {
        expect(name).toMatch(language === 'el' ? /^[Α-ΩΆ-Ώ]/ : /^[A-Z]/)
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

  // Spec 0104, AC-2.
  describe('the warning about stopped jobs', () => {
    const NAMES = ['chat-retention', 'customer-details-retention', 'sos-location-retention', 'case-text-retention']
    const WORDS = {
      en: ['Chat messages', 'Customer details on old deliveries', 'Positions from an SOS', 'Text and photos of closed cases'],
      el: ['Μηνύματα', 'Στοιχεία πελάτη σε παλιές παραγγελίες', 'Θέσεις από SOS', 'κλεισμένων υποθέσεων'],
    }
    const stopped = (count: number) => NAMES.slice(0, count).map((name) => job(name, { warning: true }))

    it.each(['en', 'el'] as const)('%s: stands above both sections', (language) => {
      given(answer({ jobs: stopped(1) }))
      renderPage(language)
      const alert = screen.getByRole('alert')
      const headings = screen.getAllByRole('heading', { level: 2 })
      expect(headings).toHaveLength(2)
      for (const heading of headings) {
        expect(alert.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      }
    })

    it.each(['en', 'el'] as const)('%s: names three stopped jobs', (language) => {
      given(answer({ jobs: stopped(3) }))
      renderPage(language)
      const alert = screen.getByRole('alert')
      for (const words of WORDS[language].slice(0, 3)) expect(alert).toHaveTextContent(words)
      expect(alert).not.toHaveTextContent(language === 'en' ? /first in the table/ : /πρώτες στον πίνακα/)
    })

    it.each([
      ['en', '4 erasing jobs have stopped', /first in the table/],
      ['el', '4 εργασίες διαγραφής έχουν σταματήσει', /πρώτες στον πίνακα/],
    ] as const)('%s: with more than three it gives the number and where they stand, and no names', (language, title, where) => {
      given(answer({ jobs: stopped(4) }))
      renderPage(language)
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent(title)
      expect(alert).toHaveTextContent(where)
      for (const words of WORDS[language]) expect(alert).not.toHaveTextContent(words)
    })

    it('every job stopped: still one short warning, and every job in the table', () => {
      given(answer({ jobs: stopped(4) }))
      renderPage()
      expect(screen.getByRole('alert')).toHaveTextContent('4 erasing jobs have stopped')
      expect(bodyRows()).toHaveLength(4)
    })
  })

  // Spec 0104, AC-3 and AC-4.
  describe('the table', () => {
    it('puts the stopped jobs first and keeps the server\'s order in both groups', () => {
      given(
        answer({
          jobs: [
            job('sos-location-retention'),
            job('unused-quote-retention', { warning: true }),
            job('chat-retention'),
            job('address-note-retention', { warning: true }),
            job('case-text-retention'),
          ],
        })
      )
      renderPage()
      expect(firstCells()).toEqual([
        'Unused quotes and unused addresses',
        'Address notes nobody upvotes',
        'Positions from an SOS',
        'Chat messages',
        'Text and photos of closed cases, and old notes on deliveries',
      ])
    })

    it('has four columns in this order, and the number stands at the right', () => {
      given(answer({ jobs: [job('chat-retention', { lastErasedCount: 7 })] }))
      renderPage()
      expect(within(table()).getAllByRole('columnheader').map((head) => head.textContent)).toEqual([
        'What is erased',
        'Last success',
        'Erased then',
        'Status',
      ])
      const number = present(within(table()).getByText('7').closest('td'))
      expect(number).toHaveClass('text-right')
    })

    it('a row carries each fact with its column\'s name, for the block a phone shows', () => {
      given(answer({ jobs: [job('chat-retention')] }))
      renderPage()
      const cells = within(present(bodyRows()[0])).getAllByRole('cell')
      expect(cells.slice(1).map((cell) => cell.querySelector(':scope > span[aria-hidden="true"]')?.textContent)).toEqual([
        'Last success',
        'Erased then',
        'Status',
      ])
    })

    it('keeps the deliveries that wait for a case under the table', () => {
      renderPage()
      const waiting = screen.getByRole('heading', { name: 'Waiting for a case to close' })
      expect(table().compareDocumentPosition(waiting) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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

  // Spec 0104, AC-5, AC-26 and AC-27.
  describe('each section on its own', () => {
    // The section by its title (the table's scrolling box is a region of the same name).
    const sectionOf = (name: string) => present(screen.getByRole('heading', { level: 2, name }).closest('section'))
    const jobsBox = () => sectionOf('Automatic erasing')
    const noticesBox = () => sectionOf('Privacy notices')

    it.each([
      ['en', 'The erasing jobs could not be loaded. Try again in a moment.', 'Try again'],
      ['el', 'Οι εργασίες διαγραφής δεν φορτώθηκαν. Δοκιμάστε ξανά σε λίγο.', 'Δοκιμάστε ξανά'],
    ] as const)('%s: says the jobs could not be loaded, with Try again, no table, no "none waiting" and no endless loading', (language, sentence, again) => {
      given(undefined, true)
      renderPage(language)
      expect(screen.getByRole('alert')).toHaveTextContent(sentence)
      expect(screen.getByRole('button', { name: again })).toHaveClass('max-md:min-h-12')
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
      expect(screen.queryByText(/No delivery is waiting|Καμία παραγγελία δεν περιμένει/)).toBeNull()
      // The notices are still all there.
      expect(screen.getAllByRole('listitem')).toHaveLength(3)
    })

    it('failed notices never hide the erasing jobs, nor the warning', () => {
      given(answer({ jobs: [job('chat-retention', { warning: true })] }))
      givenNotices(undefined, true)
      renderPage()
      expect(within(noticesBox()).getByRole('alert')).toHaveTextContent('The notices could not be loaded.')
      expect(within(noticesBox()).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
      expect(within(jobsBox()).queryByRole('alert')).toBeNull()
      expect(cellsOf('Chat messages')[3]).toBe('No success for 48 hours')
      expect(screen.getByText('An erasing job has stopped')).toBeInTheDocument()
    })

    it.each([
      ['jobs', 'Automatic erasing'],
      ['notices', 'Privacy notices'],
    ] as const)('%s: Try again asks again, and the keyboard\'s place stays in the section once the button is gone', (which, name) => {
      if (which === 'jobs') given(undefined, true)
      else givenNotices(undefined, true)
      const view = renderPage()

      const button = screen.getByRole('button', { name: 'Try again' })
      button.focus()
      fireEvent.click(button)
      expect(mockRefetch).toHaveBeenCalledTimes(1)

      given(answer())
      givenNotices(NOTICES)
      view.rerender(
        <I18nextProvider i18n={createI18n('en')}>
          <PrivacyPage />
        </I18nextProvider>
      )
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
      expect(sectionOf(name)).toContainElement(document.activeElement as HTMLElement)
    })

    it('a failed refresh keeps the last answer under a line with the time it is from, and Try again', () => {
      given(answer(), true)
      renderPage()
      const line = within(jobsBox()).getByRole('status')
      expect(line).toHaveTextContent(/Could not refresh\. Shown as of \d{1,2}:\d{2}/)
      expect(within(line).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
      expect(line.compareDocumentPosition(table()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(cellsOf('Chat messages')[3]).toBe('On time')
      expect(within(noticesBox()).queryByRole('status')).toBeNull()
    })

    it('while the jobs load it says so and claims nothing, and the notices stand', () => {
      given(undefined)
      renderPage()
      expect(within(jobsBox()).getByRole('status')).toHaveTextContent('Loading')
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getAllByRole('listitem')).toHaveLength(3)
    })

    it('while the notices load the jobs stand', () => {
      givenNotices(undefined)
      renderPage()
      expect(within(noticesBox()).getByRole('status')).toHaveTextContent('Loading')
      expect(cellsOf('Chat messages')[3]).toBe('On time')
    })

    it('the link to the periods is tall enough for a finger on a phone', () => {
      renderPage()
      expect(screen.getByRole('link', { name: 'Change the periods' })).toHaveClass('max-md:min-h-12')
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
