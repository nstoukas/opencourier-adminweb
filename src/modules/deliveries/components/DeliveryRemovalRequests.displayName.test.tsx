import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { DeliveryRemovalRequests } from './DeliveryRemovalRequests'
import { EnumRemovalRequestStatus } from '@/shared-types'
import type { RemovalRequestAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): an answered removal request names the admin who decided as "Name (login)"
// when they set a display name, the login alone when not. The login keeps this line's order: username, else email.

const mockUseGetDeliveryRemovalRequestsQuery = jest.fn()
jest.mock('../../../api/removalRequestApi', () => ({
  useGetDeliveryRemovalRequestsQuery: () => mockUseGetDeliveryRemovalRequestsQuery(),
}))
jest.mock('../../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))

type DecidedBy = RemovalRequestAdminDto['decidedBy']

const request = (status: string, decidedBy: DecidedBy): RemovalRequestAdminDto => ({
  id: 'req-1',
  courierId: 'courier-42',
  courierName: 'Katerina M.',
  label: 'Moped breakdown or accident',
  paidToRider: true,
  chargedToRestaurant: false,
  note: null,
  status: status as RemovalRequestAdminDto['status'],
  createdAt: '2026-11-09T14:30:00.000Z',
  decidedAt: '2026-11-09T14:45:00.000Z',
  decidedBy,
  decisionNote: null,
  payAmount: null,
  payPolicy: null,
  afterPickup: false,
  settledAt: null,
})

function renderIn(language: 'en' | 'el', answered: RemovalRequestAdminDto) {
  mockUseGetDeliveryRemovalRequestsQuery.mockReturnValue({
    currentData: [answered],
    data: [answered],
    isLoading: false,
    isError: false,
  })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <DeliveryRemovalRequests deliveryId="del-100" />
    </I18nextProvider>
  )
}

describe('DeliveryRemovalRequests: who decided (row 268)', () => {
  it.each([
    ['en' as const, EnumRemovalRequestStatus.APPROVED, /Approved by Alex Admin \(alex\) at 16:45/],
    ['en' as const, EnumRemovalRequestStatus.DECLINED, /Declined by Alex Admin \(alex\) at 16:45/],
    ['el' as const, EnumRemovalRequestStatus.APPROVED, /Εγκρίθηκε από Alex Admin \(alex\) /],
    ['el' as const, EnumRemovalRequestStatus.DECLINED, /Απορρίφθηκε από Alex Admin \(alex\) /],
  ])('(%s, %s) a display name reads "Name (username)"', (language, status, expected) => {
    renderIn(language, request(status, { id: 'u1', username: 'alex', email: 'alex@coop.gr', displayName: 'Alex Admin' }))

    expect(screen.getByText(expected)).toBeInTheDocument()
  })

  it('a display name with no username reads "Name (email)"', () => {
    renderIn(
      'en',
      request(EnumRemovalRequestStatus.APPROVED, { id: 'u1', username: '', email: 'alex@coop.gr', displayName: 'Alex Admin' })
    )

    expect(screen.getByText(/Approved by Alex Admin \(alex@coop.gr\) at 16:45/)).toBeInTheDocument()
  })

  it.each([
    ['en' as const, /Approved by alex at 16:45/],
    ['el' as const, /Εγκρίθηκε από alex /],
  ])('(%s) no display name: the login alone', (language, expected) => {
    renderIn(language, request(EnumRemovalRequestStatus.APPROVED, { id: 'u1', username: 'alex', email: 'alex@coop.gr', displayName: null }))

    expect(screen.getByText(expected)).toBeInTheDocument()
    expect(screen.queryByText(/\(alex/)).toBeNull()
  })

  it('an older backend that sends no displayName still shows the login', () => {
    renderIn('en', request(EnumRemovalRequestStatus.DECLINED, { id: 'u1', username: null, email: 'dispatcher@coop.gr' }))

    expect(screen.getByText(/Declined by dispatcher@coop.gr at 16:45/)).toBeInTheDocument()
  })

  it.each([
    ['en' as const, /Approved by an admin at 16:45/],
    ['el' as const, /Εγκρίθηκε από διαχειριστή /],
  ])('(%s) the deciding admin since deleted: "an admin"', (language, expected) => {
    renderIn(language, request(EnumRemovalRequestStatus.APPROVED, null))

    expect(screen.getByText(expected)).toBeInTheDocument()
  })
})
