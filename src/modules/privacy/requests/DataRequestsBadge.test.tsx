import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { DataRequestsBadge } from './DataRequestsBadge'

const mockUseGetDataRequestsDueQuery = jest.fn()
jest.mock('../../../api/dataRequestApi', () => ({
  useGetDataRequestsDueQuery: (arg: unknown, opts: unknown) => mockUseGetDataRequestsDueQuery(arg, opts),
}))

let mockPageVisible = true
jest.mock('../../../hooks/usePageVisible', () => ({
  usePageVisible: () => mockPageVisible,
}))

// Spec 0078 (AC-13): beside "Data requests" in the menu, the open requests due within 7 days or overdue. Overdue is
// said with "!" and in words, not by colour alone, and a count that never loaded is never read as "none due".
describe('DataRequestsBadge (spec 0078, AC-13)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockPageVisible = true
  })

  function renderBadge(language: 'en' | 'el' = 'en') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <DataRequestsBadge />
      </I18nextProvider>
    )
  }

  it('shows nothing when no request is due soon or overdue, and nothing while it loads', () => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 0, overdue: 0 }, isError: false })
    const { container, unmount } = renderBadge()
    expect(container).toBeEmptyDOMElement()
    unmount()
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: undefined, isError: false })
    expect(renderBadge().container).toBeEmptyDOMElement()
  })

  it.each([
    ['en', '2 requests due within 7 days'],
    ['el', '2 αιτήματα λήγουν μέσα σε 7 ημέρες'],
  ] as const)('%s: due soon only is a neutral number with no "!"', (language, words) => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 2, overdue: 0 }, isError: false })
    renderBadge(language)
    const badge = screen.getByRole('img', { name: words })
    expect(badge).toHaveTextContent(/^2$/)
    expect(badge).toHaveAttribute('title', words)
    expect(badge).toHaveClass('bg-primary')
    expect(badge.className).not.toMatch(/destructive/)
  })

  it.each([
    ['en', '1 request due within 7 days. 2 requests overdue'],
    ['el', '1 αίτημα λήγει μέσα σε 7 ημέρες. 2 αιτήματα εκπρόθεσμα'],
  ] as const)('%s: any overdue gives it "!" and the sum of both counts', (language, words) => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 1, overdue: 2 }, isError: false })
    renderBadge(language)
    const badge = screen.getByRole('img', { name: words })
    expect(badge).toHaveTextContent(/^3!$/)
    expect(badge).toHaveClass('bg-primary')
    expect(badge.className).not.toMatch(/destructive/)
  })

  it('overdue alone still shows the number with "!"', () => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 0, overdue: 1 }, isError: false })
    renderBadge()
    expect(screen.getByRole('img', { name: '1 request overdue' })).toHaveTextContent(/^1!$/)
  })

  it.each([
    ['en', 'The data requests could not be counted'],
    ['el', 'Δεν μετρήθηκαν τα αιτήματα για δεδομένα'],
  ] as const)('%s: "?" with a label when the count never loaded', (language, words) => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: undefined, isError: true })
    renderBadge(language)
    const badge = screen.getByRole('img', { name: words })
    expect(badge).toHaveTextContent(/^\?$/)
    expect(badge).toHaveAttribute('title', words)
  })

  // Review of slice 3: a refresh that failed after a good count keeps the count, adds "?" and says it may be old.
  it.each([
    ['en', 'Could not be counted again. The last count was 3.'],
    ['el', 'Δεν μετρήθηκαν ξανά. Η τελευταία μέτρηση ήταν 3.'],
  ] as const)('%s: a failed refresh keeps the count with "!" and adds "?" with words', (language, words) => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 2, overdue: 1 }, isError: true })
    renderBadge(language)
    const badge = screen.getByRole('img', { name: words })
    expect(badge).toHaveTextContent(/^3!\?$/)
    expect(badge).toHaveAttribute('title', words)
    expect(badge).toHaveClass('bg-primary')
    expect(badge.className).not.toMatch(/destructive/)
  })

  it('a failed refresh of a count with nothing overdue keeps it without "!", with "?"', () => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 2, overdue: 0 }, isError: true })
    renderBadge()
    const badge = screen.getByRole('img', { name: 'Could not be counted again. The last count was 2.' })
    expect(badge).toHaveTextContent(/^2\?$/)
    expect(badge).toHaveClass('bg-primary')
    expect(badge.className).not.toMatch(/destructive/)
  })

  it('a failed refresh after a count of 0 is not silence: "0?" with words', () => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 0, overdue: 0 }, isError: true })
    renderBadge()
    expect(screen.getByRole('img', { name: 'Could not be counted again. The last count was 0.' })).toHaveTextContent(
      /^0\?$/
    )
  })

  it('a good count carries no "?"', () => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 2, overdue: 1 }, isError: false })
    renderBadge()
    expect(screen.getByRole('img')).not.toHaveTextContent('?')
  })

  it('asks again every minute while the page is visible', () => {
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 0, overdue: 0 }, isError: false })
    renderBadge()
    expect(mockUseGetDataRequestsDueQuery).toHaveBeenCalledWith(undefined, expect.objectContaining({ pollingInterval: 60_000 }))
  })

  it('does not poll while the page is in the background', () => {
    mockPageVisible = false
    mockUseGetDataRequestsDueQuery.mockReturnValue({ data: { dueSoon: 0, overdue: 0 }, isError: false })
    renderBadge()
    expect(mockUseGetDataRequestsDueQuery).toHaveBeenCalledWith(undefined, expect.objectContaining({ pollingInterval: 0 }))
    expect(mockUseGetDataRequestsDueQuery).not.toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ pollingInterval: 60_000 })
    )
  })
})
