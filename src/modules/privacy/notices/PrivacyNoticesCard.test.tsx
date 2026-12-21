// Spec 0078, slice 4 (AC-22): the Privacy page lists the three notices, and says plainly when one was never approved.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { PrivacyNoticeAudienceAdminDto, PrivacyNoticeVersionAdminDto } from '@/backend-admin-sdk'
import { PrivacyNoticesCard } from './PrivacyNoticesCard'

const mockUseGetPrivacyNoticesQuery = jest.fn()
jest.mock('../../../api/privacyNoticeApi', () => ({
  useGetPrivacyNoticesQuery: (arg: unknown, options: unknown) => mockUseGetPrivacyNoticesQuery(arg, options),
}))

// next/link refuses a dynamic address such as /privacy/notices/[audience] outside a real app, so this stand in fills the
// [audience] part from `query` the way Next.js does and draws a plain link.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string | { pathname: string; query: Record<string, string> }; children: React.ReactNode }) => {
    const target =
      typeof href === 'string' ? href : href.pathname.replace(/\[(\w+)\]/g, (_whole, name: string) => href.query[name] ?? '')
    return (
      <a href={target} {...rest}>
        {children}
      </a>
    )
  },
}))

const version = (overrides: Partial<PrivacyNoticeVersionAdminDto> = {}): PrivacyNoticeVersionAdminDto => ({
  id: 'v-1',
  audience: 'RIDER',
  contentEl: 'Ελληνικά',
  contentEn: 'English',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
  approvedAt: null,
  approvedBy: null,
  showAgain: false,
  ...overrides,
})

const notice = (audience: PrivacyNoticeAudienceAdminDto['audience'], overrides: Partial<PrivacyNoticeAudienceAdminDto> = {}) => ({
  audience,
  draft: null,
  published: null,
  versions: [],
  showVersion: null,
  ...overrides,
})

function renderCard(language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PrivacyNoticesCard />
    </I18nextProvider>,
  )
}

describe('the Privacy notices card (spec 0078, AC-22)', () => {
  it('asks for a fresh answer each time it opens, because the markers’ values may have changed meanwhile', () => {
    mockUseGetPrivacyNoticesQuery.mockReturnValue({ data: undefined, isError: false })
    renderCard()
    expect(mockUseGetPrivacyNoticesQuery).toHaveBeenCalledWith(undefined, { refetchOnMountOrArgChange: true })
  })

  it('lists the three notices, in order, each with an edit link to its own page and its public page', () => {
    mockUseGetPrivacyNoticesQuery.mockReturnValue({
      data: { markers: [], notices: [notice('RIDER'), notice('RESTAURANT'), notice('CUSTOMER')] },
      isError: false,
    })
    renderCard()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Riders')
    expect(items[1]).toHaveTextContent('Restaurants')
    expect(items[2]).toHaveTextContent('Customers')
    expect(within(items[0] as HTMLElement).getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/privacy/notices/riders')
    expect(within(items[1] as HTMLElement).getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/privacy/notices/restaurants')
    expect(within(items[2] as HTMLElement).getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/privacy/notices/customers')
    expect(within(items[0] as HTMLElement).getByRole('link', { name: /Public page/ }).getAttribute('href')).toMatch(/\/privacy\/riders\?lang=en$/)
    expect(within(items[2] as HTMLElement).getByRole('link', { name: /Public page/ }).getAttribute('href')).toMatch(/\/privacy\/customers\?lang=en$/)
  })

  it('says a notice that was never approved is not approved yet, and an approved one when and by whom', () => {
    mockUseGetPrivacyNoticesQuery.mockReturnValue({
      data: {
        markers: [],
        notices: [
          notice('RIDER', { draft: version() }),
          // 10:00 UTC on 10 December is 12:00 in Athens.
          notice('RESTAURANT', { published: version({ approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: 'Maria Papa (maria)' }) }),
          notice('CUSTOMER', { published: version({ approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: null }) }),
        ],
      },
      isError: false,
    })
    renderCard()
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Not approved yet. Readers see the draft, marked Draft.')
    expect(items[1]).toHaveTextContent('Approved 10/12/2026 12:00 by Maria Papa (maria)')
    expect(items[1]).not.toHaveTextContent('Not approved yet')
    expect(items[2]).toHaveTextContent('Approved 10/12/2026 12:00')
    expect(items[2]).not.toHaveTextContent(' by ')
  })

  it('says changes wait for approval only when an approved notice also has a draft', () => {
    const approved = version({ approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: 'Maria (m)' })
    mockUseGetPrivacyNoticesQuery.mockReturnValue({
      data: {
        markers: [],
        notices: [
          notice('RIDER', { published: approved, draft: version({ id: 'v-2' }) }),
          notice('RESTAURANT', { published: approved }),
          notice('CUSTOMER', { draft: version({ id: 'v-3' }) }),
        ],
      },
      isError: false,
    })
    renderCard()
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Changes wait for approval.')
    expect(items[1]).not.toHaveTextContent('Changes wait for approval.')
    expect(items[2]).not.toHaveTextContent('Changes wait for approval.')
  })

  it('says the same in Greek', () => {
    mockUseGetPrivacyNoticesQuery.mockReturnValue({
      data: { markers: [], notices: [notice('RIDER'), notice('RESTAURANT'), notice('CUSTOMER')] },
      isError: false,
    })
    renderCard('el')
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Δεν έχει εγκριθεί ακόμη.')
    expect(screen.getByRole('heading', { name: 'Ενημερώσεις απορρήτου' })).toBeInTheDocument()
  })

  it('says so, with no list, when the notices cannot be loaded', () => {
    mockUseGetPrivacyNoticesQuery.mockReturnValue({ data: undefined, isError: true, error: undefined })
    renderCard()
    expect(screen.getByRole('alert')).toHaveTextContent('The notices could not be loaded. Try again in a moment.')
    expect(screen.queryByRole('listitem')).toBeNull()
  })
})
