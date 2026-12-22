import { cn } from '../../../ui-shared-utils'
import Image from 'next/image'
import * as React from 'react'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import { Icons } from './Icons'
import {
  Pagination,
  PaginationContent,
  PaginationFirst,
  PaginationItem,
  PaginationLast,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from './Pagination'

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <div className="relative w-full overflow-auto">
      <table ref={ref} className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  )
)
Table.displayName = 'Table'

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <thead ref={ref} className={cn('', className)} {...props} />
)
TableHeader.displayName = 'TableHeader'

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={cn('[&_tr:last-child]:border-0', className)} {...props} />
  )
)
TableBody.displayName = 'TableBody'

const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <tfoot ref={ref} className={cn('border-t bg-muted/50 font-medium', className)} {...props} />
)
TableFooter.displayName = 'TableFooter'

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, children, ...props }, ref) => (
    <tr ref={ref} className={cn('relative border-b transition-colors', className)} {...props}>
      {children}
    </tr>
  )
)

//
TableRow.displayName = 'TableRow'

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th
      ref={ref}
      className={cn('h-10 px-2 text-left align-middle font-medium text-foreground [&:has([role=checkbox])]:pr-0', className)}
      {...props}
    />
  )
)
TableHead.displayName = 'TableHead'

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} className={cn('p-2 align-middle [&:has([role=checkbox])]:pr-0', className)} {...props} />
  )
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

// How many page numbers the pager shows at most, around the current page (row 256): 46 numbered
// buttons made the deliveries list 2271 px wide.
export const PAGE_WINDOW = 5

// The page indexes (0 based) the pager shows as numbers: at most `size` of them, the current
// page in the middle where it can be, slid inward at either end. First and Last reach the rest.
export function pageWindow(pageIndex: number, pageCount: number, size: number = PAGE_WINDOW): number[] {
  if (pageCount <= 0) return []
  const count = Math.min(size, pageCount)
  // Start half a window before the current page, but never before page 0 nor so late the window runs off the end.
  const start = Math.max(0, Math.min(pageIndex - Math.floor(count / 2), pageCount - count))
  return Array.from({ length: count }, (_, i) => start + i)
}

type TablePaginationProps = {
  canPreviousPage: boolean
  canNextPage: boolean
  previousPage: () => void
  nextPage: () => void
  pageIndex: number
  pageCount: number
  setPageIndex: (pageIndex: number) => void
  className?: string
}
const TablePagination = ({
  canPreviousPage,
  canNextPage,
  previousPage,
  nextPage,
  pageIndex,
  pageCount,
  className,
  setPageIndex,
}: TablePaginationProps) => {
  const lastIndex = pageCount - 1
  const { t } = useTranslation()
  return (
    // flex-wrap and items-center: "Page X of Y" sits beside the buttons, or under them on a narrow pane.
    <Pagination className={cn('flex-wrap items-center gap-x-3 gap-y-1', className)}>
      {/* flex-wrap: on a narrow pane the pager takes two lines rather than widening the page. */}
      <PaginationContent className="flex-wrap justify-center">
        <PaginationItem>
          <PaginationFirst onClick={() => setPageIndex(0)} disabled={!canPreviousPage} />
        </PaginationItem>
        <PaginationItem>
          <PaginationPrevious onClick={previousPage} disabled={!canPreviousPage} />
        </PaginationItem>

        {pageWindow(pageIndex, pageCount).map((idx) => (
          <PaginationItem key={idx}>
            <PaginationLink onClick={() => setPageIndex(idx)} isActive={pageIndex === idx}>
              {idx + 1}
            </PaginationLink>
          </PaginationItem>
        ))}

        <PaginationItem>
          <PaginationNext onClick={nextPage} disabled={!canNextPage} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLast onClick={() => setPageIndex(lastIndex)} disabled={!canNextPage} pageCount={pageCount} />
        </PaginationItem>
      </PaginationContent>
      {/* The page count in plain sight (row 256 review): a tablet has no hover to read Last's label. */}
      <span className="whitespace-nowrap text-sm text-muted-foreground">
        {t('components.pagination.pageOf', { page: pageIndex + 1, total: pageCount })}
      </span>
    </Pagination>
  )
}
TablePagination.displayName = 'TablePagination'
export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableLabeledImageCell,
  TablePagination,
  TableRow,
}
