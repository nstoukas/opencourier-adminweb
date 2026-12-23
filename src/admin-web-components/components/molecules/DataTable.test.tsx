import React, { useState } from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { createPortal } from 'react-dom'
import { DataTable, type DataTableColumn } from './DataTable'

interface Item {
  id: string
  name: string
}

const items: Item[] = [
  { id: 'item-1', name: 'First Item' },
  { id: 'item-2', name: 'Second Item' },
]

const columns: DataTableColumn<Item>[] = [{ id: 'name', head: 'Name', cell: (item) => item.name }]

const table = (more: Partial<React.ComponentProps<typeof DataTable<Item>>> = {}) => (
  <DataTable label="Items" columns={columns} data={items} rowKey={(item) => item.id} {...more} />
)

describe('DataTable', () => {
  it('a clickable row uses the hover:bg-muted/50 token, no gray class, and hands over its record', () => {
    const onRowClick = jest.fn()
    render(table({ onRowClick }))
    const rows = screen.getAllByRole('row').slice(1)
    for (const row of rows) {
      expect(row).toHaveClass('cursor-pointer', 'hover:bg-muted/50')
      expect(row.className).not.toMatch(/gray/)
    }
    fireEvent.click(rows[1]!)
    expect(onRowClick.mock.calls).toEqual([[items[1]]])
  })

  it('without onRowClick no row changes under the mouse (row 308)', () => {
    render(table())
    for (const row of screen.getAllByRole('row')) {
      expect(row.className).not.toMatch(/cursor-pointer|hover:bg-|gray/)
    }
  })

  it('a click on a button, link, input, select, label or in something opened from a row does not open it', () => {
    const onRowClick = jest.fn()
    const busy: DataTableColumn<Item>[] = [
      ...columns,
      {
        id: 'controls',
        head: 'Controls',
        cell: () => (
          <>
            <button type="button">
              <span>press</span>
            </button>
            <a href="#there">link</a>
            <input aria-label="typed" />
            <select aria-label="picked" />
            <textarea aria-label="written" />
            <label>ticked</label>
            {/* A dialog stands elsewhere on the page, and its clicks still travel up through React. */}
            {createPortal(<div>in the dialog</div>, document.body)}
            <span>plain words</span>
          </>
        ),
      },
    ]
    render(table({ columns: busy, data: [items[0]!], onRowClick }))
    for (const control of [
      screen.getByText('press'),
      screen.getByRole('button'),
      screen.getByText('link'),
      screen.getByLabelText('typed'),
      screen.getByLabelText('picked'),
      screen.getByLabelText('written'),
      screen.getByText('ticked'),
      screen.getByText('in the dialog'),
    ]) {
      fireEvent.click(control)
      expect(onRowClick).not.toHaveBeenCalled()
    }
    fireEvent.click(screen.getByText('plain words'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
  })

  it('new column functions at each draw, and new rows above, keep what a cell holds (AC-4)', () => {
    function Typed() {
      const [text, setText] = useState('')
      return <input aria-label="note" value={text} onChange={(event) => setText(event.target.value)} />
    }
    const anew = (): DataTableColumn<Item>[] => [{ id: 'name', head: 'Name', cell: () => <Typed /> }]
    const { rerender } = render(table({ columns: anew(), data: [items[1]!] }))
    const box = screen.getByLabelText('note')
    fireEvent.change(box, { target: { value: 'kept' } })
    box.focus()
    rerender(table({ columns: anew(), data: items }))
    expect(screen.getAllByLabelText('note')[1]).toBe(box)
    expect(box).toHaveValue('kept')
    expect(box).toHaveFocus()
  })

  it('under 768 px: the first cell is the title, the others say their head, hidden from a screen reader (AC-2)', () => {
    const several: DataTableColumn<Item>[] = [
      { id: 'name', head: 'Name', cell: (item) => item.name },
      { id: 'note', head: 'Note', cell: () => '—', isEmpty: () => true },
      { id: 'count', head: 'Count', cell: () => 3, numeric: true, isEmpty: () => false },
      { id: 'action', head: 'Action', cell: () => <button type="button">Open</button>, actions: true },
    ]
    render(table({ columns: several, data: [items[0]!] }))

    const region = screen.getByRole('region', { name: 'Items' })
    expect(region).toHaveAttribute('tabindex', '0')
    const grid = within(region).getByRole('table', { name: 'Items' })
    expect(grid).toHaveAttribute('role', 'table')
    expect(Array.from(grid.querySelectorAll('thead, tbody')).map((group) => group.getAttribute('role'))).toEqual(['rowgroup', 'rowgroup'])
    for (const row of Array.from(grid.querySelectorAll('tr'))) expect(row).toHaveAttribute('role', 'row')
    for (const head of Array.from(grid.querySelectorAll('th'))) expect(head).toHaveAttribute('role', 'columnheader')
    // The heads are clipped, not removed.
    expect(grid.querySelector('thead')).toHaveClass('max-md:sr-only')
    expect(grid.querySelector('thead')).not.toHaveClass('max-md:hidden')
    // The buttons' head is read and not seen.
    expect(screen.getByText('Action')).toHaveClass('sr-only')

    const cells = Array.from(grid.querySelectorAll('tbody td'))
    expect(cells).toHaveLength(4)
    for (const cell of cells) expect(cell).toHaveAttribute('role', 'cell')
    // Drawn labels: not on the first cell, not on the buttons; each one hidden from a screen reader and on a desk.
    const drawn = cells.map((cell) => cell.querySelector('[aria-hidden="true"]'))
    expect(drawn.map((label) => label?.textContent ?? null)).toEqual([null, 'Note', 'Count', null])
    for (const label of [drawn[1]!, drawn[2]!]) expect(label).toHaveClass('md:hidden')
    expect(cells[0]).toHaveClass('max-md:font-semibold')
    // An empty line is hidden by sight only, so the cell is still a cell of its column.
    expect(cells.map((cell) => cell.classList.contains('max-md:sr-only'))).toEqual([false, true, false, false])
    expect(cells[1]!.className).not.toMatch(/max-md:hidden/)
    expect(cells[2]).toHaveClass('text-right', 'tabular-nums')
    expect(cells[3]).toHaveClass('max-md:[&_button]:min-h-12', 'max-md:[&_a]:min-h-12')
  })
})
