import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { PartnerAvailabilityCard } from './PartnerAvailabilityCard'
import type { PartnerAdminDto, PartnerAvailabilityChangeAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): a restaurant's availability history names an admin who acted as
// "Name (login email)" when they set a display name (`actorName`), and by the login email alone when not.

const mockUseGetPartnerAvailabilityChangesQuery = jest.fn()
jest.mock('../../../api/partnersApi', () => ({
  useDisablePartnerMutation: () => [jest.fn(), { isLoading: false }],
  useEnablePartnerMutation: () => [jest.fn(), { isLoading: false }],
  useGetPartnerAvailabilityChangesQuery: () => mockUseGetPartnerAvailabilityChangesQuery(),
}))
jest.mock('../../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: jest.fn() }) }
})

const partner = {
  id: 'partner-123',
  name: 'Souvlaki Bar',
  phoneNumber: '+302421012345',
  logo: null,
  webhookUrl: null,
  usualPrepMinutes: 15,
  userId: 'u1',
  email: 'souvlaki@bar.gr',
  apiKeyCreatedAt: null,
  pickupAddress: null,
  createdAt: new Date('2026-10-01T10:00:00.000Z'),
  updatedAt: new Date('2026-10-01T10:00:00.000Z'),
  availability: {
    busyExtraMinutes: null,
    pausedUntil: null,
    disabledAt: null,
    disabledReason: null,
    acceptingOrders: true,
    notAcceptingReason: null,
    notAcceptingCode: null,
    notAcceptingParams: null,
  },
} as unknown as PartnerAdminDto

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
  mockUseGetPartnerAvailabilityChangesQuery.mockReturnValue({ data: changes, isLoading: false, isError: false })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PartnerAvailabilityCard partner={partner} />
    </I18nextProvider>
  )
}

describe('PartnerAvailabilityCard: the admin in the availability history (row 268)', () => {
  it.each([
    ['en' as const, '(ADMIN · Eleni Admin (admin@opencourier.org))'],
    ['el' as const, '(Διαχειριστής · Eleni Admin (admin@opencourier.org))'],
  ])('(%s) an admin with a display name reads "Name (login email)"', (language, expected) => {
    renderIn(language, [change({ actorName: 'Eleni Admin' })])

    expect(screen.getByRole('listitem')).toHaveTextContent(expected)
  })

  it.each([
    ['en' as const, '(ADMIN · admin@opencourier.org)'],
    ['el' as const, '(Διαχειριστής · admin@opencourier.org)'],
  ])('(%s) no display name: the login email alone', (language, expected) => {
    renderIn(language, [change({ actorName: null })])

    expect(screen.getByRole('listitem')).toHaveTextContent(expected)
  })

  it('an older backend that sends no actorName still shows the login email', () => {
    renderIn('en', [change({})])

    expect(screen.getByRole('listitem')).toHaveTextContent('(ADMIN · admin@opencourier.org)')
  })

  it('a restaurant acting on its own availability keeps its login (it cannot set a name)', () => {
    renderIn('en', [change({ action: 'BUSY_OFF', actorRole: 'PARTNER', actorEmail: 'chef@souvlaki.gr', actorName: null, reason: null })])

    expect(screen.getByRole('listitem')).toHaveTextContent('(PARTNER · chef@souvlaki.gr)')
  })

  it('neither a name nor an email: the role alone, no dangling dot', () => {
    renderIn('en', [change({ actorName: null, actorEmail: null })])

    const line = screen.getByRole('listitem')
    expect(line).toHaveTextContent('(ADMIN)')
    expect(line.textContent).not.toContain('·')
    expect(line.textContent).not.toContain('null')
  })
})
