import React from 'react'
import { render, screen } from '@testing-library/react'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from './Table'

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

// Spec 0099 (AC-2): only the lists ask for the stacked shape; every other table stays as it was.
it('a table that does not ask to stack has no written roles, no box of its own and no drawn labels', () => {
  const { container } = render(
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell label="Order" empty>
            ORD-1
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  )
  expect(container.querySelectorAll('[role]')).toHaveLength(0)
  expect(container.querySelector('[tabindex]')).toBeNull()
  expect(container.innerHTML).not.toContain('max-md:')
  expect(screen.getByRole('cell')).toHaveTextContent(/^ORD-1$/)
})
