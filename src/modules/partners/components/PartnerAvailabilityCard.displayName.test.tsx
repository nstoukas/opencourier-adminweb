import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { PartnerAvailabilityHistoryCard } from './PartnerAvailabilityHistoryCard'
import type { PartnerAvailabilityChangeAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): a restaurant's availability history names an admin who acted as
// "Name (login email)" when they set a display name (`actorName`), and by the login email alone when not.
// Spec 0100: the history is its own card, and who did it is its own line, so no brackets round it.

const mockUseGetPartnerAvailabilityChangesQuery = jest.fn()
jest.mock('../../../api/partnersApi', () => ({
  useGetPartnerAvailabilityChangesQuery: () => mockUseGetPartnerAvailabilityChangesQuery(),
}))
jest.mock('../../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))
const change = (overrides: Partial<PartnerAvailabilityChangeAdminDto>): PartnerAvailabilityChangeAdminDto => ({
  id: 'ch-1',
  action: 'DISABLED',
  actorRole: 'ADMIN',
  actorEmail: 'admin@opencourier.org',
  extraMinutes: null,
  pausedUntil: null,
  reason: 'Non-payment of dues',
  createdAt: new Date('2026-11-09T10:00:00.000Z'),
  ...overrides,
})

function renderIn(language: 'en' | 'el', changes: PartnerAvailabilityChangeAdminDto[]) {
  mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({ currentData: changes, isLoading: false, isError: false })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PartnerAvailabilityHistoryCard partnerId="partner-123" />
    </I18nextProvider>
  )
}

describe('PartnerAvailabilityHistoryCard: the admin in the availability history (row 268)', () => {
  it.each([
    ['en' as const, 'ADMIN · Eleni Admin (admin@opencourier.org)'],
    ['el' as const, 'Διαχειριστής · Eleni Admin (admin@opencourier.org)'],
  ])('(%s) an admin with a display name reads "Name (login email)"', (language, expected) => {
    renderIn(language, [change({ actorName: 'Eleni Admin' })])

    expect(within(screen.getByRole('listitem')).getByText(expected)).toBeInTheDocument()
  })

  it.each([
    ['en' as const, 'ADMIN · admin@opencourier.org'],
    ['el' as const, 'Διαχειριστής · admin@opencourier.org'],
  ])('(%s) no display name: the login email alone', (language, expected) => {
    renderIn(language, [change({ actorName: null })])

    expect(within(screen.getByRole('listitem')).getByText(expected)).toBeInTheDocument()
  })

  it('an older backend that sends no actorName still shows the login email', () => {
    renderIn('en', [change({})])

    expect(within(screen.getByRole('listitem')).getByText('ADMIN · admin@opencourier.org')).toBeInTheDocument()
  })

  it('a restaurant acting on its own availability keeps its login (it cannot set a name)', () => {
    renderIn('en', [change({ action: 'BUSY_OFF', actorRole: 'PARTNER', actorEmail: 'chef@souvlaki.gr', actorName: null, reason: null })])

    expect(within(screen.getByRole('listitem')).getByText('PARTNER · chef@souvlaki.gr')).toBeInTheDocument()
  })

  it('neither a name nor an email: the role alone, no dangling dot', () => {
    renderIn('en', [change({ actorName: null, actorEmail: null })])

    const line = screen.getByRole('listitem')
    expect(within(line).getByText('ADMIN')).toBeInTheDocument()
    expect(line.textContent).not.toContain('·')
    expect(line.textContent).not.toContain('null')
  })
})
