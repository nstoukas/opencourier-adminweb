import React from 'react'
import { cn } from '../../../ui-shared-utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../atoms/Table'

export type DataTableColumn<Row> = {
  id: string
  // The column's head, and on a phone the words before each value.
  head: string
  // A plain function, called while the table draws. So a page may make its columns anew at every draw: what stands
  // in a cell (an open dialog, a typed text) stays, because React sees the same elements in the same row.
  cell: (row: Row) => React.ReactNode
  // Says when the cell has only a dash; a phone leaves that line out.
  isEmpty?: (row: Row) => boolean
  // The buttons' column: its head is read but not seen, and on a phone the buttons stand below the facts.
  actions?: boolean
  // Right aligned, with even digits.
  numeric?: boolean
  className?: string
}

type DataTableProps<Row> = {
  // The table's name, for a screen reader.
  label: string
  columns: DataTableColumn<Row>[]
  data: Row[]
  // What tells one row from another. Rows are tied to it, so a refresh never mixes them up.
  rowKey: (row: Row) => string
  onRowClick?: (row: Row) => void
  rowTestId?: string
}

// Anything that already does something of its own when clicked.
const CONTROLS = 'a, button, input, select, textarea, label'

// The list pages' table (spec 0099): a table from 768px, one block per row on a phone.
export function DataTable<Row>({
  label,
  columns,
  data,
  rowKey,
  onRowClick,
  rowTestId,
}: DataTableProps<Row>) {
  const openRow = (row: Row) => (event: React.MouseEvent<HTMLTableRowElement>) => {
    const target = event.target as Element
    // A button's or link's click is its own. A click in a dialog opened from the row gets here too, through React,
    // though the dialog stands elsewhere on the page: `contains` tells it apart.
    if (!event.currentTarget.contains(target) || target.closest(CONTROLS)) return
    onRowClick?.(row)
  }

  return (
    <Table stacked aria-label={label}>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead key={column.id} className={cn(column.numeric && 'text-right')}>
              {column.actions ? <span className="sr-only">{column.head}</span> : column.head}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row) => (
          <TableRow
            key={rowKey(row)}
            data-testid={rowTestId}
            data-clickable={!!onRowClick}
            className={onRowClick ? 'cursor-pointer hover:bg-muted/50' : ''}
            onClick={onRowClick ? openRow(row) : undefined}
          >
            {columns.map((column, index) => (
              <TableCell
                key={column.id}
                // The first cell is the block's title, so it needs no words before it.
                label={index === 0 || column.actions ? undefined : column.head}
                empty={column.isEmpty?.(row)}
                className={cn(
                  index === 0 && 'max-md:text-base max-md:font-semibold',
                  column.numeric && 'text-right tabular-nums',
                  column.actions && 'md:text-right max-md:[&_a]:min-h-12 max-md:[&_button]:min-h-12',
                  column.className,
                )}
              >
                {column.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
