// Row 442: an English reader's page loads English texts only (no Greek bundle in i18next), yet the
// restaurant's printable statement and the CSV export still render in Greek via tGreek.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import type { PartnerBillStatementDto } from '@/backend-admin-sdk'
import { startI18n } from '@/i18n/startI18n'
import { el } from '@/i18n/resources/el'
import { en } from '@/i18n/resources/en'
import { BillStatementPage } from './BillStatementPage'
import { buildChargesCsv, type CsvChargeLine } from './chargesCsv'
import { tGreek } from './greekStatement'

jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: '/charges/statement/[billId]',
    query: { billId: 'bill-one-lang' },
    isReady: true,
  }),
}))

const mockUseGetPartnerBillStatementQuery = jest.fn()
jest.mock('../../api/partnerChargeApi', () => ({
  useGetPartnerBillStatementQuery: (...args: unknown[]) => mockUseGetPartnerBillStatementQuery(...args),
}))

jest.mock('../../components/layouts/AdminSidebar', () => ({
  useCoopName: () => 'Συνεταιρισμός Εργαζομένων Βόλου',
}))

const sampleStatement: PartnerBillStatementDto = {
  partner: {
    name: 'Nosh',
    pickupAddress: 'Iasonos 42, Volos',
  },
  month: '2026-11',
  bill: {
    id: 'bill-one-lang',
    month: '2026-11',
    reference: null,
    createdAt: '2026-11-18T12:05:00Z',
    billedByLabel: 'admin@coop.gr',
    lineCount: 3,
    totals: [{ currencyCode: 'EUR', amount: 1840 }],
    undoneAt: null,
    undoneByLabel: null,
    undoReason: null,
    chargeIds: ['c-1', 'c-2', 'c-3'],
  },
  totals: [{ currencyCode: 'EUR', amount: 1840 }],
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
      orderReference: 'ORD-2',
    },
    {
      id: 'c-3',
      createdAt: '2026-11-13T12:00:00Z',
      happenedAt: '2026-11-13T10:00:00Z',
      reason: 'SPLIT_LEG',
      waitMinutes: null,
      removalLabel: null,
      amount: 300,
      currencyCode: 'EUR',
      deliveryId: 'del-333333333333',
      orderReference: 'ORD-3',
    },
  ],
}

describe('Greek statement and CSV when only English is loaded (row 442)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseGetPartnerBillStatementQuery.mockReturnValue({
      currentData: sampleStatement,
      error: undefined,
      isFetching: false,
      refetch: jest.fn(),
    })
  })

  it('renders BillStatementPage in Greek while the reader i18n has English only, keeping the Print button English', () => {
    const englishOnly = startI18n('en', { en: { translation: en } })
    expect(englishOnly.hasResourceBundle('en', 'translation')).toBe(true)
    expect(englishOnly.hasResourceBundle('el', 'translation')).toBe(false)

    render(
      <I18nextProvider i18n={englishOnly}>
        <BillStatementPage />
      </I18nextProvider>
    )

    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('lang', 'el')

    // Greek statement words come from el.charges.statement.* (never raw keys).
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(el.charges.statement.title)
    expect(screen.getByText(el.charges.statement.total)).toBeInTheDocument()
    expect(screen.getByText(el.charges.statement.notATaxDocument)).toBeInTheDocument()
    expect(screen.getByText(el.charges.statement.customerPaysDelivery)).toBeInTheDocument()
    expect(screen.getByText(el.charges.statement.reason.cancellation)).toBeInTheDocument()
    expect(screen.getByText(el.charges.statement.reason.splitLeg)).toBeInTheDocument()
    expect(
      screen.getByText(el.charges.statement.reason.waitingMinutes_one.replace('{{count}}', '1'))
    ).toBeInTheDocument()
    expect(main.textContent).not.toContain('charges.statement.')

    // The one admin control stays in the reader's language (English).
    const printButton = screen.getByRole('button', { name: en.charges.statementPage.print })
    expect(printButton).toHaveAttribute('lang', 'en')
  })

  it('builds the CSV in Greek via tGreek without requiring Greek on the reader i18n', () => {
    const englishOnly = startI18n('en', { en: { translation: en } })
    expect(englishOnly.hasResourceBundle('el', 'translation')).toBe(false)

    const lines: CsvChargeLine[] = [
      {
        id: 'c-1',
        partnerName: 'Nosh',
        createdAt: '2026-11-10T10:00:00Z',
        happenedAt: '2026-11-10T08:00:00Z',
        reason: 'WAITING',
        waitMinutes: 5,
        removalLabel: null,
        amount: 500,
        currencyCode: 'EUR',
        deliveryId: 'del-111111111111',
        orderReference: 'ORD-1',
        billId: 'bill-1',
        bill: { id: 'bill-1', reference: null, createdAt: '2026-11-18T12:05:00Z' },
      },
      {
        id: 'c-2',
        partnerName: 'Nosh',
        createdAt: '2026-11-12T12:00:00Z',
        happenedAt: '2026-11-12T10:00:00Z',
        reason: 'CANCELLATION',
        waitMinutes: null,
        removalLabel: null,
        amount: 300,
        currencyCode: 'EUR',
        deliveryId: 'del-222222222222',
        orderReference: 'ORD-2',
        billId: null,
        bill: null,
      },
    ]

    const csv = buildChargesCsv(tGreek, lines)
    const [headerLine, row1, row2] = csv.replace(/^\uFEFF/, '').split('\r\n')

    expect(headerLine).toBe(
      [
        el.charges.statement.csv.restaurant,
        el.charges.statement.csv.when,
        el.charges.statement.csv.order,
        el.charges.statement.csv.reason,
        el.charges.statement.csv.minutesLate,
        el.charges.statement.csv.amount,
        el.charges.statement.csv.currency,
        el.charges.statement.csv.billed,
        el.charges.statement.csv.bill,
        el.charges.statement.csv.deliveryId,
      ].join(';')
    )
    expect(row1).toContain(el.charges.statement.reason.waitingMinutes_other.replace('{{count}}', '5'))
    expect(row1).toContain(`"${el.charges.statement.yes}"`)
    expect(row1).toContain(el.charges.statement.billedAt.replace('{{when}}', '18/11/2026 14:05'))
    expect(row2).toContain(el.charges.statement.reason.cancellation)
    expect(row2).toContain(`"${el.charges.statement.no}"`)
    expect(csv).not.toContain('charges.statement.')
  })
})
