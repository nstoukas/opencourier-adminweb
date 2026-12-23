import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { makeStore } from '@/redux/store'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { PartnerMonthPage } from './PartnerMonthPage'
import { useGetPartnerChargePartnerMonthQuery } from '@/api/partnerChargeApi'
import { DELIVERY_FEE_NOTE } from './chargeWording'
import type { PartnerChargePartnerMonthDto } from '@/backend-admin-sdk'

const mockDownloadCsv = jest.fn()
jest.mock('./chargesCsv', () => ({
  ...jest.requireActual('./chargesCsv'),
  downloadCsv: (...args: any[]) => mockDownloadCsv(...args),
}))

jest.mock('next/link', () => {
  return function MockLink({ children, href, ...rest }: any) {
    let resolvedHref = href
    if (typeof href === 'object' && href !== null) {
      let path = href.pathname || ''
      const query = href.query || {}
      for (const [key, value] of Object.entries(query)) {
        if (path.includes(`[${key}]`)) {
          path = path.replace(`[${key}]`, String(value))
        }
      }
      const searchParams = new URLSearchParams()
      for (const [key, value] of Object.entries(query)) {
        if (!href.pathname?.includes(`[${key}]`)) {
          searchParams.set(key, String(value))
        }
      }
      const qs = searchParams.toString()
      resolvedHref = qs ? `${path}?${qs}` : path
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

let mockRouter = {
  pathname: '/charges/[month]/[partnerId]',
  query: { month: '2026-11', partnerId: 'p-1' } as Record<string, string | undefined>,
  isReady: true,
  push: jest.fn(),
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

const mockCreatePartnerBill = jest.fn()
const mockUndoPartnerBill = jest.fn()

jest.mock('../../api/partnerChargeApi', () => ({
  ...jest.requireActual('../../api/partnerChargeApi'),
  useGetPartnerChargePartnerMonthQuery: jest.fn(),
  useCreatePartnerBillMutation: () => [mockCreatePartnerBill, { isLoading: false }],
  useUndoPartnerBillMutation: () => [mockUndoPartnerBill, { isLoading: false }],
}))

const mockUseGetPartnerChargePartnerMonthQuery = useGetPartnerChargePartnerMonthQuery as jest.Mock

const sampleData: PartnerChargePartnerMonthDto = {
  partner: { id: 'p-1', name: 'Nosh' },
  month: '2026-11',
  charges: [
    {
      id: 'charge-1',
      createdAt: '2026-11-10T10:00:00Z',
      happenedAt: '2026-11-10T08:00:00Z',
      reason: 'WAITING',
      waitMinutes: 12,
      removalLabel: null,
      amount: 1240,
      currencyCode: 'EUR',
      deliveryId: 'del-111111111111',
      orderReference: 'ORD-1',
      billId: null,
      bill: null,
    },
    {
      id: 'charge-2',
      createdAt: '2026-11-12T12:00:00Z',
      happenedAt: '2026-11-12T10:00:00Z',
      reason: 'CANCELLATION',
      waitMinutes: null,
      removalLabel: null,
      amount: 800,
      currencyCode: 'EUR',
      deliveryId: 'del-222222222222',
      orderReference: null,
      billId: 'bill-1',
      bill: {
        id: 'bill-1',
        reference: 'INV-001',
        createdAt: '2026-11-15T12:00:00Z',
      },
    },
  ],
  bills: [
    {
      id: 'bill-1',
      month: '2026-11',
      reference: 'INV-001',
      createdAt: '2026-11-15T12:00:00Z',
      billedByLabel: 'admin@coop.gr',
      lineCount: 1,
      totals: [{ currencyCode: 'EUR', amount: 800 }],
      undoneAt: null,
      undoneByLabel: null,
      undoReason: null,
      chargeIds: ['charge-2'],
    },
    {
      id: 'bill-2',
      month: '2026-11',
      reference: null,
      createdAt: '2026-11-14T08:00:00Z',
      billedByLabel: 'other@coop.gr',
      lineCount: 2,
      totals: [{ currencyCode: 'EUR', amount: 1500 }],
      undoneAt: '2026-11-14T10:00:00Z',
      undoneByLabel: 'admin@coop.gr',
      undoReason: 'Mistake in lines',
      chargeIds: ['charge-3', 'charge-4'],
    },
  ],
  totals: [{ currencyCode: 'EUR', charged: 2040, billed: 800, unbilled: 1240 }],
}

// The value, or a failed test that says it is missing.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('an element or item the test needs is missing')
  return value
}

describe('PartnerMonthPage (spec 0036, AC-3 to AC-8, AC-10)', () => {
  let store: ReturnType<typeof makeStore>

  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
    mockRouter = {
      pathname: '/charges/[month]/[partnerId]',
      query: { month: '2026-11', partnerId: 'p-1' },
      isReady: true,
      push: jest.fn(),
    }
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      currentData: sampleData,
      isLoading: false,
      isFetching: false,
      isError: false,
    })
  })

  function renderPage() {
    return render(
      <Provider store={store}>
        <PartnerMonthPage />
      </Provider>
    )
  }

  it('shows error when month in router is invalid', () => {
    mockRouter.query = { month: '2026-13', partnerId: 'p-1' }
    renderPage()

    expect(screen.getByText('This address does not name a month (YYYY-MM).')).toBeInTheDocument()
  })

  it('shows "This restaurant was not found." on 404 error', () => {
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      currentData: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { statusCode: 404 },
    })

    renderPage()
    expect(screen.getByText('This restaurant was not found.')).toBeInTheDocument()
  })

  it('shows "Could not load the charges." on general error', () => {
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      currentData: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { statusCode: 500 },
    })

    renderPage()
    expect(screen.getByText('Could not load the charges.')).toBeInTheDocument()
  })

  it('renders totals and DELIVERY_FEE_NOTE', () => {
    renderPage()

    const totalsSection = screen.getByRole('region', { name: 'Totals' })
    expect(within(totalsSection).getByText('Charged')).toBeInTheDocument()
    expect(within(totalsSection).getByText('€20.40')).toBeInTheDocument()
    expect(within(totalsSection).getByText('Billed')).toBeInTheDocument()
    expect(within(totalsSection).getByText('€8.00')).toBeInTheDocument()
    expect(within(totalsSection).getByText('Unbilled')).toBeInTheDocument()
    expect(within(totalsSection).getByText('€12.40')).toBeInTheDocument()

    expect(screen.getByText(DELIVERY_FEE_NOTE)).toBeInTheDocument()
  })

  it('lists charges oldest first with Athens time, order link, reason, amount, and billed status', () => {
    renderPage()

    // Unbilled line
    const order1Link = screen.getByRole('link', { name: 'ORD-1 · 111111' })
    expect(order1Link).toHaveAttribute('href', '/deliveries/del-111111111111')
    expect(screen.getByText('Rider kept waiting, 12 min past the agreed ready time')).toBeInTheDocument()
    expect(screen.getByText('Not billed')).toBeInTheDocument()

    // Billed line (no order reference -> short id alone)
    const order2Link = screen.getByRole('link', { name: '222222' })
    expect(order2Link).toHaveAttribute('href', '/deliveries/del-222222222222')
    expect(screen.getByText('Cancelled after a rider accepted')).toBeInTheDocument()
    expect(screen.getAllByText('INV-001').length).toBe(2) // Once in line row, once in bills list
  })

  it('lists bills newest first with label, who billed and when, line count and total, and handles undone bills', () => {
    renderPage()

    // Bill 1 (open bill)
    expect(screen.getByText(/Billed by admin@coop\.gr on/)).toBeInTheDocument()
    expect(screen.getByText(/1 line · €8\.00/)).toBeInTheDocument()
    const undoButton = screen.getByRole('button', { name: 'Undo INV-001' })
    expect(undoButton).toBeInTheDocument()

    // Bill 2 (undone bill)
    expect(screen.getByText(/Undone by admin@coop\.gr on .*: Mistake in lines/)).toBeInTheDocument()
    // Undone bill has NO Undo button!
    expect(screen.queryByRole('button', { name: /Undo Billed 14\/11\/2026/ })).toBeNull()
  })

  it('an undone bill whose reason was erased keeps who and when, with no colon left hanging (spec 0078, AC-7)', () => {
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      currentData: { ...sampleData, bills: sampleData.bills.map((bill) => ({ ...bill, undoReason: null })) },
      isLoading: false,
      isFetching: false,
      isError: false,
    })
    renderPage()

    expect(screen.getByText(/^Undone by admin@coop\.gr on .*\d$/)).toBeInTheDocument()
  })

  it('Download CSV triggers download with sanitized filename', () => {
    renderPage()

    const csvButton = screen.getByRole('button', { name: /Download CSV/i })
    fireEvent.click(csvButton)

    expect(mockDownloadCsv).toHaveBeenCalledWith('charges-2026-11-Nosh.csv', expect.any(String))
  })

  describe('Focus management (adminweb AGENTS.md, Radix, decision 109.5)', () => {
    it('after Mark as billed Cancel, focus returns to Mark as billed button', async () => {
      renderPage()

      const billBtn = screen.getByRole('button', { name: /Mark as billed/i })
      fireEvent.click(billBtn)

      // Dialog opens
      expect(screen.getByRole('heading', { name: 'Mark as billed' })).toBeInTheDocument()

      const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
      fireEvent.click(cancelBtn)

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Mark as billed' })).toBeNull()
        expect(document.activeElement).toBe(billBtn)
      })
    })

    it('after Mark as billed succeeds, focus moves to Bills heading', async () => {
      mockCreatePartnerBill.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'bill-new' }),
      })

      renderPage()

      const billBtn = screen.getByRole('button', { name: /Mark as billed/i })
      fireEvent.click(billBtn)

      const confirmBtn = screen.getByRole('button', { name: /Confirm 1 line/i })
      fireEvent.click(confirmBtn)

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Mark as billed' })).toBeNull()
        expect(document.activeElement).toBe(screen.getByText('Bills'))
      })
    })

    it('after Undo Cancel, focus returns to the Undo button that opened it', async () => {
      renderPage()

      const undoBtn = screen.getByRole('button', { name: 'Undo INV-001' })
      fireEvent.click(undoBtn)

      expect(screen.getByRole('heading', { name: 'Undo INV-001?' })).toBeInTheDocument()

      const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
      fireEvent.click(cancelBtn)

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Undo INV-001?' })).toBeNull()
        expect(document.activeElement).toBe(undoBtn)
      })
    })

    it('after Undo succeeds, focus moves to Bills heading', async () => {
      mockUndoPartnerBill.mockReturnValue({
        unwrap: () => Promise.resolve({ id: 'bill-1' }),
      })

      renderPage()

      const undoBtn = screen.getByRole('button', { name: 'Undo INV-001' })
      fireEvent.click(undoBtn)

      const textarea = screen.getByLabelText('Why')
      fireEvent.change(textarea, { target: { value: 'Invoicing error' } })

      const confirmUndoBtn = screen.getByRole('button', { name: 'Undo bill' })
      fireEvent.click(confirmUndoBtn)

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Undo INV-001?' })).toBeNull()
        expect(document.activeElement).toBe(screen.getByText('Bills'))
      })
    })
  })

  it('with a fixture in two currencies (EUR and USD): totals show both figures joined with " · ", never one summed figure', () => {
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      currentData: {
        ...sampleData,
        totals: [
          { currencyCode: 'EUR', charged: 3500, billed: 1500, unbilled: 2000 },
          { currencyCode: 'USD', charged: 5000, billed: 2000, unbilled: 3000 },
        ],
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    renderPage()

    const totalsSection = screen.getByRole('region', { name: 'Totals' })
    expect(within(totalsSection).getByText('€35.00 · US$50.00')).toBeInTheDocument()
    expect(within(totalsSection).getByText('€15.00 · US$20.00')).toBeInTheDocument()
    expect(within(totalsSection).getByText('€20.00 · US$30.00')).toBeInTheDocument()

    // Never a single summed figure across currencies
    expect(within(totalsSection).queryByText(/85/)).toBeNull()
  })

  it('each Statement link has target="_blank" and rel="noopener noreferrer"; while the month is not known yet the description "Charges in , Athens time." never appears', () => {
    const { unmount } = renderPage()

    const statementLinks = screen.getAllByRole('link', { name: /Statement for/i })
    expect(statementLinks.length).toBeGreaterThan(0)
    for (const link of statementLinks) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }

    unmount()

    mockRouter = {
      pathname: '/charges/[month]/[partnerId]',
      query: { partnerId: 'p-1' },
      isReady: false,
      push: jest.fn(),
    }
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      currentData: undefined,
      isLoading: true,
      isFetching: false,
      isError: false,
    })

    renderPage()

    expect(screen.queryByText('Charges in , Athens time.')).toBeNull()
    expect(screen.queryByText(/Charges in , Athens time/)).toBeNull()
  })

  it('scans visible text on PartnerMonthPage for "fee" and "delivery price", allowing only DELIVERY_FEE_NOTE', () => {
    const { container } = renderPage()
    const textContent = container.textContent || ''

    // Remove allowed note
    const sanitized = textContent.replace(DELIVERY_FEE_NOTE, '')

    expect(sanitized).not.toMatch(/\bfee\b/i)
    expect(sanitized).not.toMatch(/delivery price/i)
  })
})

describe('PartnerMonthPage (spec 0103, AC-10, AC-12 to AC-16, AC-18)', () => {
  let store: ReturnType<typeof makeStore>

  const answer = (over: Record<string, unknown> = {}) => {
    mockUseGetPartnerChargePartnerMonthQuery.mockReturnValue({
      data: sampleData,
      currentData: sampleData,
      error: undefined,
      isFetching: false,
      refetch: jest.fn(),
      ...over,
    })
  }

  const unanswered = (over: Record<string, unknown> = {}) => answer({ data: undefined, currentData: undefined, ...over })

  const month = (data: Partial<PartnerChargePartnerMonthDto>) => {
    const whole = { ...sampleData, ...data }
    answer({ data: whole, currentData: whole })
  }

  beforeEach(() => {
    jest.clearAllMocks()
    store = makeStore()
    mockRouter = {
      pathname: '/charges/[month]/[partnerId]',
      query: { month: '2026-11', partnerId: 'p-1' },
      isReady: true,
      push: jest.fn(),
    }
    answer()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  const renderIn = (language: 'en' | 'el') =>
    render(
      <Provider store={store}>
        <I18nextProvider i18n={createI18n(language)}>
          <PartnerMonthPage />
        </I18nextProvider>
      </Provider>
    )

  const wayBack = () => within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Charges' })

  it('has the restaurant as h1 and the month as h2, and the arrows keep the restaurant', () => {
    jest.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') })
    renderIn('en')

    expect(screen.getByRole('heading', { level: 1, name: 'Nosh' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'November 2026' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/charges/[month]/[partnerId]',
      query: { month: '2026-10', partnerId: 'p-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/charges/[month]/[partnerId]',
      query: { month: '2026-12', partnerId: 'p-1' },
    })
  })

  it('leads no further than the present month', () => {
    jest.useFakeTimers({ now: new Date('2026-11-15T10:00:00Z') })
    renderIn('en')

    const next = screen.getByRole('button', { name: 'Next' })
    expect(next).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(next)
    expect(mockRouter.push).not.toHaveBeenCalled()
  })

  it('leads back to the same month of all restaurants', () => {
    renderIn('en')

    expect(wayBack()).toHaveAttribute('href', '/charges?month=2026-11')
    fireEvent.click(wayBack())
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/charges', query: { month: '2026-11' } })
  })

  it('says not found only when the server says so, and keeps the way back and the arrows', () => {
    unanswered({ error: { statusCode: 404 } })
    renderIn('en')

    expect(screen.getByText('This restaurant was not found.')).toBeInTheDocument()
    expect(wayBack()).toHaveAttribute('href', '/charges?month=2026-11')
    expect(screen.getByRole('button', { name: 'Previous' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('says a failed load is a failed load, with Try again that keeps the keyboard place', () => {
    const refetch = jest.fn()
    unanswered({ error: { statusCode: 500 }, refetch })
    renderIn('en')

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the charges.')
    expect(screen.queryByText('This restaurant was not found.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(document.activeElement).not.toBe(document.body)
  })

  it('keeps what stands after a failed refresh', () => {
    answer({ error: { statusCode: 500 } })
    renderIn('en')

    expect(screen.getByRole('status')).toHaveTextContent('Could not refresh.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ORD-1 · 111111' })).toBeInTheDocument()
  })

  it('an address that names no month has the sentence, the way back and no arrows', () => {
    mockRouter.query = { month: '2026-13', partnerId: 'p-1' }
    unanswered()
    renderIn('en')

    expect(screen.getByText('This address does not name a month (YYYY-MM).')).toBeInTheDocument()
    expect(wayBack()).toHaveAttribute('href', '/charges')
    expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Mark as billed/ })).toBeNull()
  })

  // Each total is a term and what stands under it, read together.
  const totalText = (label: string, region: string) => {
    const term = within(screen.getByRole('region', { name: region })).getByText(label, { selector: 'dt' })
    return Array.from(present(term.parentElement).querySelectorAll('dd')).map((dd) => dd.textContent)
  }

  it('gives each total its own number of lines', () => {
    month({
      charges: [...sampleData.charges, { ...present(sampleData.charges[0]), id: 'charge-3' }],
    })
    renderIn('en')

    expect(totalText('Charged', 'Totals')).toEqual(['€20.40', '3 lines'])
    expect(totalText('Billed', 'Totals')).toEqual(['€8.00', '1 line'])
    expect(totalText('Unbilled', 'Totals')).toEqual(['€12.40', '2 lines'])
  })

  it('words the totals in Greek, with "καμία" where a total has no line', () => {
    month({
      charges: [present(sampleData.charges[0])],
      totals: [{ currencyCode: 'EUR', charged: 1240, billed: 0, unbilled: 1240 }],
    })
    renderIn('el')

    expect(totalText('Χρεώθηκαν', 'Σύνολα')[1]).toBe('1 γραμμή')
    expect(totalText('Τιμολογήθηκαν', 'Σύνολα')[1]).toBe('καμία')
    expect(totalText('Προς τιμολόγηση', 'Σύνολα')[1]).toBe('1 γραμμή')
  })

  it('a month with no charge shows zero totals with "none", one sentence for the lines, the note under it, and the bills', () => {
    month({ charges: [], totals: [] })
    renderIn('en')

    expect(totalText('Charged', 'Totals')).toEqual(['€0.00', 'none'])
    expect(totalText('Billed', 'Totals')).toEqual(['€0.00', 'none'])
    expect(totalText('Unbilled', 'Totals')).toEqual(['€0.00', 'none'])
    const sentence = screen.getByText('No charges in November 2026')
    const feeNote = screen.getByText(DELIVERY_FEE_NOTE)
    expect(sentence.compareDocumentPosition(feeNote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('button', { name: 'Undo INV-001' })).toBeInTheDocument()
  })

  it('puts the note on delivery fees under the lines, before the bills', () => {
    renderIn('en')

    const feeNote = screen.getByText(DELIVERY_FEE_NOTE)
    expect(screen.getByRole('table').compareDocumentPosition(feeNote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const bills = screen.getByRole('heading', { name: 'Bills' })
    expect(feeNote.compareDocumentPosition(bills) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('makes each line a block on a phone: the table stacks and its cells carry their words', () => {
    renderIn('en')

    const table = screen.getByRole('table', { name: 'Lines' })
    expect(table).toHaveClass('max-md:block')
    const cells = within(present(within(table).getAllByRole('row')[1])).getAllByRole('cell')
    expect(cells.map((cell) => cell.querySelector('[aria-hidden="true"]')?.textContent ?? null)).toEqual([
      null,
      'Order',
      'Reason',
      'Amount',
      'Billing',
    ])
  })

  it('lists the lines oldest first, as the server gives them', () => {
    renderIn('en')

    const rows = within(screen.getByRole('table', { name: 'Lines' })).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('10/11/2026 10:00')
    expect(rows[0]).toHaveTextContent('Not billed')
    expect(rows[1]).toHaveTextContent('12/11/2026 12:00')
    expect(rows[1]).toHaveTextContent('INV-001')
  })

  it('strikes through the name of an undone bill only, and gives each bill its Statement', () => {
    renderIn('en')

    const items = screen.getAllByRole('listitem').filter((item) => within(item).queryByText('Statement'))
    expect(items).toHaveLength(2)
    expect(within(present(items[0])).getByText('INV-001')).not.toHaveClass('line-through')
    expect(within(present(items[1])).getByText(/^Billed 14\/11\/2026/, { selector: 'p.font-medium' })).toHaveClass('line-through')
    expect(items[1]).toHaveTextContent('Mistake in lines')
    expect(within(present(items[1])).queryByRole('button')).toBeNull()
  })

  it('the Mark as billed total follows a line that another admin billed while the dialog was open', () => {
    const second = { ...present(sampleData.charges[0]), id: 'charge-3', amount: 300 }
    month({ charges: [present(sampleData.charges[0]), second] })
    const page = () => (
      <Provider store={store}>
        <PartnerMonthPage />
      </Provider>
    )
    const { rerender } = render(page())
    fireEvent.click(screen.getByRole('button', { name: 'Mark as billed' }))
    const dialog = () => within(screen.getByRole('dialog'))
    expect(dialog().getByText('€15.40')).toBeInTheDocument()

    month({ charges: [second] })
    rerender(page())

    expect(dialog().getAllByRole('checkbox')).toHaveLength(1)
    expect(dialog().queryByText('€15.40')).toBeNull()
    expect(dialog().getByText('Total').parentElement).toHaveTextContent('€3.00')
  })
})
