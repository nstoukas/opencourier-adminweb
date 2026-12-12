import { cn } from '../../../ui-shared-utils';
import { CaretDoubleLeft, CaretDoubleRight, CaretLeft, CaretRight, DotsThree } from '@phosphor-icons/react'
import * as React from 'react'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import { ButtonProps, buttonVariants } from './Button'

const Pagination = ({ className, ...props }: React.ComponentProps<'nav'>) => {
  const { t } = useTranslation()
  return (
    <nav
      role="navigation"
      aria-label={t('components.pagination.label')}
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  )
}

const PaginationContent = React.forwardRef<HTMLUListElement, React.ComponentProps<'ul'>>(
  ({ className, ...props }, ref) => (
    <ul ref={ref} className={cn('flex flex-row items-center gap-1', className)} {...props} />
  )
)
PaginationContent.displayName = 'PaginationContent'

const PaginationItem = React.forwardRef<HTMLLIElement, React.ComponentProps<'li'>>(({ className, ...props }, ref) => (
  <li ref={ref} className={cn('', className)} {...props} />
))
PaginationItem.displayName = 'PaginationItem'

type PaginationLinkProps = {
  isActive?: boolean
} & Pick<ButtonProps, 'size'> &
  React.ComponentProps<'button'>

// Upstream shadcn leaves the <li> to the caller. Every call site in Table.tsx already wraps
// this in its own PaginationItem, so wrapping again nested an <li> inside an <li>.
const PaginationLink = ({ className, isActive, size = 'icon', ...props }: PaginationLinkProps) => (
  <button
    aria-current={isActive ? 'page' : undefined}
    className={cn(
      buttonVariants({
        variant: isActive ? 'outline' : 'ghost',
        size,
      }),
      className
    )}
    {...props}
  />
)
PaginationLink.displayName = 'PaginationLink'

const PaginationPrevious = ({ className, ...props }: React.ComponentProps<typeof PaginationLink>) => {
  const { t } = useTranslation()
  return (
    <PaginationLink aria-label={t('components.pagination.previousLabel')} size="default" className={cn('gap-1 pl-2.5', className)} {...props}>
      <CaretLeft aria-hidden className="h-4 w-4" />
      <span>{t('components.pagination.previous')}</span>
    </PaginationLink>
  )
}
PaginationPrevious.displayName = 'PaginationPrevious'

const PaginationNext = ({ className, ...props }: React.ComponentProps<typeof PaginationLink>) => {
  const { t } = useTranslation()
  return (
    <PaginationLink aria-label={t('components.pagination.nextLabel')} size="default" className={cn('gap-1 pr-2.5', className)} {...props}>
      <span>{t('components.pagination.next')}</span>
      <CaretRight aria-hidden className="h-4 w-4" />
    </PaginationLink>
  )
}

// The pager's ends (row 256): it shows a few page numbers around the current one, so these two
// reach the first and the last page. Icons only, to stay narrow; the label says it in words, so
// the icons are hidden from screen readers (row 256 review).
const PaginationFirst = ({ className, ...props }: React.ComponentProps<typeof PaginationLink>) => {
  const { t } = useTranslation()
  const label = t('components.pagination.firstLabel')
  return (
    <PaginationLink aria-label={label} title={label} className={className} {...props}>
      <CaretDoubleLeft aria-hidden className="h-4 w-4" />
    </PaginationLink>
  )
}
PaginationFirst.displayName = 'PaginationFirst'

// `pageCount` is said in the label, so the reader knows how many pages there are.
const PaginationLast = ({
  className,
  pageCount,
  ...props
}: React.ComponentProps<typeof PaginationLink> & { pageCount: number }) => {
  const { t } = useTranslation()
  const label = t('components.pagination.lastLabel', { page: pageCount })
  return (
    <PaginationLink aria-label={label} title={label} className={className} {...props}>
      <CaretDoubleRight aria-hidden className="h-4 w-4" />
    </PaginationLink>
  )
}
PaginationLast.displayName = 'PaginationLast'

const PaginationEllipsis = ({ className, ...props }: React.ComponentProps<'span'>) => {
  const { t } = useTranslation()
  return (
    <span aria-hidden className={cn('flex h-9 w-9 items-center justify-center', className)} {...props}>
      <DotsThree className="h-4 w-4" />
      <span className="sr-only">{t('components.pagination.morePages')}</span>
    </span>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationFirst,
  PaginationItem,
  PaginationLast,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
}
