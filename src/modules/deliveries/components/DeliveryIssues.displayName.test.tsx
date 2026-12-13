import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { DeliveryIssues } from './DeliveryIssues'
import type { DeliveryIssueAdminDto } from '@/backend-admin-sdk'

// Row 268 (adminweb half, review ruling): a handled rider report names the admin as "Name (login)" when they set a
// display name, the login alone when not. The login keeps this line's order from before: username, else email.

const mockUseGetDeliveryIssuesQuery = jest.fn()
jest.mock('../../../api/deliveriesApi', () => ({
  useGetDeliveryIssuesQuery: () => mockUseGetDeliveryIssuesQuery(),
}))
jest.mock('../../../hooks/usePageVisible', () => ({ usePageVisible: () => true }))

type HandledBy = DeliveryIssueAdminDto['handledBy']

const issue = (handledBy: HandledBy): DeliveryIssueAdminDto => ({
  id: 'i-1',
  reason: 'WRONG_ADDRESS',
  note: null,
  createdAt: new Date('2026-11-09T10:00:00Z'),
  courierId: 'c1',
  courierName: 'Rider 1',
  handledAt: new Date('2026-11-09T10:15:00Z'),
  handledBy,
})

function renderIn(language: 'en' | 'el', handledBy: HandledBy) {
  mockUseGetDeliveryIssuesQuery.mockReturnValue({ data: [issue(handledBy)], isLoading: false, isError: false, error: null })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <DeliveryIssues deliveryId="d-1" />
    </I18nextProvider>
  )
}

const handledLine = () => screen.getByTestId('delivery-issue-row')

describe('DeliveryIssues: who handled a report (row 268)', () => {
  it.each([
    ['en' as const, 'Handled by Kostas Pap (kostas) at'],
    ['el' as const, 'Διεκπεραιώθηκε από Kostas Pap (kostas) '],
  ])('(%s) a display name reads "Name (username)"', (language, expected) => {
    renderIn(language, { id: 'u1', username: 'kostas', email: 'kostas@coop.gr', displayName: 'Kostas Pap' })

    expect(handledLine()).toHaveTextContent(expected)
  })

  it('a display name with no username reads "Name (email)"', () => {
    renderIn('en', { id: 'u1', username: null, email: 'kostas@coop.gr', displayName: 'Kostas Pap' })

    expect(handledLine()).toHaveTextContent('Handled by Kostas Pap (kostas@coop.gr) at')
  })

  it.each([
    ['en' as const, 'Handled by kostas at'],
    ['el' as const, 'Διεκπεραιώθηκε από kostas '],
  ])('(%s) no display name: the login alone, no brackets', (language, expected) => {
    renderIn(language, { id: 'u1', username: 'kostas', email: 'kostas@coop.gr', displayName: null })

    expect(handledLine()).toHaveTextContent(expected)
    expect(handledLine()).not.toHaveTextContent('(')
  })

  it('an older backend that sends no displayName still shows the login', () => {
    renderIn('en', { id: 'u1', username: null, email: 'elena@coop.gr' })

    expect(handledLine()).toHaveTextContent('Handled by elena@coop.gr at')
  })

  it.each([
    ['en' as const, 'Handled by an admin at'],
    ['el' as const, 'Διεκπεραιώθηκε από διαχειριστή '],
  ])('(%s) no admin left (deleted): "an admin"', (language, expected) => {
    renderIn(language, null)

    expect(handledLine()).toHaveTextContent(expected)
  })
})
