import { useTranslation } from 'react-i18next'
import {
  Pagination,
  PaginationContent,
  PaginationFirst,
  PaginationItem,
  PaginationLast,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/admin-web-components/components/atoms/Pagination'
import type { ListPagerState } from './useListPage'

// How many page numbers show at most, around the open page (row 256): 46 numbered buttons made the deliveries list
// 2271 px wide.
const PAGE_WINDOW = 5

// The page numbers shown: at most `size`, the open page in the middle where it can be. First and Last reach the rest.
export function pageWindow(page: number, pageCount: number, size: number = PAGE_WINDOW): number[] {
  const count = Math.min(size, pageCount)
  const start = Math.max(1, Math.min(page - Math.floor(count / 2), pageCount - count + 1))
  return Array.from({ length: Math.max(0, count) }, (_, i) => start + i)
}

// Spec 0099 (AC-9): "1 to 10 of 288" and the pages, under every paged list. `hideTotal` is for SOS, where the co-op
// counts nothing (spec 0022).
export function ListPager({ pager, hideTotal = false }: { pager: ListPagerState; hideTotal?: boolean }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { page, pageCount, perPage, total = 0, setPage } = pager
  const first = page <= 1
  const last = page >= pageCount
  // Not `disabled` at the ends: a disabled button drops the keyboard's place, just when the last page is reached.
  const goTo = (target: number, off: boolean) => ({
    type: 'button' as const,
    'aria-disabled': off,
    onClick: () => (off ? undefined : setPage(target)),
    className: 'max-md:h-12 max-md:min-w-12 aria-disabled:cursor-default aria-disabled:opacity-50',
  })
  // On a phone the two words make room: the arrows stay, and their labels say it (`aria-label`).
  const arrow = ' max-md:p-0 max-md:[&>span]:hidden'

  if (total <= 1 || (hideTotal && pageCount <= 1)) return null
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      {hideTotal ? null : (
        <p className="text-sm tabular-nums text-muted-foreground">
          {t('components.pagination.range', {
            from: (page - 1) * perPage + 1,
            to: Math.min(page * perPage, total),
            total,
          })}
        </p>
      )}
      {pageCount > 1 ? (
        <Pagination className="mx-0 w-auto max-md:w-full">
          <PaginationContent className="max-md:w-full max-md:justify-between md:flex-wrap">
            <PaginationItem>
              <PaginationFirst {...goTo(1, first)} />
            </PaginationItem>
            <PaginationItem>
              <PaginationPrevious {...goTo(page - 1, first)} className={goTo(1, first).className + arrow} />
            </PaginationItem>
            {pageWindow(page, pageCount).map((number) => (
              <PaginationItem key={number} className="max-md:hidden">
                <PaginationLink type="button" onClick={() => setPage(number)} isActive={number === page}>
                  {number}
                </PaginationLink>
              </PaginationItem>
            ))}
            {/* In plain sight, not only in Last's label: a tablet has no hover. After the buttons on a wide screen. */}
            <PaginationItem className="whitespace-nowrap px-2 text-sm tabular-nums text-muted-foreground md:order-last">
              {t('components.pagination.pageOf', { page, total: pageCount })}
            </PaginationItem>
            <PaginationItem>
              <PaginationNext {...goTo(page + 1, last)} className={goTo(1, last).className + arrow} />
            </PaginationItem>
            <PaginationItem>
              <PaginationLast {...goTo(pageCount, last)} pageCount={pageCount} />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  )
}
