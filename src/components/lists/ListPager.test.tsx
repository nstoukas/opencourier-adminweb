import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { ListPager, pageWindow } from './ListPager'
import type { ListPagerState } from './useListPage'

// Spec 0099 (AC-9). The window of page numbers and the pager's ends were row 256's, on the old TablePagination.
function show(page: number, total: number, more: { perPage?: number; hideTotal?: boolean; language?: 'en' | 'el' } = {}) {
  const perPage = more.perPage ?? 10
  const setPage = jest.fn()
  const pager: ListPagerState = { page, perPage, total, setPage, filters: '', pageCount: Math.max(1, Math.ceil(total / perPage)) }
  const i18n = createI18n(more.language ?? 'en')
  const shown = render(
    <I18nextProvider i18n={i18n}>
      <ListPager pager={pager} hideTotal={more.hideTotal} />
    </I18nextProvider>,
  )
  return { ...shown, setPage, t: i18n.t }
}
const named = (name: string) => screen.getByRole('button', { name })

describe('pageWindow (row 256, counting pages from 1)', () => {
  it.each([
    [1, 0, []],
    [1, 1, [1]],
    [2, 2, [1, 2]],
    [5, 5, [1, 2, 3, 4, 5]],
    [1, 6, [1, 2, 3, 4, 5]],
    [3, 6, [1, 2, 3, 4, 5]],
    [4, 6, [2, 3, 4, 5, 6]],
    [6, 6, [2, 3, 4, 5, 6]],
    [1, 48, [1, 2, 3, 4, 5]],
    [10, 48, [8, 9, 10, 11, 12]],
    [47, 48, [44, 45, 46, 47, 48]],
    [99, 48, [44, 45, 46, 47, 48]],
    [-3, 48, [1, 2, 3, 4, 5]],
  ])('page %i of %i', (page, pageCount, numbers) => {
    expect(pageWindow(page, pageCount)).toEqual(numbers)
  })
})

describe('ListPager', () => {
  it('has First, Previous, five numbers, Next, Last, the page and the rows, in that order', () => {
    const { container } = show(10, 480)
    const controls = Array.from(container.querySelectorAll('li')).map(
      (item) => item.querySelector('button')?.getAttribute('aria-label') ?? item.textContent,
    )
    expect(controls).toEqual([
      'Go to the first page',
      'Go to previous page',
      '8',
      '9',
      '10',
      '11',
      '12',
      'Page 10 of 48',
      'Go to next page',
      'Go to the last page, page 48',
    ])
    expect(container.querySelectorAll('li li')).toHaveLength(0)
    expect(screen.getByText('91 to 100 of 480')).toBeInTheDocument()
    expect(named('10')).toHaveAttribute('aria-current', 'page')
  })

  it('every button goes where it says', () => {
    const { setPage } = show(10, 480)
    for (const name of ['Go to the first page', 'Go to previous page', '12', 'Go to next page', 'Go to the last page, page 48']) {
      fireEvent.click(named(name))
    }
    expect(setPage.mock.calls).toEqual([[1], [9], [12], [11], [48]])
  })

  it.each([
    [1, ['Go to the first page', 'Go to previous page'], ['Go to next page', 'Go to the last page, page 3']],
    [3, ['Go to next page', 'Go to the last page, page 3'], ['Go to the first page', 'Go to previous page']],
  ])('on page %i of 3 the far end is aria-disabled, never disabled', (page, off, on) => {
    const { setPage } = show(page, 21)
    for (const name of off) {
      expect(named(name)).toHaveAttribute('aria-disabled', 'true')
      expect(named(name)).not.toBeDisabled()
      fireEvent.click(named(name))
    }
    expect(setPage).not.toHaveBeenCalled()
    for (const name of on) expect(named(name)).toHaveAttribute('aria-disabled', 'false')
  })

  it('on the last page the range stops at the total', () => {
    show(29, 288)
    expect(screen.getByText('281 to 288 of 288')).toBeInTheDocument()
  })

  it('with one page only the count stands; with one row or none, nothing', () => {
    const two = show(1, 2)
    expect(screen.getByText('1 to 2 of 2')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).toBeNull()
    two.unmount()
    for (const total of [1, 0]) {
      const { container, unmount } = show(1, total)
      expect(container).toBeEmptyDOMElement()
      unmount()
    }
  })

  it('SOS: pages without a count, and nothing at all for one page', () => {
    const many = show(1, 57, { hideTotal: true })
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    expect(many.container).not.toHaveTextContent('57')
    many.unmount()
    const { container } = show(1, 8, { hideTotal: true })
    expect(container).toBeEmptyDOMElement()
  })

  it('under 768 px keeps First, Previous, the page, Next and Last, 48 px high', () => {
    show(3, 480)
    for (const name of ['1', '2', '3', '4', '5']) expect(named(name).closest('li')).toHaveClass('max-md:hidden')
    for (const name of ['Go to the first page', 'Go to previous page', 'Go to next page', 'Go to the last page, page 48']) {
      expect(named(name)).toHaveClass('max-md:h-12', 'max-md:min-w-12')
      expect(named(name).closest('li')).not.toHaveClass('max-md:hidden')
      expect(named(name).querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
    expect(screen.getByText('Page 3 of 48')).not.toHaveClass('max-md:hidden')
  })

  it('is Greek for a Greek reader', () => {
    const { t } = show(2, 30, { language: 'el' })
    expect(screen.getByText('11 έως 20 από 30')).toBeInTheDocument()
    expect(screen.getByText(t('components.pagination.pageOf', { page: 2, total: 3 }))).toBeInTheDocument()
  })
})
