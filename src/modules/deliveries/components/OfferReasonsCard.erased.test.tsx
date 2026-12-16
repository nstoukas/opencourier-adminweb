// Spec 0078 (AC-8): the riders an offer was compared with are erased after the co-op's period; the offer's own reason
// stays. The card says the list is no longer kept (not that a rider was erased), but only where they had been recorded.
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

describe('an offer whose riders compared were erased (spec 0078, AC-8)', () => {
  it.each([
    ['en' as const, 'The list of riders compared is no longer kept.', '8.40'],
    ['el' as const, 'Οι διανομείς που συγκρίθηκαν δεν κρατιούνται πια.', '8,40'],
  ])('%s: says so, and keeps the reason of the rider who got it', (language, sentence, perHour) => {
    show(reason(), language)
    expect(screen.getByText(sentence)).toBeInTheDocument()
    expect(document.body).toHaveTextContent('Katerina M.')
    expect(document.body).toHaveTextContent(perHour)
    expect(screen.queryByRole('table')).toBeNull()
  })

  it.each([
    ['an add on offer', { kind: 'ADD_ON' as const }],
    ['another way of choosing', { strategy: 'NEAREST_COURIER' }],
  ])('%s never recorded them, so nothing is claimed', (_name, overrides) => {
    show(reason(overrides))
    expect(document.body).not.toHaveTextContent('no longer kept')
  })
})
