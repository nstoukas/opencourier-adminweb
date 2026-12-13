import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { ProductReportRow } from './ProductReportRow'
import type { ProductReportAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): a product report filed by an admin names them as "Name (login email)" when
// they set a display name (`reporterName`), and by the login email alone when not.

jest.mock('../../api/deliveriesApi', () => ({
  useResolveProductReportMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: jest.fn() }) }
})

const report = (overrides: Partial<ProductReportAdminDto>): ProductReportAdminDto => ({
  id: 'report-101',
  deliveryId: 'del-555',
  kind: 'WRONG_ITEM',
  source: 'ADMIN',
  reporterEmail: 'anna.admin@coop.gr',
  itemName: 'Burger Deluxe',
  note: null,
  resolvedAt: null,
  resolution: null,
  createdAt: new Date('2026-11-09T10:00:00Z'),
  ...overrides,
})

function renderIn(language: 'en' | 'el', row: ProductReportAdminDto) {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <ProductReportRow report={row} />
    </I18nextProvider>
  )
}

describe('ProductReportRow: who reported (row 268)', () => {
  it.each([
    ['en' as const, 'Admin · Anna Admin (anna.admin@coop.gr)'],
    ['el' as const, 'Διαχειριστής · Anna Admin (anna.admin@coop.gr)'],
  ])('(%s) an admin with a display name reads "Name (login email)"', (language, expected) => {
    renderIn(language, report({ reporterName: 'Anna Admin' }))

    expect(screen.getByText(expected)).toBeInTheDocument()
  })

  it.each([
    ['en' as const, 'Admin · anna.admin@coop.gr'],
    ['el' as const, 'Διαχειριστής · anna.admin@coop.gr'],
  ])('(%s) no display name: the login email alone', (language, expected) => {
    renderIn(language, report({ reporterName: null }))

    expect(screen.getByText(expected)).toBeInTheDocument()
  })

  it('an older backend that sends no reporterName still shows the login email', () => {
    renderIn('en', report({}))

    expect(screen.getByText('Admin · anna.admin@coop.gr')).toBeInTheDocument()
  })

  it('a rider report keeps the rider login (riders cannot set a name)', () => {
    renderIn('en', report({ source: 'COURIER', reporterEmail: 'rider@example.com', reporterName: null }))

    expect(screen.getByText('Rider · rider@example.com')).toBeInTheDocument()
  })

  it('neither a name nor an email: the source alone', () => {
    renderIn('en', report({ reporterName: null, reporterEmail: null }))

    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.queryByText(/null/)).toBeNull()
  })
})
