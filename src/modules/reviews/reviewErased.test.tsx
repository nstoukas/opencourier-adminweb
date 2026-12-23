// Spec 0078 (AC-7): a review request's words, and the co-op's written answer, are erased after the co-op's period. The
// Reviews page says so and keeps what it was about, the outcome, the money, the dates and who answered.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { ReviewRequestAdminDto } from '@/backend-admin-sdk'
import { ReviewsPage } from './ReviewsPage'

// next/link needs the app's router for a page with an id in its address; a plain anchor does here.
jest.mock('next/link', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
const mockUseGetReviewRequestsQuery = jest.fn()
jest.mock('../../api/reviewRequestApi', () => ({
  useGetReviewRequestsQuery: () => require('../../test-utils/listQuery').listQuery(mockUseGetReviewRequestsQuery()),
}))
jest.mock('../../api/configApi', () => ({ useGetInstanceConfigQuery: () => ({ data: undefined }) }))
jest.mock('./AnswerReviewDialog', () => ({ AnswerReviewButton: () => <button>Answer</button> }))

type Language = 'en' | 'el'
const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' }

const erased = (overrides: Partial<ReviewRequestAdminDto> = {}): ReviewRequestAdminDto => ({
  id: 'req-1',
  topic: 'PAY',
  note: '',
  status: 'ANSWERED',
  createdAt: '2024-11-15T08:00:00Z',
  dueAt: '2024-11-29T08:00:00Z',
  overdue: false,
  outcome: 'CHANGED',
  answer: null,
  answeredAt: '2024-11-16T12:20:00Z',
  withdrawnAt: null,
  correctionCents: 150,
  correctionCurrency: 'EUR',
  courierId: 'c-303',
  courierName: 'Dimitris Papadopoulos',
  answeredBy: 'anna@coop.gr',
  delivery: { id: 'deliv-202', pickupName: 'Pizza Volos', createdAt: '2024-11-15T07:45:00Z' },
  textErasedAt: '2026-12-16T02:40:00Z',
  ...overrides,
})

function renderRow(request: ReviewRequestAdminDto, language: Language = 'en') {
  mockUseGetReviewRequestsQuery.mockReturnValue({
    currentData: {
      data: [request],
      pagination: { currentPage: 1, totalPages: 1, total: 1, nextPage: null, prevPage: null },
    },
    isError: false,
    isFetching: false,
  })
  render(
    <I18nextProvider i18n={createI18n(language)}>
      <ReviewsPage />
    </I18nextProvider>
  )
  return screen.getByText(/Dimitris Papadopoulos/).closest('tr') as HTMLElement
}

describe('a review request whose words were erased (spec 0078, AC-7)', () => {
  it.each(['en', 'el'] as const)('%s: both the request and the answer read as erased, and no edit is offered', (language) => {
    const row = renderRow(erased(), language)
    expect(screen.getAllByText(ERASED[language])).toHaveLength(2)
    expect(row.querySelector('button, textarea, input')).toBeNull()
  })

  it.each(['en', 'el'] as const)('%s: what it was about, the outcome, the money, the date and who answered stay', (language) => {
    const row = renderRow(erased(), language)
    const t = createI18n(language).t
    expect(row).toHaveTextContent(t('reviews.outcome.CHANGED'))
    expect(row).toHaveTextContent(language === 'en' ? '€1.50' : /1,50\s€/)
    expect(row).toHaveTextContent('anna@coop.gr')
    expect(row).toHaveTextContent('Pizza Volos')
    // 12:20 UTC is 14:20 in Athens in winter.
    expect(row).toHaveTextContent(/16.*14:20/)
  })

  it('a withdrawn one had no answer, so only the request reads as erased', () => {
    const row = renderRow(
      erased({
        status: 'WITHDRAWN',
        outcome: null,
        answeredAt: null,
        answeredBy: null,
        correctionCents: null,
        correctionCurrency: null,
        withdrawnAt: '2024-11-17T06:10:00Z',
      })
    )
    expect(screen.getAllByText('(text erased)')).toHaveLength(1)
    expect(row).toHaveTextContent(/17.*08:10/)
  })

  it.each([
    ['null', null],
    ['missing, as from an older server', undefined],
  ])('while the words are held (textErasedAt %s) both show', (_name, textErasedAt) => {
    const held = erased({ note: 'Missing distance fee.', answer: 'Corrected with the road distance.', textErasedAt })
    if (textErasedAt === undefined) delete held.textErasedAt
    const row = renderRow(held)
    expect(row).toHaveTextContent('Missing distance fee.')
    expect(row).toHaveTextContent('Corrected with the road distance.')
    expect(row).not.toHaveTextContent('(text erased)')
  })
})
