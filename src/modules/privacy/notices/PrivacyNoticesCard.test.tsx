// Spec 0078, slice 4 (AC-22): the Privacy page lists the three notices, and says plainly when one was never approved.
// Spec 0104: the same in the new design (AC-1, AC-5, AC-26, AC-27).
import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import type { PrivacyNoticeAudienceAdminDto, PrivacyNoticeVersionAdminDto } from '@/backend-admin-sdk'
import { PrivacyNoticesCard } from './PrivacyNoticesCard'

const mockUseGetPrivacyNoticesQuery = jest.fn()
jest.mock('../../../api/privacyNoticeApi', () => ({
  useGetPrivacyNoticesQuery: (arg: unknown, options: unknown) => mockUseGetPrivacyNoticesQuery(arg, options),
}))

const mockRefetch = jest.fn()

// An answer as RTK Query hands it over: `currentData` is the answer, `error` stays set after a failed try.
function given(data: unknown, { failed = false, isFetching = false } = {}) {
  mockUseGetPrivacyNoticesQuery.mockReturnValue({
    data,
    currentData: data,
    error: failed ? { status: 500 } : undefined,
    isFetching,
    fulfilledTimeStamp: data ? Date.now() : undefined,
    refetch: mockRefetch,
  })
}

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

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected something here')
  return value
}

const three = () => ({ markers: [], notices: [notice('RIDER'), notice('RESTAURANT'), notice('CUSTOMER')] })

function renderCard(language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PrivacyNoticesCard />
    </I18nextProvider>,
  )
}

describe('the Privacy notices card (spec 0078, AC-22)', () => {
  beforeEach(() => jest.clearAllMocks())

  it('asks for a fresh answer each time it opens, because the markers’ values may have changed meanwhile', () => {
    given(undefined)
    renderCard()
    expect(mockUseGetPrivacyNoticesQuery).toHaveBeenCalledWith(undefined, { refetchOnMountOrArgChange: true })
  })

  it('lists the three notices, in order, each with an edit link to its own page and its public page', () => {
    given(three())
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
    given({
      markers: [],
      notices: [
        notice('RIDER', { draft: version() }),
        // 10:00 UTC on 10 December is 12:00 in Athens.
        notice('RESTAURANT', { published: version({ approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: 'Maria Papa (maria)' }) }),
        notice('CUSTOMER', { published: version({ approvedAt: '2026-12-10T10:00:00.000Z', approvedBy: null }) }),
      ],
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
    given({
      markers: [],
      notices: [
        notice('RIDER', { published: approved, draft: version({ id: 'v-2' }) }),
        notice('RESTAURANT', { published: approved }),
        notice('CUSTOMER', { draft: version({ id: 'v-3' }) }),
      ],
    })
    renderCard()
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Changes wait for approval.')
    expect(items[1]).not.toHaveTextContent('Changes wait for approval.')
    expect(items[2]).not.toHaveTextContent('Changes wait for approval.')
  })

  it('says the same in Greek', () => {
    given(three())
    renderCard('el')
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Δεν έχει εγκριθεί ακόμη.')
    expect(screen.getByRole('heading', { name: 'Ενημερώσεις απορρήτου' })).toBeInTheDocument()
  })

  // Spec 0104, AC-1 and AC-27: what a screen reader hears, per notice.
  it.each([
    ['en', ['Riders', 'Restaurants', 'Customers'], 'Public page', 'opens in a new tab', 'Edit'],
    ['el', ['Διανομείς', 'Καταστήματα', 'Πελάτες'], 'Δημόσια σελίδα', 'ανοίγει σε νέα καρτέλα', 'Επεξεργασία'],
  ] as const)('%s: both links name their notice, and only the public page opens a new tab', (language, names, publicPage, newTab, edit) => {
    given(three())
    renderCard(language)
    const items = screen.getAllByRole('listitem')
    names.forEach((name, index) => {
      const item = within(present(items[index]))
      expect(item.getByText(name, { selector: 'p' })).toBeInTheDocument()
      const [open, change] = item.getAllByRole('link')
      expect(open).toHaveAccessibleName(new RegExp(`^${publicPage}\\s?: ${name} \\(${newTab}\\)$`))
      expect(open).toHaveAttribute('target', '_blank')
      expect(change).toHaveAccessibleName(`${edit} ${name}`)
      expect(change).not.toHaveAttribute('target')
      // AC-26: tall enough for a finger on a phone.
      expect(open).toHaveClass('max-md:min-h-12')
      expect(change).toHaveClass('max-md:min-h-12')
    })
  })

  // Spec 0104, AC-5 and AC-27.
  it('says it is loading until the first answer, with no list and no failure', () => {
    given(undefined)
    renderCard()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('listitem')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['en', 'The notices could not be loaded. Try again in a moment.', 'Try again'],
    ['el', 'Δεν φορτώθηκαν οι ενημερώσεις. Δοκιμάστε ξανά σε λίγο.', 'Δοκιμάστε ξανά'],
  ] as const)('%s: says so, with Try again and no list, when the notices cannot be loaded', (language, sentence, again) => {
    given(undefined, { failed: true })
    renderCard(language)
    expect(screen.getByRole('alert')).toHaveTextContent(sentence)
    expect(screen.queryByRole('listitem')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    const button = screen.getByRole('button', { name: again })
    expect(button).toHaveClass('max-md:min-h-12')
    button.focus()
    fireEvent.click(button)
    expect(mockRefetch).toHaveBeenCalledTimes(1)
    // The keyboard's place goes to the section, which stays when the button is gone.
    expect(screen.getByRole('region')).toHaveFocus()
  })

  it('keeps the list after a failed refresh, under a line that says so', () => {
    given(three(), { failed: true })
    renderCard()
    const line = screen.getByRole('status')
    expect(line).toHaveTextContent(/Could not refresh\. Shown as of \d{1,2}:\d{2}/)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(within(line).getByRole('button', { name: 'Try again' }))
    expect(mockRefetch).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('region')).toHaveFocus()
  })

  it('Try again stays focusable while the new try runs, and does not ask twice', () => {
    given(undefined, { failed: true, isFetching: true })
    renderCard()
    const button = screen.getByRole('button', { name: 'Try again' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).not.toBeDisabled()
    fireEvent.click(button)
    expect(mockRefetch).not.toHaveBeenCalled()
  })
})
