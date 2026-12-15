import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { PrivacyBadge } from './PrivacyBadge'

const mockUseGetRetentionRunsQuery = jest.fn()
jest.mock('../../api/retentionRunApi', () => ({
  useGetRetentionRunsQuery: () => mockUseGetRetentionRunsQuery(),
}))

// Spec 0078 (AC-12): the mark beside Privacy in the menu. It says the problem in words, not by colour alone, and it
// never reads a server that did not answer as "all well".
describe('PrivacyBadge (spec 0078, AC-12)', () => {
  const runs = (warning: boolean) => ({ jobs: [], warning, deliveriesWaitingOnCase: { count: 0, oldestEndedAt: null } })

  function renderBadge(language: 'en' | 'el' = 'en') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <PrivacyBadge />
      </I18nextProvider>
    )
  }

  it.each([
    ['en', 'An erasing job has not succeeded for 48 hours'],
    ['el', 'Μια εργασία διαγραφής δεν έχει πετύχει εδώ και 48 ώρες'],
  ] as const)('%s: "!" with the warning in words', (language, words) => {
    mockUseGetRetentionRunsQuery.mockReturnValue({ data: runs(true), isError: false })
    renderBadge(language)
    const mark = screen.getByRole('img', { name: words })
    expect(mark).toHaveTextContent('!')
    expect(mark).toHaveAttribute('title', words)
  })

  it.each([
    ['en', 'The erasing jobs could not be checked'],
    ['el', 'Δεν ελέγχθηκαν οι εργασίες διαγραφής'],
  ] as const)('%s: "?" when the server never answered', (language, words) => {
    mockUseGetRetentionRunsQuery.mockReturnValue({ data: undefined, isError: true })
    renderBadge(language)
    expect(screen.getByRole('img', { name: words })).toHaveTextContent('?')
  })

  it('a warning stays when a later refresh fails', () => {
    mockUseGetRetentionRunsQuery.mockReturnValue({ data: runs(true), isError: true })
    renderBadge()
    expect(screen.getByRole('img', { name: /48 hours/ })).toHaveTextContent('!')
  })

  it('shows nothing when every job is on time, and nothing while it loads', () => {
    mockUseGetRetentionRunsQuery.mockReturnValue({ data: runs(false), isError: false })
    const { container, unmount } = renderBadge()
    expect(container).toBeEmptyDOMElement()
    unmount()
    mockUseGetRetentionRunsQuery.mockReturnValue({ data: undefined, isError: false })
    expect(renderBadge().container).toBeEmptyDOMElement()
  })
})
