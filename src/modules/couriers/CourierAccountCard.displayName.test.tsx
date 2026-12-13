import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { CourierAccountCard } from './CourierAccountCard'
import type { CourierAccountChangeAdminDto, CourierAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): a rider's account history names the admin who acted as
// "Name (login email)" when the admin set a display name (`actorName`), and by the login email alone when not.

const mockUseGetCourierAccountChangesQuery = jest.fn()
jest.mock('../../api/courierAccountApi', () => ({
  useGetCourierAccountQuery: () => ({
    data: { email: 'nikos@coop.gr', deactivatedAt: null, emergencyContactName: null, emergencyContactPhone: null },
    isError: false,
    isLoading: false,
  }),
  useGetCourierAccountChangesQuery: () => mockUseGetCourierAccountChangesQuery(),
  useDeactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useReactivateCourierMutation: () => [jest.fn(), { isLoading: false }],
  useEditCourierDetailsMutation: () => [jest.fn(), { isLoading: false }],
}))

jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: jest.fn() }) }
})

const rider = {
  id: 'rider-1',
  firstName: 'Nikos',
  lastName: 'Pappas',
  phoneNumber: '+306912345678',
  status: 'OFFLINE',
  deliverySetting: 'MANUAL',
  userId: 'user-1',
  createdAt: new Date('2026-07-15T10:00:00.000Z'),
  deactivatedAt: null,
} as unknown as CourierAdminDto

const change = (overrides: Partial<CourierAccountChangeAdminDto>): CourierAccountChangeAdminDto => ({
  id: 'change-1',
  kind: 'PASSWORD_CHANGED',
  field: null,
  oldValue: null,
  newValue: null,
  reason: null,
  actorIsRider: false,
  actorEmail: 'anna.admin@coop.gr',
  createdAt: '2026-11-21T10:00:00.000Z',
  ...overrides,
})

function renderIn(language: 'en' | 'el', changes: CourierAccountChangeAdminDto[]) {
  mockUseGetCourierAccountChangesQuery.mockReturnValue({ data: changes, isError: false, isLoading: false })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CourierAccountCard courier={rider} name="Nikos Pappas" />
    </I18nextProvider>
  )
}

describe('CourierAccountCard: the admin in the account history (row 268)', () => {
  it.each([
    ['en' as const, 'by Anna Admin (anna.admin@coop.gr)'],
    ['el' as const, 'από Anna Admin (anna.admin@coop.gr)'],
  ])('(%s) an admin with a display name reads "Name (login email)"', (language, expected) => {
    renderIn(language, [change({ actorName: 'Anna Admin' })])

    const [line] = screen.getAllByRole('listitem')
    expect(line).toHaveTextContent(expected)
  })

  it.each([
    ['en' as const, 'by anna.admin@coop.gr'],
    ['el' as const, 'από anna.admin@coop.gr'],
  ])('(%s) an admin with no display name reads by the login email alone, with no brackets', (language, expected) => {
    renderIn(language, [change({ actorName: null })])

    const [line] = screen.getAllByRole('listitem')
    expect(line).toHaveTextContent(expected)
    expect(line).not.toHaveTextContent('(')
  })

  it('an older backend that sends no actorName still shows the login email', () => {
    renderIn('en', [change({})])

    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('by anna.admin@coop.gr')
  })

  it('a name of only spaces counts as no name', () => {
    renderIn('en', [change({ actorName: '   ' })])

    const [line] = screen.getAllByRole('listitem')
    expect(line).toHaveTextContent('by anna.admin@coop.gr')
    expect(line).not.toHaveTextContent('(')
  })

  it.each([
    ['en' as const, 'by an admin'],
    ['el' as const, 'από διαχειριστή'],
  ])('(%s) an admin with neither a name nor an email reads "an admin"', (language, expected) => {
    renderIn(language, [change({ actorName: null, actorEmail: null })])

    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent(expected)
  })

  it('a rider acting on their own account stays "by the rider", never an admin name', () => {
    renderIn('en', [change({ actorIsRider: true, actorEmail: 'nikos@coop.gr', actorName: 'Someone' })])

    const [line] = screen.getAllByRole('listitem')
    expect(line).toHaveTextContent('by the rider')
    expect(line).not.toHaveTextContent('Someone')
  })
})
