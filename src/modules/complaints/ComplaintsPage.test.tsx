import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import i18next from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { createI18n, RESOURCES } from '@/i18n/createI18n'
import { ComplaintsPage, COMPLAINTS_PAGE_SIZE, COMPLAINTS_POLL_MS } from './ComplaintsPage'
import type { ComplaintAdminDto } from '@/backend-admin-sdk'

// Mock next/link to render a simple anchor tag
jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      const query = href.query || {}
      for (const [key, value] of Object.entries(query)) {
        path = path.replace(`[${key}]`, String(value))
      }
      resolvedHref = path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

// Mock Radix Select so options can be selected cleanly in JSDOM
jest.mock('@radix-ui/react-select', () => {
  const MockReact = require('react') as typeof import('react')
  const SelectContext = MockReact.createContext<{ onValueChange?: (v: string) => void }>({})
  return {
    Root: ({ children, onValueChange }: any) => (
      <SelectContext.Provider value={{ onValueChange }}>
        <div data-testid="radix-select-root">{children}</div>
      </SelectContext.Provider>
    ),
    Trigger: ({ children, ...props }: any) => (
      <button type="button" role="combobox" {...props}>
        {children}
      </button>
    ),
    Value: ({ placeholder, children }: any) => <span>{children || placeholder}</span>,
    Icon: ({ children }: any) => <span>{children}</span>,
    Portal: ({ children }: any) => <div>{children}</div>,
    Content: ({ children }: any) => <div>{children}</div>,
    Viewport: ({ children }: any) => <div>{children}</div>,
    Item: ({ children, value, ...props }: any) => {
      const { onValueChange } = MockReact.useContext(SelectContext)
      return (
        <div role="option" onClick={() => onValueChange && onValueChange(value)} {...props}>
          {children}
        </div>
      )
    },
    ItemText: ({ children }: any) => <span>{children}</span>,
    ItemIndicator: ({ children }: any) => <span>{children}</span>,
    Group: ({ children }: any) => <div>{children}</div>,
    Label: ({ children }: any) => <div>{children}</div>,
    Separator: () => <hr />,
  }
})

const mockUseGetComplaintsQuery = jest.fn()
jest.mock('../../api/complaintApi', () => ({
  useGetComplaintsQuery: (args: any, opts: any) => {
    const res = mockUseGetComplaintsQuery(args, opts)
    return require('../../test-utils/listQuery').listQuery(res ?? { currentData: undefined, isLoading: true })
  },
}))

let mockIsPageVisible = true
jest.mock('../../hooks/usePageVisible', () => ({
  usePageVisible: () => mockIsPageVisible,
}))

describe('ComplaintsPage (spec 0052, AC-6, cross check 13)', () => {
  const sampleComplaint1: ComplaintAdminDto = {
    id: 'cmp-101',
    delivery: { id: 'del-101', pickupName: 'Souvlaki Bar', createdAt: '2026-11-20T10:00:00Z' },
    filedBy: 'RIDER',
    filerName: 'Manolis Courier',
    filerCourierId: 'c-10',
    filerPartnerId: null,
    about: 'RESTAURANT',
    aboutCourierId: null,
    aboutCourierName: null,
    aboutCourierDeactivated: false,
    category: 'LONG_WAIT',
    text: 'Waited 40 minutes for the order to be packed.',
    hasPhoto: true,
    status: 'OPEN',
    createdAt: '2026-11-20T10:45:00Z',
    riderReply: null,
    repliedAt: null,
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

  const sampleComplaint2: ComplaintAdminDto = {
    id: 'cmp-102',
    delivery: { id: 'del-102', pickupName: 'Pizza Bistro', createdAt: '2026-11-20T11:00:00Z' },
    filedBy: 'RESTAURANT',
    filerName: 'Pizza Bistro Staff',
    filerCourierId: null,
    filerPartnerId: 'p-20',
    about: 'RIDER',
    aboutCourierId: 'c-55',
    aboutCourierName: 'Eleni Rider',
    aboutCourierDeactivated: false,
    category: 'RUDE',
    text: 'Courier was shouting at the cashier.',
    hasPhoto: false,
    status: 'AWAITING_REPLY',
    createdAt: '2026-11-20T11:30:00Z',
    riderReply: null,
    repliedAt: null,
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

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsPageVisible = true
    mockUseGetComplaintsQuery.mockReturnValue({
      data: {
        data: [sampleComplaint1, sampleComplaint2],
        pagination: {
          currentPage: 1,
          perPage: COMPLAINTS_PAGE_SIZE,
          totalItems: 2,
          totalPages: 1,
          currentItems: 2,
          prevPage: null,
          nextPage: null,
        },
      },
      isError: false,
      isFetching: false,
    })
  })

  it('renders page header, description, status tabs, and about select', () => {
    render(<ComplaintsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Complaints' })).toBeInTheDocument()
    expect(screen.getByText(/Complaints from riders about restaurants and customers/)).toBeInTheDocument()

    // Status filter tabs
    expect(screen.getByRole('tab', { name: 'All' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'To decide' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Waiting for a reply' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Decided' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Withdrawn' })).toBeInTheDocument()

    // About select
    expect(screen.getByRole('combobox', { name: 'About' })).toBeInTheDocument()
  })

  it('renders complaints table with expected columns and formatted row data (AC-6)', () => {
    render(<ComplaintsPage />)

    // Table headers
    expect(screen.getByRole('columnheader', { name: 'Made' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'From' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'About' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'What' })).toBeInTheDocument()
    // Row 395: the delivery's link moved into the What cell.
    expect(screen.queryByRole('columnheader', { name: 'Delivery' })).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument()

    const rows = screen.getAllByTestId('complaint-row')
    expect(rows).toHaveLength(2)

    // First row checks
    const firstRow = rows[0]
    const secondRow = rows[1]
    if (!firstRow || !secondRow) throw new Error('Expected 2 rows')

    expect(within(firstRow).getByText('Rider: Manolis Courier')).toBeInTheDocument()
    expect(within(firstRow).getByText('Souvlaki Bar (restaurant)')).toBeInTheDocument()
    expect(within(firstRow).getByText('Long wait')).toBeInTheDocument()
    expect(within(firstRow).getByText(/Waited 40 minutes for the order to be packed\./)).toBeInTheDocument()
    expect(within(firstRow).getByText('Open, to decide')).toBeInTheDocument()

    // Open button link to complaint details
    const openLink = within(firstRow).getByRole('link', { name: 'Open' })
    expect(openLink).toHaveAttribute('href', '/complaints/cmp-101')

    // Second row checks
    expect(within(secondRow).getByText('Restaurant: Pizza Bistro Staff')).toBeInTheDocument()
    expect(within(secondRow).getByText('Eleni Rider')).toBeInTheDocument()
    expect(within(secondRow).getByText('Rude')).toBeInTheDocument()
    expect(within(secondRow).getByText("Waiting for the rider's reply")).toBeInTheDocument()
    expect(within(secondRow).getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      '/complaints/cmp-102'
    )
  })

  it('polls every 30s while page is visible, stops polling when hidden (AGENTS.md)', () => {
    mockIsPageVisible = true
    const { unmount } = render(<ComplaintsPage />)

    expect(mockUseGetComplaintsQuery).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ pollingInterval: COMPLAINTS_POLL_MS })
    )
    unmount()

    mockIsPageVisible = false
    render(<ComplaintsPage />)
    expect(mockUseGetComplaintsQuery).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ pollingInterval: 0 })
    )
  })

  it('filters by status tab and resets to page 1 on tab change', () => {
    render(<ComplaintsPage />)

    // Initially passes undefined status for "ALL"
    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: undefined, page: 1 }),
      expect.anything()
    )

    // Click "Waiting for a reply" tab (Radix triggers on mouseDown)
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Waiting for a reply' }), { button: 0 })

    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'AWAITING_REPLY', page: 1 }),
      expect.anything()
    )

    // Click "To decide" tab
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'To decide' }), { button: 0 })

    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'OPEN', page: 1 }),
      expect.anything()
    )
  })

  it('filters by about dropdown and resets to page 1', () => {
    render(<ComplaintsPage />)

    // Pick "A rider"
    const option = screen.getByRole('option', { name: 'About: A rider' })
    fireEvent.click(option)

    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ about: 'RIDER', page: 1 }),
      expect.anything()
    )

    // Pick "A restaurant"
    fireEvent.click(screen.getByRole('option', { name: 'About: A restaurant' }))
    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ about: 'RESTAURANT', page: 1 }),
      expect.anything()
    )
  })

  it('renders pagination controls and handles page navigation', () => {
    mockUseGetComplaintsQuery.mockImplementation(({ page }) => ({
      data: {
        data: [sampleComplaint1],
        pagination: {
          currentPage: page,
          perPage: COMPLAINTS_PAGE_SIZE,
          totalItems: 40,
          totalPages: 2,
          currentItems: 1,
          prevPage: page > 1 ? page - 1 : null,
          nextPage: page < 2 ? page + 1 : null,
        },
      },
      isError: false,
      isFetching: false,
    }))

    render(<ComplaintsPage />)

    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    const prevBtn = screen.getByRole('button', { name: 'Go to previous page' })
    const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
    expect(prevBtn).toHaveAttribute('aria-disabled', 'true')
    expect(nextBtn).toHaveAttribute('aria-disabled', 'false')

    // Go to next page
    fireEvent.click(nextBtn)
    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
      expect.anything()
    )
    expect(prevBtn).toHaveAttribute('aria-disabled', 'false')

    // Go back to previous page
    fireEvent.click(prevBtn)
    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1 }),
      expect.anything()
    )
  })

  it('steps back to earlier page when current page becomes empty (e.g. after deciding rows)', () => {
    mockUseGetComplaintsQuery.mockImplementation(({ page }) => {
      if (page === 2) {
        // Page 2 has become empty
        return {
          data: {
            data: [],
            pagination: {
              currentPage: 2,
              perPage: COMPLAINTS_PAGE_SIZE,
              totalItems: 20,
              totalPages: 1,
              currentItems: 0,
              prevPage: 1,
              nextPage: null,
            },
          },
          isError: false,
          isFetching: false,
        }
      }
      return {
        data: {
          data: [sampleComplaint1],
          pagination: {
            currentPage: 1,
            perPage: COMPLAINTS_PAGE_SIZE,
            totalItems: 21,
            totalPages: 2,
            currentItems: 1,
            prevPage: null,
            nextPage: 2,
          },
        },
        isError: false,
        isFetching: false,
      }
    })

    render(<ComplaintsPage />)

    // Click Next to reach page 2
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))

    // Effect triggers page change back to page 1 because page 2 has 0 rows
    expect(mockUseGetComplaintsQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1 }),
      expect.anything()
    )
  })

  it('renders empty message when no complaints are found', () => {
    mockUseGetComplaintsQuery.mockReturnValue({
      data: {
        data: [],
        pagination: {
          currentPage: 1,
          perPage: 20,
          totalItems: 0,
          totalPages: 0,
          currentItems: 0,
          prevPage: null,
          nextPage: null,
        },
      },
      isError: false,
      isFetching: false,
    })

    render(<ComplaintsPage />)
    expect(screen.getByText('No complaint here.')).toBeInTheDocument()
  })

  it('renders alert message without empty state line when initial load fails (row 83 review)', () => {
    mockUseGetComplaintsQuery.mockReturnValue({
      data: undefined,
      isError: true,
      isFetching: false,
    })

    render(<ComplaintsPage />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('The complaints could not be loaded.')
    // Ruling: "No complaint here." shown only when a list arrived; after a failed first load the alert stands alone
    expect(screen.queryByText('No complaint here.')).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()
  })

  // Spec 0075 (row 267, AC-5, AC-6) and the review's rulings: the finding in the status cell, never the
  // note; a finding filter (Any, No fault, Upheld, Unclear) that holds the status at Decided; the list's
  // arguments are exactly page, perPage, status, about and finding (no rider filter, value 5).
  describe('The finding on the list and its filter (spec 0075, row 267)', () => {
    const decidedUpheld: ComplaintAdminDto = {
      ...sampleComplaint2,
      id: 'cmp-103',
      status: 'DECIDED',
      finding: 'UPHELD',
      outcome: 'Private note: seen on the camera twice.',
      decidedAt: '2026-11-20T15:00:00Z',
      decidedBy: 'Admin Maria',
    }
    const decidedOld: ComplaintAdminDto = {
      ...sampleComplaint1,
      id: 'cmp-104',
      status: 'DECIDED',
      finding: null,
      outcome: 'Old free text decision.',
      decidedAt: '2026-11-20T15:00:00Z',
      decidedBy: 'Admin Maria',
    }

    const renderIn = (language: 'en' | 'el') =>
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <ComplaintsPage />
        </I18nextProvider>
      )

    const lastArgs = () => {
      const calls = mockUseGetComplaintsQuery.mock.calls
      return calls[calls.length - 1]?.[0]
    }

    beforeEach(() => {
      mockUseGetComplaintsQuery.mockReturnValue({
        data: {
          data: [decidedUpheld, decidedOld],
          pagination: {
            currentPage: 1,
            perPage: COMPLAINTS_PAGE_SIZE,
            totalItems: 2,
            totalPages: 1,
            currentItems: 2,
            prevPage: null,
            nextPage: null,
          },
        },
        isError: false,
        isFetching: false,
      })
    })

    it.each([
      ['en', 'Decided · Upheld', 'Decided'],
      ['el', 'Αποφασίστηκε · Βάσιμη', 'Αποφασίστηκε'],
    ] as const)('(%s) the status cell adds the finding, an old decision shows its status alone, and no row shows the note', (language, withFinding, alone) => {
      renderIn(language)

      const [upheldRow, oldRow] = screen.getAllByTestId('complaint-row')
      if (!upheldRow || !oldRow) throw new Error('Expected 2 rows')
      expect(within(upheldRow).getByText(withFinding)).toBeInTheDocument()
      expect(within(oldRow).getByText(alone)).toBeInTheDocument()
      expect(within(oldRow).queryByText(/·/)).toBeNull()
      // The list never shows a decision's note, new or old.
      expect(screen.queryByText(/Private note/)).toBeNull()
      expect(screen.queryByText(/Old free text decision/)).toBeNull()
    })

    it.each([
      ['en', 'Finding', ['Finding: Any', 'Finding: No fault', 'Finding: Upheld', 'Finding: Unclear']],
      [
        'el',
        'Εύρημα',
        ['Εύρημα: Οποιοδήποτε', 'Εύρημα: Χωρίς υπαιτιότητα', 'Εύρημα: Βάσιμη', 'Εύρημα: Αδιευκρίνιστη'],
      ],
    ] as const)('(%s) offers a finding filter: Any, then the three findings', (language, label, options) => {
      renderIn(language)

      expect(screen.getByRole('combobox', { name: label })).toBeInTheDocument()
      const findingOptions = screen
        .getAllByRole('option')
        .map((option) => option.textContent)
        .filter((text) => text?.startsWith(`${label}:`))
      expect(findingOptions).toEqual(options)
    })

    it("names the filter with its own key, so renaming the details card's word does not rename it (ruling)", () => {
      // A copy of the texts (never the shared object) where only the card's word changes.
      const resources = JSON.parse(JSON.stringify(RESOURCES))
      resources.en.translation.complaints.details.finding = 'Card finding word'
      const i18n = i18next.createInstance()
      void i18n.init({
        resources,
        lng: 'en',
        initAsync: false,
        interpolation: { escapeValue: false },
        react: { useSuspense: false },
      })
      render(
        <I18nextProvider i18n={i18n}>
          <ComplaintsPage />
        </I18nextProvider>
      )

      expect(screen.getByRole('combobox', { name: 'Finding' })).toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: 'Card finding word' })).toBeNull()
    })

    it('sends no finding at first, and choosing one sends it with status Decided on page 1 (AC-6)', () => {
      renderIn('en')
      expect(lastArgs()).toEqual(expect.objectContaining({ status: undefined, finding: undefined, page: 1 }))

      // Start on another tab: choosing a finding moves the status to Decided.
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'To decide' }), { button: 0 })
      expect(lastArgs()).toEqual(expect.objectContaining({ status: 'OPEN' }))

      fireEvent.click(screen.getByRole('option', { name: 'Finding: Upheld' }))
      expect(lastArgs()).toEqual(expect.objectContaining({ status: 'DECIDED', finding: 'UPHELD', page: 1 }))

      fireEvent.click(screen.getByRole('option', { name: 'Finding: No fault' }))
      expect(lastArgs()).toEqual(expect.objectContaining({ status: 'DECIDED', finding: 'NO_FAULT', page: 1 }))

      fireEvent.click(screen.getByRole('option', { name: 'Finding: Unclear' }))
      expect(lastArgs()).toEqual(expect.objectContaining({ status: 'DECIDED', finding: 'UNCLEAR', page: 1 }))
    })

    it.each([
      ['en', 'Finding: Upheld', 'Finding: Any', 'Decided', ['All', 'To decide', 'Waiting for a reply', 'Withdrawn'], 'Only decided complaints have a finding.'],
      [
        'el',
        'Εύρημα: Βάσιμη',
        'Εύρημα: Οποιοδήποτε',
        'Αποφασισμένα',
        ['Όλα', 'Προς απόφαση'],
        'Εύρημα έχουν μόνο τα αποφασισμένα παράπονα.',
      ],
    ] as const)(
      '(%s) holds the status at Decided while a finding is chosen, saying why, and frees it at Any (AC-6)',
      (language, upheld, any, decidedTab, otherTabs, why) => {
        renderIn(language)
        expect(screen.queryByText(why)).toBeNull()

        fireEvent.click(screen.getByRole('option', { name: upheld }))

        expect(screen.getByRole('tab', { name: decidedTab })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tab', { name: decidedTab })).toBeEnabled()
        for (const tab of otherTabs) expect(screen.getByRole('tab', { name: tab })).toBeDisabled()
        expect(screen.getByText(why)).toBeInTheDocument()

        // A locked tab cannot move the status away from Decided.
        fireEvent.mouseDown(screen.getByRole('tab', { name: otherTabs[0] }), { button: 0 })
        expect(lastArgs()).toEqual(expect.objectContaining({ status: 'DECIDED', finding: 'UPHELD' }))

        // Back to Any: no finding is sent and every tab can be chosen again.
        fireEvent.click(screen.getByRole('option', { name: any }))
        expect(lastArgs()).toEqual(expect.objectContaining({ finding: undefined, page: 1 }))
        for (const tab of otherTabs) expect(screen.getByRole('tab', { name: tab })).toBeEnabled()
        expect(screen.queryByText(why)).toBeNull()
        fireEvent.mouseDown(screen.getByRole('tab', { name: otherTabs[1] }), { button: 0 })
        expect(lastArgs()).toEqual(expect.objectContaining({ status: 'OPEN', finding: undefined }))
      }
    )

    it('asks the list with exactly page, perPage, status, about and finding, and never a rider (AC-6, value 5)', () => {
      renderIn('en')
      fireEvent.click(screen.getByRole('option', { name: 'About: A rider' }))
      fireEvent.click(screen.getByRole('option', { name: 'Finding: Upheld' }))

      for (const [args] of mockUseGetComplaintsQuery.mock.calls) {
        expect(Object.keys(args).sort()).toEqual(['about', 'finding', 'page', 'perPage', 'status'])
      }
      expect(lastArgs()).toEqual({ about: 'RIDER', finding: 'UPHELD', status: 'DECIDED', page: 1, perPage: COMPLAINTS_PAGE_SIZE })
    })
  })
})

// Row 395: the delivery's link stands inside the What cell, with its word.
describe('the delivery link on the complaints list (row 395)', () => {
  it.each([
    ['en', 'Delivery'],
    ['el', 'Παραγγελία'],
  ] as const)('%s: under the words of the complaint, leading to the delivery', (language, word) => {
    mockUseGetComplaintsQuery.mockReturnValue({
      data: {
        data: [
          {
            id: 'cmp-1',
            delivery: { id: 'del-101', pickupName: 'Souvlaki Bar', createdAt: '2026-11-20T10:00:00Z' },
            filedBy: 'RIDER',
            filerName: 'Manolis',
            about: 'RESTAURANT',
            category: 'LONG_WAIT',
            text: 'Waited 40 minutes.',
            status: 'OPEN',
            createdAt: '2026-11-20T10:45:00Z',
          },
        ],
        pagination: { currentPage: 1, perPage: COMPLAINTS_PAGE_SIZE, totalItems: 1, totalPages: 1 },
      },
      isError: false,
      isFetching: false,
    })
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <ComplaintsPage />
      </I18nextProvider>
    )
    const row = screen.getByTestId('complaint-row')
    const link = within(row).getByRole('link', { name: /^Souvlaki Bar, / })
    expect(link).toHaveAttribute('href', '/deliveries/del-101')
    const cell = link.closest('td') as HTMLElement
    expect(cell).toHaveTextContent('Waited 40 minutes.')
    expect(link.parentElement).toHaveTextContent(new RegExp(`^${word}: Souvlaki Bar, `))
  })
})
