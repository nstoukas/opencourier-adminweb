import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { CourierStatementsCard } from './CourierStatementsCard'
import type { CourierStatementsAdminDto, StatementDownloadAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): the list of past statement downloads names the admin as
// "Name (login email)" when they set a display name (`adminName`), and by the login email alone when not.

const mockUseGetCourierStatementsQuery = jest.fn()
jest.mock('../../api/statementApi', () => ({
  useGetCourierStatementsQuery: () => mockUseGetCourierStatementsQuery(),
  downloadStatement: jest.fn(),
  refreshCourierStatements: () => ({ type: 'test/refresh' }),
}))

jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useDispatch: () => jest.fn(),
}))

jest.mock('../../hooks/useAppSelector', () => ({
  __esModule: true,
  default: (selector: (state: unknown) => unknown) => selector({ auth: { accessToken: 'admin-token' } }),
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: { accessToken: 'admin-token' } }),
}))

const download = (overrides: Partial<StatementDownloadAdminDto>): StatementDownloadAdminDto => ({
  id: 'dl-1',
  month: '2026-10',
  format: 'pdf',
  createdAt: '2026-11-20T09:15:00.000Z',
  adminEmail: 'anna.admin@coop.gr',
  ...overrides,
})

function renderIn(language: 'en' | 'el', downloads: StatementDownloadAdminDto[]) {
  const data: CourierStatementsAdminDto = { months: ['2026-10'], downloads }
  mockUseGetCourierStatementsQuery.mockReturnValue({ data, isError: false, isLoading: false })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CourierStatementsCard courierId="rider-1" />
    </I18nextProvider>
  )
}

describe('CourierStatementsCard: who downloaded a statement (row 268)', () => {
  it.each([
    ['en' as const, 'by Anna Admin (anna.admin@coop.gr)'],
    ['el' as const, 'από Anna Admin (anna.admin@coop.gr)'],
  ])('(%s) an admin with a display name reads "Name (login email)"', (language, expected) => {
    renderIn(language, [download({ adminName: 'Anna Admin' })])

    expect(screen.getByRole('listitem')).toHaveTextContent(expected)
  })

  it.each([
    ['en' as const, 'by anna.admin@coop.gr'],
    ['el' as const, 'από anna.admin@coop.gr'],
  ])('(%s) no display name: the login email alone, no brackets', (language, expected) => {
    renderIn(language, [download({ adminName: null })])

    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent(expected)
    expect(row).not.toHaveTextContent('(')
  })

  it('an older backend that sends no adminName still shows the login email', () => {
    renderIn('en', [download({})])

    expect(screen.getByRole('listitem')).toHaveTextContent('by anna.admin@coop.gr')
  })

  it('a name with no email still says who: the name, never a blank "by"', () => {
    renderIn('en', [download({ adminName: 'Anna Admin', adminEmail: null })])

    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent('by Anna Admin')
    expect(row.textContent).not.toContain('null')
  })

  it('neither a name nor an email: no "by" at all', () => {
    renderIn('en', [download({ adminName: null, adminEmail: null })])

    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent('2026-10 PDF')
    expect(row.textContent).not.toMatch(/\bby\b/)
  })
})
