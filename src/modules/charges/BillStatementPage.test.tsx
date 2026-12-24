import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { BillStatementPage } from './BillStatementPage'
import { useGetPartnerBillStatementQuery } from '@/api/partnerChargeApi'
import BillStatementRoute from '@/pages/charges/statement/[billId]'
import { el } from '@/i18n/resources/el'
import type { PartnerBillStatementDto } from '@/backend-admin-sdk'

const GREEK = {
  statementTitle: el.charges.statement.title,
  total: el.charges.statement.total,
  notATaxDocument: el.charges.statement.notATaxDocument,
  deliveryFeeNote: el.charges.statement.customerPaysDelivery,
  undoneBanner: el.charges.statement.undoneBanner,
}

let mockRouter = {
  pathname: '/charges/statement/[billId]',
  query: { billId: 'bill-1' } as Record<string, string | undefined>,
  isReady: true,
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

jest.mock('../../api/partnerChargeApi', () => ({
  useGetPartnerBillStatementQuery: jest.fn(),
}))

jest.mock('../../components/layouts/AdminSidebar', () => ({
  useCoopName: () => 'Συνεταιρισμός Εργαζομένων Βόλου',
}))

const mockUseGetPartnerBillStatementQuery = useGetPartnerBillStatementQuery as jest.Mock

const sampleStatement: PartnerBillStatementDto = {
  partner: {
    name: 'Nosh',
    pickupAddress: 'Iasonos 42, Volos',
  },
  month: '2026-11',
  bill: {
    id: 'bill-1',
    month: '2026-11',
    reference: 'ΤΠΥ 41',
    createdAt: '2026-11-18T12:05:00Z',
    billedByLabel: 'admin@coop.gr',
    lineCount: 2,
    totals: [{ currencyCode: 'EUR', amount: 1540 }],
    undoneAt: null,
    undoneByLabel: null,
    undoReason: null,
    chargeIds: ['c-1', 'c-2'],
  },
  lines: [
    {
      id: 'c-1',
      createdAt: '2026-11-10T10:00:00Z',
      happenedAt: '2026-11-10T08:00:00Z',
      reason: 'WAITING',
      waitMinutes: 1,
      removalLabel: null,
      amount: 1240,
      currencyCode: 'EUR',
      deliveryId: 'del-111111111111',
      orderReference: 'ORD-1',
    },
    {
      id: 'c-2',
      createdAt: '2026-11-12T12:00:00Z',
      happenedAt: '2026-11-12T10:00:00Z',
      reason: 'CANCELLATION',
      waitMinutes: null,
      removalLabel: null,
      amount: 300,
      currencyCode: 'EUR',
      deliveryId: 'del-222222222222',
      orderReference: null,
    },
  ],
  totals: [{ currencyCode: 'EUR', amount: 1540 }],
}

// The value, or a failed test that says it is missing.
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('an element or item the test needs is missing')
  return value
}

describe('BillStatementPage (spec 0036, AC-9)', () => {
  const originalPrint = window.print

  beforeEach(() => {
    jest.clearAllMocks()
    window.print = jest.fn()
    mockRouter = {
      pathname: '/charges/statement/[billId]',
      query: { billId: 'bill-1' },
      isReady: true,
    }
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      currentData: sampleStatement,
      isLoading: false,
      isFetching: false,
      isError: false,
    })
  })

  afterAll(() => {
    window.print = originalPrint
  })

  it('renders Greek header with co-op name, restaurant name, pickup address, Greek month and label', () => {
    render(<BillStatementPage />)

    expect(screen.getByText('Συνεταιρισμός Εργαζομένων Βόλου')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: GREEK.statementTitle })).toBeInTheDocument()
    expect(screen.getByText('Nosh')).toBeInTheDocument()
    expect(screen.getByText('Iasonos 42, Volos')).toBeInTheDocument()
    expect(screen.getByText('Νοέμβριος 2026')).toBeInTheDocument()
    // The bill with its day (spec 0103, AC-19), on Athens' clock (12:05 UTC = 14:05 Athens)
    expect(screen.getByText('ΤΠΥ 41, 18/11/2026 14:05')).toBeInTheDocument()
  })

  it('omits pickup address when pickupAddress is null', () => {
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      currentData: {
        ...sampleStatement,
        partner: { name: 'Souvlaki Bar', pickupAddress: null },
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<BillStatementPage />)
    expect(screen.getByText('Souvlaki Bar')).toBeInTheDocument()
    expect(screen.queryByText('Iasonos 42, Volos')).toBeNull()
  })

  it('renders lines table with Greek reasons and Greek amounts', () => {
    render(<BillStatementPage />)

    // Wait line: 1 min -> 1 λεπτό
    expect(
      screen.getByText('Αναμονή διανομέα, 1 λεπτό μετά την ώρα που είχε συμφωνηθεί')
    ).toBeInTheDocument()
    // Cancellation line
    expect(
      screen.getByText('Ακύρωση αφού διανομέας είχε αποδεχτεί την παραγγελία')
    ).toBeInTheDocument()

    // orderLabel: ORD-1 for c-1, 222222 (short id) for c-2
    expect(screen.getByText('ORD-1')).toBeInTheDocument()
    expect(screen.getByText('222222')).toBeInTheDocument()

    // Amounts format (12,40 € and 3,00 €)
    expect(screen.getByText(/^12,40[\s\u00A0]€$/)).toBeInTheDocument()
    expect(screen.getByText(/^3,00[\s\u00A0]€$/)).toBeInTheDocument()

    // Total row
    expect(screen.getByText(GREEK.total)).toBeInTheDocument()
    expect(screen.getByText(/^15,40[\s\u00A0]€$/)).toBeInTheDocument()
  })

  it('renders both fixed Greek sentences at the bottom', () => {
    render(<BillStatementPage />)

    expect(screen.getByText(GREEK.notATaxDocument)).toBeInTheDocument()
    expect(screen.getByText(GREEK.deliveryFeeNote)).toBeInTheDocument()
  })

  it('does NOT render "Ακυρώθηκε" banner when bill is not undone', () => {
    render(<BillStatementPage />)
    expect(screen.queryByText(GREEK.undoneBanner)).toBeNull()
  })

  it('renders "Ακυρώθηκε" banner when bill is undone', () => {
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      currentData: {
        ...sampleStatement,
        bill: {
          ...sampleStatement.bill,
          undoneAt: '2026-11-18T14:00:00Z',
          undoneByLabel: 'admin@coop.gr',
          undoReason: 'Wrong invoice number',
        },
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })

    render(<BillStatementPage />)

    const banner = screen.getByRole('status')
    expect(banner).toHaveTextContent(GREEK.undoneBanner)
  })

  it('Print button is wrapped in a container carrying "print:hidden" and triggers window.print', () => {
    render(<BillStatementPage />)

    const printButton = screen.getByRole('button', { name: /Print/i })
    expect(printButton.parentElement).toHaveClass('print:hidden')

    fireEvent.click(printButton)
    expect(window.print).toHaveBeenCalledTimes(1)
  })

  it('the Print button follows the reader language while statement body stays Greek (cross check 11)', () => {
    // With English reader
    const i18nEn = createI18n('en')
    const { unmount } = render(
      <I18nextProvider i18n={i18nEn}>
        <BillStatementPage />
      </I18nextProvider>
    )

    const printButtonEn = screen.getByRole('button', { name: 'Print' })
    expect(printButtonEn).toHaveAttribute('lang', 'en')
    expect(screen.getByText(GREEK.statementTitle)).toBeInTheDocument()
    unmount()

    // With Greek reader
    const i18nEl = createI18n('el')
    render(
      <I18nextProvider i18n={i18nEl}>
        <BillStatementPage />
      </I18nextProvider>
    )

    const printButtonEl = screen.getByRole('button', { name: 'Εκτύπωση' })
    expect(printButtonEl).toHaveAttribute('lang', 'el')
    expect(screen.getByText(GREEK.statementTitle)).toBeInTheDocument()
  })

  it('shows error state "This bill was not found." on 404 error', () => {
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      currentData: undefined,
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { statusCode: 404 },
    })

    render(<BillStatementPage />)
    expect(screen.getByText('This bill was not found.')).toBeInTheDocument()
  })
})

describe('BillStatementPage, the printed bill (spec 0103, AC-19 to AC-22)', () => {
  const refetch = jest.fn()
  // The shape of an RTK Query result.
  const answer = (over: Record<string, unknown>) =>
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      data: undefined,
      currentData: undefined,
      error: undefined,
      isFetching: false,
      refetch,
      ...over,
    })
  const inLanguage = (language: 'en' | 'el') =>
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <BillStatementPage />
      </I18nextProvider>,
    )

  beforeEach(() => {
    jest.clearAllMocks()
    mockRouter = { pathname: '/charges/statement/[billId]', query: { billId: 'bill-1' }, isReady: true }
    answer({ currentData: sampleStatement, data: sampleStatement })
  })

  it('stands outside the admin frame', () => {
    expect(BillStatementRoute.getLayout).toBeUndefined()
  })

  it.each(['en', 'el'] as const)('is Greek for a reader of %s: column heads, names of the parts, lang="el"', (language) => {
    inLanguage(language)
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'el')
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(
      ['when', 'order', 'reason', 'amount'].map((key) => (el.charges.statement.columns as Record<string, string>)[key]),
    )
    expect(screen.getByText(el.charges.statement.csv.restaurant)).toBeInTheDocument()
    expect(screen.getByText(el.charges.statement.csv.bill)).toBeInTheDocument()
    expect(screen.getByText('Νοέμβριος 2026')).toBeInTheDocument()
  })

  // On a phone each line is shown as a block, which makes a browser forget it is a table unless the roles are said.
  it('says the table roles out loud on the table, its groups, rows, heads and cells', () => {
    const { container } = render(<BillStatementPage />)
    const roles = (selector: string) =>
      Array.from(container.querySelectorAll(selector), (node) => node.getAttribute('role'))
    expect(roles('table')).toEqual(['table'])
    expect(roles('thead, tbody')).toEqual(['rowgroup', 'rowgroup'])
    expect(roles('tr')).toEqual(['row', 'row', 'row'])
    expect(roles('th')).toEqual(Array(4).fill('columnheader'))
    expect(roles('td')).toEqual(Array(8).fill('cell'))
  })

  it('keeps each line, the total and the closing sentences whole on a sheet, with the total after the table', () => {
    const { container } = render(<BillStatementPage />)
    for (const row of Array.from(container.querySelectorAll('tbody tr'))) expect(row).toHaveClass('break-inside-avoid')
    // A table foot is printed again on every sheet, so the total is not in the table.
    expect(container.querySelector('tfoot')).toBeNull()
    const total = present(screen.getByText(GREEK.total).parentElement)
    expect(total.closest('table')).toBeNull()
    expect(total).toHaveClass('break-inside-avoid')
    expect(container.querySelector('footer')).toHaveClass('break-inside-avoid')
    expect(container.querySelector('thead')).toHaveClass('print:table-header-group')
  })

  it('carries the sign, and no file to download', () => {
    const { container } = render(<BillStatementPage />)
    expect(container.querySelector('img')).toHaveAttribute('src', '/opencourier-sign.png')
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('an undone bill has a black framed box with the word and the day, and never the reason', () => {
    const undone = {
      ...sampleStatement,
      bill: {
        ...sampleStatement.bill,
        undoneAt: '2026-11-19T14:00:00Z',
        undoneByLabel: 'someone@coop.gr',
        undoReason: 'λάθος αριθμός τιμολογίου',
      },
    }
    answer({ currentData: undone })
    const { container } = render(<BillStatementPage />)
    const box = screen.getByRole('status')
    expect(box).toHaveTextContent('Ακυρώθηκε')
    expect(box).toHaveTextContent('19/11/2026')
    expect(box).toHaveClass('border-2', 'border-black')
    expect(box.className).not.toMatch(/print:hidden|bg-/)
    expect(container).not.toHaveTextContent('λάθος αριθμός τιμολογίου')
    expect(container).not.toHaveTextContent('someone@coop.gr')
  })

  it.each([
    ['en', 'Loading…'],
    ['el', el.common.loading],
  ] as const)('says it is loading in the reader\'s language (%s), with nothing to print', (language, words) => {
    answer({ isFetching: true })
    inLanguage(language)
    expect(screen.getByRole('status').textContent).toBe(createI18n(language).t('common.loading'))
    expect(words).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each(['en', 'el'] as const)('says "not found" in %s, with no Try again', (language) => {
    answer({ error: { statusCode: 404 } })
    inLanguage(language)
    const words = createI18n(language).t('charges.statementPage.notFound')
    expect(screen.getByRole('alert')).toHaveTextContent(words)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    ['en', 'Try again'],
    ['el', el.common.tryAgain],
  ] as const)('says the load failed in %s, and Try again asks again', (language, tryAgain) => {
    answer({ error: { statusCode: 500 } })
    inLanguage(language)
    const i18n = createI18n(language)
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('charges.statementPage.loadFailed'))
    expect(screen.getByRole('alert')).not.toHaveTextContent(i18n.t('charges.statementPage.notFound'))
    fireEvent.click(screen.getByRole('button', { name: tryAgain }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('keeps Try again, and the keyboard on it, while the new try runs', () => {
    answer({ error: { statusCode: 500 } })
    const { rerender } = render(<BillStatementPage />)
    const button = screen.getByRole('button', { name: 'Try again' })
    button.focus()
    answer({ error: { statusCode: 500 }, isFetching: true })
    rerender(<BillStatementPage />)
    expect(screen.getByRole('button', { name: 'Try again' })).toBe(button)
    expect(button).toHaveFocus()
    expect(screen.queryByText('Loading…')).toBeNull()
  })

  // AC-22, AC-25: Try again leaves the page with the error, so the keyboard's place must not fall to the body.
  it('keeps the keyboard\'s place on the box round the bill once Try again has worked', () => {
    answer({ error: { statusCode: 500 } })
    const { container, rerender } = render(<BillStatementPage />)
    const button = screen.getByRole('button', { name: 'Try again' })
    button.focus()
    fireEvent.click(button)
    answer({ currentData: sampleStatement, data: sampleStatement })
    rerender(<BillStatementPage />)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(document.body).not.toHaveFocus()
    expect(container.firstElementChild).toContainElement(screen.getByRole('main'))
    expect(container.firstElementChild).toHaveFocus()
  })

  it('never shows another bill\'s answer while this one loads', () => {
    answer({ data: sampleStatement, currentData: undefined, isFetching: true })
    render(<BillStatementPage />)
    expect(screen.queryByText('Nosh')).toBeNull()
  })
})

// Row 388: the printed bill is Greek, whatever the admin reads the dashboard in.
describe('BillStatementPage removal reasons (row 388)', () => {
  it.each(['el', 'en'] as const)('prints the Greek label for a reader in %s, else the English one', (language) => {
    mockRouter = { pathname: '/charges/statement/[billId]', query: { billId: 'bill-1' }, isReady: true }
    const line = present(sampleStatement.lines[1])
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      currentData: {
        ...sampleStatement,
        lines: [
          { ...line, id: 'r-1', reason: 'REMOVAL', removalLabel: 'Moped breakdown', removalLabelEl: 'Βλάβη μηχανής' },
          { ...line, id: 'r-2', reason: 'REMOVAL', removalLabel: 'Flat tyre', removalLabelEl: null },
        ],
      },
      isLoading: false,
      isFetching: false,
      isError: false,
    })
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <BillStatementPage />
      </I18nextProvider>
    )

    expect(document.body).toHaveTextContent('Βλάβη μηχανής')
    expect(document.body).not.toHaveTextContent('Moped breakdown')
    expect(document.body).toHaveTextContent('Flat tyre')
  })
})
