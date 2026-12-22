import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import {
  PAGE_WINDOW,
  pageWindow,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
} from './Table'

describe('Table primitives design foundation (row 308)', () => {
  it('renders plain TableRow without any hover background change so only clickable rows react to the mouse', () => {
    render(
      <Table>
        <TableHeader>
          <TableRow data-testid="header-row">
            <TableHead>Order</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow data-testid="plain-row">
            <TableCell>ORD-1</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter data-testid="table-footer">
          <TableRow data-testid="footer-row">
            <TableCell>Total</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    )

    for (const id of ['header-row', 'plain-row', 'footer-row']) {
      const row = screen.getByTestId(id)
      expect(row).toHaveClass('border-b', 'transition-colors')
      expect(row.className).not.toMatch(/hover:bg-/)
    }

    const head = screen.getByRole('columnheader', { name: 'Order' })
    expect(head).toHaveClass('h-10', 'px-2', 'font-medium', 'text-foreground')
    expect(head.className).not.toMatch(/gray/)

    const cell = screen.getByRole('cell', { name: 'ORD-1' })
    expect(cell).toHaveClass('p-2', 'align-middle')

    const footer = screen.getByTestId('table-footer')
    expect(footer).toHaveClass('border-t', 'bg-muted/50', 'font-medium')
  })
})

describe('TablePagination component & DOM nesting', () => {
  let consoleSpy: jest.SpyInstance

  const defaultProps = {
    canPreviousPage: true,
    canNextPage: true,
    previousPage: jest.fn(),
    nextPage: jest.fn(),
    pageIndex: 0,
    pageCount: 3,
    setPageIndex: jest.fn(),
  }

  beforeEach(() => {
    jest.clearAllMocks()
    // Spy on console.error to capture DOM nesting validation warnings from React
    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleSpy.mockRestore()
  })

  // Structural assertions (querySelectorAll) below cover the <li>-in-<li> defect.
  // Note: console.error spying for validateDOMNesting was removed because React de-duplicates
  // validateDOMNesting warnings process-wide, making console-based assertions order-dependent false guards.
  it('5. renders no <li> nested inside another <li> element', () => {
    // Render pagination table control
    const { container } = render(<TablePagination {...defaultProps} />)

    // Assert there are zero nested li elements (li li selector)
    const nestedListItems = container.querySelectorAll('li li')
    expect(nestedListItems).toHaveLength(0)
  })

  it('6. has exactly one top-level <li> per control (First, Previous, 3 pages, Next, Last = 7 list items)', () => {
    // Row 256 added First and Last beside Previous, the page numbers, and Next.
    const { container } = render(<TablePagination {...defaultProps} pageCount={3} />)

    const listItems = container.querySelectorAll('li')
    expect(listItems).toHaveLength(7)

    // Verify all seven controls in order so the structure is explicit, not just a raw count.
    const controls = Array.from(listItems).map((li) => {
      const button = li.querySelector('button')
      return button?.getAttribute('aria-label') ?? button?.textContent?.trim()
    })
    expect(controls).toEqual([
      'Go to the first page',
      'Go to previous page',
      '1',
      '2',
      '3',
      'Go to next page',
      'Go to the last page, page 3',
    ])
  })

  it('8. handles paging interactions correctly and respects disabled states', () => {
    const setPageIndexMock = jest.fn()
    const nextPageMock = jest.fn()
    const previousPageMock = jest.fn()

    // Render with Previous disabled and Next enabled
    render(
      <TablePagination
        {...defaultProps}
        canPreviousPage={false}
        canNextPage={true}
        setPageIndex={setPageIndexMock}
        nextPage={nextPageMock}
        previousPage={previousPageMock}
      />
    )

    // Click page number button '2' -> calls setPageIndex with 0-based index 1
    const page2Button = screen.getByRole('button', { name: '2' })
    fireEvent.click(page2Button)
    expect(setPageIndexMock).toHaveBeenCalledWith(1)

    // Click Next button -> calls nextPage callback
    const nextButton = screen.getByLabelText('Go to next page')
    expect(nextButton).not.toBeDisabled()
    fireEvent.click(nextButton)
    expect(nextPageMock).toHaveBeenCalledTimes(1)

    // Attempt to click disabled Previous button -> callback must NOT be invoked (failure/edge case handling)
    const prevButton = screen.getByLabelText('Go to previous page')
    expect(prevButton).toBeDisabled()
    fireEvent.click(prevButton)
    expect(previousPageMock).not.toHaveBeenCalled()
  })

  it('9. marks the active page with aria-current="page"', () => {
    // Render with pageIndex=0 (page 1 active)
    render(<TablePagination {...defaultProps} pageIndex={0} />)

    const page1Button = screen.getByRole('button', { name: '1' })
    const page2Button = screen.getByRole('button', { name: '2' })

    // Active page button 1 has aria-current="page", inactive page button 2 does not
    expect(page1Button).toHaveAttribute('aria-current', 'page')
    expect(page2Button).not.toHaveAttribute('aria-current')
  })

  it('10. preserves accessible labels for navigation buttons', () => {
    // Render component and verify accessibility aria-labels
    render(<TablePagination {...defaultProps} />)

    const prevButton = screen.getByLabelText('Go to previous page')
    const nextButton = screen.getByLabelText('Go to next page')

    expect(prevButton.tagName.toLowerCase()).toBe('button')
    expect(nextButton.tagName.toLowerCase()).toBe('button')
  })
})

describe('pageWindow (row 256: short paging window)', () => {
  it('caps the default window size at 5 pages', () => {
    expect(PAGE_WINDOW).toBe(5)
  })

  it('returns an empty list when pageCount is 0 or negative', () => {
    expect(pageWindow(0, 0)).toEqual([])
    expect(pageWindow(0, -1)).toEqual([])
  })

  it('returns all available pages when pageCount is 1, 2, or 5', () => {
    expect(pageWindow(0, 1)).toEqual([0])

    expect(pageWindow(0, 2)).toEqual([0, 1])
    expect(pageWindow(1, 2)).toEqual([0, 1])

    expect(pageWindow(0, 5)).toEqual([0, 1, 2, 3, 4])
    expect(pageWindow(2, 5)).toEqual([0, 1, 2, 3, 4])
    expect(pageWindow(4, 5)).toEqual([0, 1, 2, 3, 4])
  })

  it('slides a 5-page window inward at both ends for 6 pages', () => {
    expect(pageWindow(0, 6)).toEqual([0, 1, 2, 3, 4])
    expect(pageWindow(2, 6)).toEqual([0, 1, 2, 3, 4])
    expect(pageWindow(3, 6)).toEqual([1, 2, 3, 4, 5])
    expect(pageWindow(5, 6)).toEqual([1, 2, 3, 4, 5])
  })

  it('returns at most 5 centred page indexes for 48 pages on first, middle, and last page', () => {
    // Page 1 of 48 (index 0) -> indexes 0..4
    expect(pageWindow(0, 48)).toEqual([0, 1, 2, 3, 4])
    // Near the start: page 2 (index 1) stays pinned to 0..4
    expect(pageWindow(1, 48)).toEqual([0, 1, 2, 3, 4])
    // Middle: page 10 of 48 (index 9) -> centred on 9 -> indexes 7..11
    expect(pageWindow(9, 48)).toEqual([7, 8, 9, 10, 11])
    // Near the end: page 47 (index 46) stays pinned to 43..47
    expect(pageWindow(46, 48)).toEqual([43, 44, 45, 46, 47])
    // Page 48 of 48 (index 47) -> indexes 43..47
    expect(pageWindow(47, 48)).toEqual([43, 44, 45, 46, 47])
  })

  it('clamps out-of-range page indexes safely without throwing', () => {
    expect(pageWindow(-3, 48)).toEqual([0, 1, 2, 3, 4])
    expect(pageWindow(99, 48)).toEqual([43, 44, 45, 46, 47])
  })
})

describe('TablePagination short paging, First/Last buttons, and page count text (row 256)', () => {
  it('renders at most 5 page numbers on page 1 of 48, disables First/Previous, and jumps to last index on Last', () => {
    const setPageIndex = jest.fn()
    const previousPage = jest.fn()
    const nextPage = jest.fn()

    render(
      <TablePagination
        pageIndex={0}
        pageCount={48}
        canPreviousPage={false}
        canNextPage={true}
        previousPage={previousPage}
        nextPage={nextPage}
        setPageIndex={setPageIndex}
      />
    )

    // Only pages 1..5 are shown, never 6 or 48
    for (const label of ['1', '2', '3', '4', '5']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: '6' })).toBeNull()
    expect(screen.queryByRole('button', { name: '48' })).toBeNull()

    // First and Previous are disabled on page 1
    const firstBtn = screen.getByRole('button', { name: 'Go to the first page' })
    const prevBtn = screen.getByRole('button', { name: 'Go to previous page' })
    expect(firstBtn).toBeDisabled()
    expect(prevBtn).toBeDisabled()
    fireEvent.click(firstBtn)
    expect(setPageIndex).not.toHaveBeenCalled()

    // Next and Last are enabled; Last carries the total page count in its label and sets index 47 (pageCount - 1)
    const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
    const lastBtn = screen.getByRole('button', { name: 'Go to the last page, page 48' })
    expect(nextBtn).not.toBeDisabled()
    expect(lastBtn).not.toBeDisabled()
    fireEvent.click(lastBtn)
    expect(setPageIndex).toHaveBeenCalledTimes(1)
    expect(setPageIndex).toHaveBeenCalledWith(47)

    // Visible "Page X of Y" sits beside the pager so tablet users see the total without hover
    expect(screen.getByText('Page 1 of 48')).toBeInTheDocument()
  })

  it('centres the 5-page window on a middle page (page 10 of 48) and wires First and Last', () => {
    const setPageIndex = jest.fn()

    render(
      <TablePagination
        pageIndex={9}
        pageCount={48}
        canPreviousPage={true}
        canNextPage={true}
        previousPage={jest.fn()}
        nextPage={jest.fn()}
        setPageIndex={setPageIndex}
      />
    )

    for (const label of ['8', '9', '10', '11', '12']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: '7' })).toBeNull()
    expect(screen.queryByRole('button', { name: '13' })).toBeNull()
    expect(screen.getByRole('button', { name: '10' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('Page 10 of 48')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Go to the first page' }))
    expect(setPageIndex).toHaveBeenNthCalledWith(1, 0)

    fireEvent.click(screen.getByRole('button', { name: 'Go to the last page, page 48' }))
    expect(setPageIndex).toHaveBeenNthCalledWith(2, 47)
  })

  it('disables Next and Last on the last page (page 48 of 48) and enables First and Previous', () => {
    const setPageIndex = jest.fn()

    render(
      <TablePagination
        pageIndex={47}
        pageCount={48}
        canPreviousPage={true}
        canNextPage={false}
        previousPage={jest.fn()}
        nextPage={jest.fn()}
        setPageIndex={setPageIndex}
      />
    )

    for (const label of ['44', '45', '46', '47', '48']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: '43' })).toBeNull()
    expect(screen.getByRole('button', { name: '48' })).toHaveAttribute('aria-current', 'page')

    const nextBtn = screen.getByRole('button', { name: 'Go to next page' })
    const lastBtn = screen.getByRole('button', { name: 'Go to the last page, page 48' })
    expect(nextBtn).toBeDisabled()
    expect(lastBtn).toBeDisabled()
    fireEvent.click(lastBtn)
    expect(setPageIndex).not.toHaveBeenCalled()

    const firstBtn = screen.getByRole('button', { name: 'Go to the first page' })
    expect(firstBtn).not.toBeDisabled()
    fireEvent.click(firstBtn)
    expect(setPageIndex).toHaveBeenCalledWith(0)

    expect(screen.getByText('Page 48 of 48')).toBeInTheDocument()
  })

  it('marks decorative arrow icons inside navigation buttons as aria-hidden', () => {
    render(
      <TablePagination
        pageIndex={1}
        pageCount={10}
        canPreviousPage={true}
        canNextPage={true}
        previousPage={jest.fn()}
        nextPage={jest.fn()}
        setPageIndex={jest.fn()}
      />
    )

    const navLabels = [
      'Go to the first page',
      'Go to previous page',
      'Go to next page',
      'Go to the last page, page 10',
    ]
    for (const label of navLabels) {
      const btn = screen.getByRole('button', { name: label })
      const svg = btn.querySelector('svg')
      expect(svg).not.toBeNull()
      expect(svg).toHaveAttribute('aria-hidden', 'true')
    }
  })
})
