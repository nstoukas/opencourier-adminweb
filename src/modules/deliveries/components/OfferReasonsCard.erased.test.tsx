// Spec 0078 (AC-8): the riders an offer was compared with are erased after the co-op's period; the offer's own reason
// stays.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { OfferReasonAdmin } from '@/backend-admin-sdk/src/models/DeliveryAdminDto'
import { OfferReasonsCard } from './OfferReasonsCard'

jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

const reason = (overrides: Partial<OfferReasonAdmin> = {}): OfferReasonAdmin => ({
  id: 'reason-1',
  deliveryEventId: 'evt-1',
  courierId: 'c-1',
  strategy: 'FAIRNESS',
  weights: { roadTime: 50, earnings: 30, waiting: 20 },
  values: { roadSeconds: 245, roadEstimated: false, centsPerHour: 840, earningsAssumed: false, earningsEqual: false, waitingSeconds: 900 },
  score: 0.123,
  candidateCount: 5,
  ridersInRange: 8,
  candidates: null,
  kind: 'SINGLE',
  createdAt: '2026-06-01T10:00:00.000Z',
  ...overrides,
})

function show(one: OfferReasonAdmin, language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <OfferReasonsCard reasons={[one]} courierNameById={new Map([['c-1', 'Katerina M.']])} />
    </I18nextProvider>
  )
}

// Spec 0100 (AC-13) took the table of riders compared off this card, and with it the line that stood in the table's place
// once the list was erased. What stays to protect: an erased list takes nothing from the rider's own reason.
describe('an offer whose riders compared were erased (spec 0078, AC-8)', () => {
  it.each([
    ['en' as const, '8.40', 'Matching cost 0.123, lowest of 5 compared (8 in range)'],
    [
      'el' as const,
      '8,40',
      'Κόστος αντιστοίχισης 0,123, το χαμηλότερο από 5 που συγκρίθηκαν (8 εντός εμβέλειας)',
    ],
  ])('%s: the reason of the rider who got it stays whole, with how many were compared', (language, perHour, cost) => {
    show(reason(), language)
    expect(document.body).toHaveTextContent('Katerina M.')
    expect(document.body).toHaveTextContent(perHour)
    expect(screen.getByText(cost)).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
