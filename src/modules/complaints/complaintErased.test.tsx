// Spec 0078 (AC-7): the free text and any photo of a closed complaint are erased after the co-op's period. The admin's
// two pages then say "(text erased)" / «(το κείμενο διαγράφηκε)» where the words surely were (decision 46.50), and keep
// the kind, the finding, the dates and who decided. Nothing on them offers a photo, a reply or a decision any more.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { ComplaintAdminDto } from '@/backend-admin-sdk'
import { ComplaintDetails } from './ComplaintDetails'
import { ComplaintsPage } from './ComplaintsPage'

// next/link needs the app's router for a page with an id in its address; a plain anchor does here.
jest.mock('next/link', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
const mockUseGetComplaintQuery = jest.fn()
const mockUseGetComplaintsQuery = jest.fn()
jest.mock('../../api/complaintApi', () => ({
  useGetComplaintQuery: () => mockUseGetComplaintQuery(),
  useGetComplaintsQuery: () => mockUseGetComplaintsQuery(),
  useDecideComplaintMutation: () => [jest.fn(), { isLoading: false }],
  useWithdrawComplaintMutation: () => [jest.fn(), { isLoading: false }],
  useReplyForRiderMutation: () => [jest.fn(), { isLoading: false }],
}))
jest.mock('./ComplaintPhoto', () => ({ ComplaintPhoto: () => <div data-testid="photo" /> }))

type Language = 'en' | 'el'
const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' }
const LANGUAGES: Language[] = ['en', 'el']

// A complaint about a rider, replied to, upheld and then erased: what the backend leaves is an empty text and nulls.
// `hasPhoto` stays true here on purpose: whatever the server says, erased words come with no photo.
const erased = (overrides: Partial<ComplaintAdminDto> = {}): ComplaintAdminDto => ({
  id: 'cmp-1',
  delivery: { id: 'del-1', pickupName: 'Taverna Ouzeri', createdAt: '2024-11-20T12:00:00Z' },
  filedBy: 'RESTAURANT',
  filerName: 'Nikos Manager',
  filerCourierId: null,
  filerPartnerId: 'p-1',
  about: 'RIDER',
  aboutCourierId: 'c-33',
  aboutCourierName: 'Panos Moped',
  aboutCourierDeactivated: true,
  category: 'FOOD_DAMAGED',
  text: '',
  hasPhoto: true,
  status: 'DECIDED',
  createdAt: '2024-11-20T12:30:00Z',
  riderReply: null,
  repliedAt: '2024-11-21T09:15:00Z',
  replyEnteredBy: null,
  replyEnteredForRider: false,
  finding: 'UPHELD',
  outcome: null,
  decidedAt: '2024-11-22T10:45:00Z',
  decidedBy: 'anna@coop.gr',
  withdrawnReason: null,
  withdrawnAt: null,
  withdrawnBy: null,
  textErasedAt: '2026-12-16T02:40:00Z',
  ...overrides,
})

function renderDetails(complaint: ComplaintAdminDto, language: Language = 'en') {
  mockUseGetComplaintQuery.mockReturnValue({ currentData: complaint, isError: false })
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <ComplaintDetails complaintId={complaint.id} />
    </I18nextProvider>
  )
}
const card = (name: 'text' | 'reply' | 'decision') => screen.getByTestId(`complaint-${name}`)

describe('a complaint whose words were erased: its own page (spec 0078, AC-7)', () => {
  it.each(LANGUAGES)('%s: the complaint, the reply and the note of an upheld one read as erased', (language) => {
    renderDetails(erased(), language)
    expect(card('text')).toHaveTextContent(ERASED[language])
    expect(card('reply')).toHaveTextContent(ERASED[language])
    expect(card('decision')).toHaveTextContent(ERASED[language])
    const other = language === 'en' ? 'el' : 'en'
    expect(document.body).not.toHaveTextContent(ERASED[other])
  })

  it.each([
    ['en' as const, 'Food damaged', 'Upheld'],
    ['el' as const, 'Χαλασμένο φαγητό', 'Βάσιμη'],
  ])('%s: the kind, the finding, the dates and who decided stay', (language, category, finding) => {
    renderDetails(erased(), language)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(category)
    expect(screen.getByTestId('complaint-finding')).toHaveTextContent(finding)
    expect(card('decision')).toHaveTextContent('anna@coop.gr')
    // Athens time: the reply came 11:15 on the 21st, the decision 12:45 on the 22nd.
    expect(card('reply')).toHaveTextContent(/21.*11:15/)
    expect(card('decision')).toHaveTextContent(/22.*12:45/)
  })

  it('offers no photo, no reply, no decision and no box to write in', () => {
    renderDetails(erased())
    expect(screen.queryByTestId('photo')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('a decision from before there were findings also had its text, so that reads as erased', () => {
    renderDetails(erased({ finding: null }))
    expect(card('decision')).toHaveTextContent('(text erased)')
  })

  it.each(['NO_FAULT', 'UNCLEAR'] as const)('%s may have had no note, so nothing is claimed there (46.50)', (finding) => {
    renderDetails(erased({ finding }))
    expect(card('text')).toHaveTextContent('(text erased)')
    expect(card('decision')).not.toHaveTextContent('(text erased)')
    expect(screen.getByTestId('complaint-finding')).toBeInTheDocument()
  })

  it('a rider who never replied is not said to have had a reply erased', () => {
    renderDetails(erased({ repliedAt: null, finding: null, status: 'WITHDRAWN', decidedAt: null, decidedBy: null }))
    expect(card('reply')).not.toHaveTextContent('(text erased)')
  })

  it.each(LANGUAGES)('%s: a withdrawn one keeps who and when, and its reason reads as erased', (language) => {
    renderDetails(
      erased({
        status: 'WITHDRAWN',
        finding: null,
        decidedAt: null,
        decidedBy: null,
        withdrawnAt: '2024-11-23T07:05:00Z',
        withdrawnBy: 'petros@coop.gr',
      }),
      language
    )
    expect(card('decision')).toHaveTextContent(ERASED[language])
    expect(card('decision')).toHaveTextContent('petros@coop.gr')
    expect(card('decision')).toHaveTextContent(/23.*09:05/)
  })

  it.each([
    ['null', null],
    ['missing, as from an older server', undefined],
  ])('while the words are held (textErasedAt %s) they all show, with the photo', (_name, textErasedAt) => {
    const held = erased({ text: 'Soup spilled.', riderReply: 'A car braked.', outcome: 'Box was open.', textErasedAt })
    if (textErasedAt === undefined) delete held.textErasedAt
    renderDetails(held)
    expect(card('text')).toHaveTextContent('Soup spilled.')
    expect(screen.getByTestId('photo')).toBeInTheDocument()
    expect(card('reply')).toHaveTextContent('A car braked.')
    expect(card('decision')).toHaveTextContent('Box was open.')
    expect(document.body).not.toHaveTextContent('(text erased)')
  })
})

describe('a complaint whose words were erased: the list (spec 0078, AC-7)', () => {
  function renderList(rows: ComplaintAdminDto[], language: Language) {
    mockUseGetComplaintsQuery.mockReturnValue({
      currentData: {
        data: rows,
        pagination: { currentPage: 1, totalPages: 1, total: rows.length, nextPage: null, prevPage: null },
      },
      isError: false,
      isFetching: false,
      isLoading: false,
    })
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <ComplaintsPage />
      </I18nextProvider>
    )
  }

  it.each(LANGUAGES)('%s: the erased row says so and keeps its kind; the next row keeps its words', (language) => {
    const held = erased({ id: 'cmp-2', text: 'Came an hour late.', category: 'LATE', textErasedAt: null })
    renderList([erased(), held], language)
    const t = createI18n(language).t
    const row = screen.getByText(ERASED[language]).closest('tr') as HTMLElement
    expect(row).toHaveTextContent(t('complaints.category.FOOD_DAMAGED'))
    const other = screen.getByText('Came an hour late.').closest('tr') as HTMLElement
    expect(other).not.toBe(row)
    expect(other).not.toHaveTextContent(ERASED[language])
  })
})
