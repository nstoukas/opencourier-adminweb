import React, { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Tray } from '@phosphor-icons/react'
import { Button, Skeleton } from '@/admin-web-components'
import { cn } from '@/ui-shared-utils'
import { useFormat } from '@/i18n/useFormat'

// What a list needs to know of its question to the server. Every RTK Query hook's result fits.
export type ListQuery = {
  // The answer to this very question, undefined while it loads. Never `data`, which may be another filter's.
  currentData?: unknown
  // Stays set while a new try runs, so the message does not blink at each 30 second refresh; `isError` would.
  error?: unknown
  isFetching: boolean
  fulfilledTimeStamp?: number
  refetch: () => unknown
}

type Props = {
  query: ListQuery
  // What the list shows, said to a screen reader when the focus lands on it.
  label: string
  isEmpty: boolean
  // The page's own sentences: nothing there yet, and the load that failed.
  empty: string
  failed: string
  // Set only while a filter is on: the empty list then says "Nothing matches" and offers to clear.
  onClearFilters?: () => void
  // SOS: a failed refresh is as loud as a failed load.
  urgent?: boolean
  // False for a refusal, which would come back the same.
  canRetry?: boolean
  children: React.ReactNode
}

// Spec 0099 (AC-11 to AC-13): what stands where a list goes. Exactly one of: loading, failed, nothing yet, nothing
// matches, or the list itself with a line above it when the last refresh failed. A failure is never said as "none".
export function ListBody({
  query,
  label,
  isEmpty,
  empty,
  failed,
  onClearFilters,
  urgent = false,
  canRetry = true,
  children,
}: Props) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat gives times in it.
  const { t } = useTranslation()
  const f = useFormat()
  // The box around it all. A button that goes away once pressed hands the keyboard's place to it.
  const box = useRef<HTMLDivElement>(null)
  const act = (run: () => unknown) => {
    box.current?.focus({ preventScroll: true })
    run()
  }

  const answered = query.currentData !== undefined
  const broken = query.error !== undefined
  const tryAgain = canRetry ? (
    <Button
      type="button"
      variant="outline"
      className="max-md:min-h-12"
      aria-disabled={query.isFetching}
      onClick={() => (query.isFetching ? undefined : act(query.refetch))}
    >
      {t('common.tryAgain')}
    </Button>
  ) : null

  return (
    <div ref={box} tabIndex={-1} role="group" aria-label={label} className="focus:outline-none">
      {!answered && !broken ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">{t('common.loading')}</span>
          {[1, 2, 3, 4, 5].map((bar) => (
            <Skeleton key={bar} className="h-12 w-full max-md:h-24" />
          ))}
        </div>
      ) : null}

      {broken && (!answered || urgent) ? (
        <div
          role="alert"
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive p-4 text-sm text-destructive',
            urgent && 'bg-destructive/10 font-semibold',
            answered && 'mb-3',
          )}
        >
          <span>
            {failed}
            {answered && query.fulfilledTimeStamp ? ` ${t('components.list.asOf', { time: f.time(new Date(query.fulfilledTimeStamp)) })}` : ''}
          </span>
          {tryAgain}
        </div>
      ) : null}

      {broken && answered && !urgent ? (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning-foreground/20 bg-warning-soft px-4 py-2 text-sm"
        >
          <span>
            {t('components.list.refreshFailed')}
            {query.fulfilledTimeStamp ? ` ${t('components.list.asOf', { time: f.time(new Date(query.fulfilledTimeStamp)) })}` : ''}
          </span>
          {tryAgain}
        </div>
      ) : null}

      {answered && !isEmpty ? children : null}

      {answered && isEmpty && !broken ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          <Tray aria-hidden="true" className="h-6 w-6" />
          <p>{onClearFilters ? t('components.list.noMatch') : empty}</p>
          {onClearFilters ? (
            <Button type="button" variant="outline" className="max-md:min-h-12" onClick={() => act(onClearFilters)}>
              {t('components.list.clearFilters')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
