import { cn } from '../../../ui-shared-utils'
import Image from 'next/image'
import * as React from 'react'
import { Icons } from './Icons'

// True inside a table that turns into blocks on a phone (spec 0099, AC-2). A context hands a value to every component
// below without passing it through each one, so a row and a cell know which kind of table they stand in.
const StackedContext = React.createContext(false)

type TableProps = React.HTMLAttributes<HTMLTableElement> & {
  // Under 768px each row becomes a block, one line per cell. For the list pages; other tables scroll sideways.
  stacked?: boolean
}

// `role` is written out on every part of a stacked table: `display: block` makes browsers forget it is a table.
const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ className, stacked = false, 'aria-label': label, ...props }, ref) => (
    <StackedContext.Provider value={stacked}>
      <div
        className={cn(
          'relative w-full overflow-auto',
          stacked && 'rounded-md border border-transparent focus-visible:border-ring focus-visible:outline-none',
        )}
        // A table wider than its box scrolls inside it, and only a focusable box scrolls from the keyboard.
        {...(stacked ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}
      >
        <table
          ref={ref}
          role={stacked ? 'table' : undefined}
          aria-label={label}
          className={cn('w-full caption-bottom text-sm', stacked && 'max-md:block', className)}
          {...props}
        />
      </div>
    </StackedContext.Provider>
  )
)
Table.displayName = 'Table'

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => {
    const stacked = React.useContext(StackedContext)
    return (
      <thead
        ref={ref}
        role={stacked ? 'rowgroup' : undefined}
        // Out of sight on a phone, still there for a screen reader.
        className={cn(stacked && 'max-md:sr-only', className)}
        {...props}
      />
    )
  }
)
TableHeader.displayName = 'TableHeader'

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => {
    const stacked = React.useContext(StackedContext)
    return (
      <tbody
        ref={ref}
        role={stacked ? 'rowgroup' : undefined}
        className={cn('[&_tr:last-child]:border-0', stacked && 'max-md:block', className)}
        {...props}
      />
    )
  }
)
TableBody.displayName = 'TableBody'

const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <tfoot ref={ref} className={cn('border-t bg-muted/50 font-medium', className)} {...props} />
)
TableFooter.displayName = 'TableFooter'

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, children, ...props }, ref) => {
    const stacked = React.useContext(StackedContext)
    return (
      <tr
        ref={ref}
        role={stacked ? 'row' : undefined}
        className={cn('relative border-b transition-colors', stacked && 'max-md:block max-md:py-3', className)}
        {...props}
      >
        {children}
      </tr>
    )
  }
)

//
TableRow.displayName = 'TableRow'

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => {
    const stacked = React.useContext(StackedContext)
    return (
      <th
        ref={ref}
        role={stacked ? 'columnheader' : undefined}
        className={cn('h-10 px-2 text-left align-middle font-medium text-foreground [&:has([role=checkbox])]:pr-0', className)}
        {...props}
      />
    )
  }
)
TableHead.displayName = 'TableHead'

type TableCellProps = React.TdHTMLAttributes<HTMLTableCellElement> & {
  // In a stacked table on a phone, the words before the value. None: the cell takes the whole line.
  label?: string
  // Nothing to say in this cell: its line is left out on a phone. By sight only, so the cells keep their columns.
  empty?: boolean
}
const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, label, empty = false, children, ...props }, ref) => {
    const stacked = React.useContext(StackedContext)
    if (!stacked) {
      return (
        <td ref={ref} className={cn('p-2 align-middle [&:has([role=checkbox])]:pr-0', className)} {...props}>
          {children}
        </td>
      )
    }
    return (
      <td
        ref={ref}
        role="cell"
        className={cn(
          'p-2 align-middle max-md:flex max-md:gap-3 max-md:whitespace-normal max-md:px-0 max-md:py-1 max-md:text-left',
          className,
          empty && 'max-md:sr-only',
        )}
        {...props}
      >
        {label ? (
          // Hidden from a screen reader, which already says the column's head with each cell.
          <span aria-hidden="true" className="w-28 shrink-0 font-normal text-muted-foreground md:hidden">
            {label}
          </span>
        ) : null}
        <div className="min-w-0 max-md:flex-1">{children}</div>
      </td>
    )
  }
)
TableCell.displayName = 'TableCell'

type TableLabeledImageCellProps = React.TdHTMLAttributes<HTMLTableCellElement> & {
  src?: string | null
  label: string
}
const TableLabeledImageCell = React.forwardRef<HTMLTableCellElement, TableLabeledImageCellProps>(
  ({ className, src, label }, ref) => {
    const [displayFallback, setDisplayFallback] = React.useState(false)
    return (
      <div className={cn('flex items-center gap-1', className)} ref={ref}>
        <div className="h-10 w-10 relative flex items-center justify-center">
          {displayFallback || !src ? (
            <Icons.image />
          ) : (
            <Image
              src={src}
              fill
              sizes="100vw"
              alt={`${label}`}
              onError={() => setDisplayFallback(true)}
              className="object-cover"
            />
          )}
        </div>
        <span>{label}</span>
      </div>
    )
  }
)
TableLabeledImageCell.displayName = 'TableLabeledImageCell'

const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(
  ({ className, ...props }, ref) => (
    <caption ref={ref} className={cn('mt-4 text-sm text-muted-foreground', className)} {...props} />
  )
)
TableCaption.displayName = 'TableCaption'

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableLabeledImageCell,
  TableRow,
}
