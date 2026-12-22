import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { ColumnDef } from '@tanstack/react-table'
import { DataTable } from './DataTable'

interface TestItem {
  id: string
  name: string
}

const testColumns: ColumnDef<TestItem, any>[] = [
  {
    accessorKey: 'name',
    header: 'Name',
  },
]

const testData: TestItem[] = [
  { id: 'item-1', name: 'First Item' },
  { id: 'item-2', name: 'Second Item' },
]

describe('DataTable molecule component', () => {
  it('pins Fix 8: clickable row uses hover:bg-muted/50 design token, with no gray class', () => {
    const handleRowClick = jest.fn()

    render(
      <DataTable
        columns={testColumns}
        data={testData}
        onRowClick={handleRowClick}
      />
    )

    const rows = screen.getAllByRole('row')
    // Row 0 is header row; Rows 1 and 2 are data rows
    const dataRow1 = rows[1] as HTMLElement
    const dataRow2 = rows[2] as HTMLElement

    // Must use design token hover:bg-muted/50 and cursor-pointer
    expect(dataRow1.className).toContain('cursor-pointer')
    expect(dataRow1.className).toContain('hover:bg-muted/50')
    expect(dataRow2.className).toContain('cursor-pointer')
    expect(dataRow2.className).toContain('hover:bg-muted/50')

    // Must not use raw gray class (e.g. hover:bg-gray-50/50)
    expect(dataRow1.className).not.toMatch(/gray/)
    expect(dataRow2.className).not.toMatch(/gray/)

    // Clicking row calls onRowClick callback with row data
    fireEvent.click(dataRow1)
    expect(handleRowClick).toHaveBeenCalledTimes(1)
    expect(handleRowClick).toHaveBeenCalledWith(testData[0])
  })

  it('renders non-clickable rows, header row and empty row without any hover background change when onRowClick is omitted (row 308)', () => {
    const { rerender } = render(
      <DataTable
        columns={testColumns}
        data={testData}
      />
    )

    const rows = screen.getAllByRole('row')
    const headerRow = rows[0] as HTMLElement
    const dataRow1 = rows[1] as HTMLElement
    const dataRow2 = rows[2] as HTMLElement

    // Header row and non-clickable data rows never change background under the mouse.
    for (const row of [headerRow, dataRow1, dataRow2]) {
      expect(row.className).not.toContain('cursor-pointer')
      expect(row.className).not.toMatch(/hover:bg-/)
      expect(row.className).not.toMatch(/gray/)
    }

    // Empty state row also has no hover background change.
    rerender(<DataTable columns={testColumns} data={[]} />)
    for (const row of screen.getAllByRole('row')) {
      expect(row.className).not.toMatch(/hover:bg-/)
    }
  })

  it('renders "No results." empty state when data array is empty', () => {
    render(
      <DataTable
        columns={testColumns}
        data={[]}
      />
    )

    expect(screen.getByText('No results.')).toBeInTheDocument()
  })

  it('renders pagination outside the <table> element so the pager cannot widen table columns (row 256)', () => {
    // 480 total rows at 10 per page = 48 pages (the real-world case that previously widened the table to 2271 px).
    const onPaginationChange = jest.fn()

    render(
      <DataTable
        columns={testColumns}
        data={testData}
        serverPagination={true}
        pagination={{ pageIndex: 0, pageSize: 10 }}
        onPaginationChange={onPaginationChange}
        totalCount={480}
        pageSize={10}
      />
    )

    const table = screen.getByRole('table')
    const pagerNav = screen.getByRole('navigation', { name: 'pagination' })

    // The pager must NOT be a descendant of <table> and there must be no <tfoot> holding it.
    expect(table.contains(pagerNav)).toBe(false)
    expect(table.querySelector('tfoot')).toBeNull()

    // Short paging: 5 page numbers, First/Previous/Next/Last, and visible "Page 1 of 48" text.
    expect(screen.getByText('Page 1 of 48')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to the first page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Go to the last page, page 48' })).not.toBeDisabled()
    expect(screen.queryByRole('button', { name: '6' })).toBeNull()
  })

  it('renders client-side pagination outside the <table> and omits it when all rows fit on one page (row 256)', () => {
    // Two items with pageSize=1 creates 2 pages on the client.
    const { rerender } = render(
      <DataTable
        columns={testColumns}
        data={testData}
        pageSize={1}
      />
    )

    const table = screen.getByRole('table')
    const pagerNav = screen.getByRole('navigation', { name: 'pagination' })
    expect(table.contains(pagerNav)).toBe(false)
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()

    // When all rows fit on a single page, no pager nav is shown at all.
    rerender(
      <DataTable
        columns={testColumns}
        data={testData}
        pageSize={10}
      />
    )
    expect(screen.queryByRole('navigation', { name: 'pagination' })).toBeNull()
  })
})
