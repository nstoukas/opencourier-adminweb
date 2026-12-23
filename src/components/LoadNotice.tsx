import React from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/admin-web-components'
import { cn } from '@/ui-shared-utils'
import { isOneOClock, isSameAthensDay } from '@/i18n/format'
import { useFormat } from '@/i18n/useFormat'

// What a page or a list needs to know of its question to the server. Every RTK Query hook's result fits.
export type LoadQuery = {
  // The answer to this very question, undefined while it loads. Never `data`, which may be another question's.
  currentData?: unknown
  // Stays set while a new try runs, so the message does not blink at each 30 second refresh; `isError` would.
  error?: unknown
  isFetching: boolean
  fulfilledTimeStamp?: number
  refetch: () => unknown
}

type Props = {
  query: LoadQuery
  // The page's own sentence for a load that failed.
  failed: string
  // SOS: a failed refresh is as loud as a failed load.
  urgent?: boolean
  // False for a refusal, which would come back the same.
  canRetry?: boolean
  // Runs before the new try: the button goes away, so the caller moves the keyboard's place.
  onRetry?: () => void
  className?: string
}

// Specs 0099 (AC-11) and 0100 (AC-9): the red box of a load that failed, or the yellow line over an answer whose last
// refresh failed. Nothing while all is well. One place, so lists and record pages say it the same way.
export function LoadNotice({ query, failed, urgent = false, canRetry = true, onRetry, className }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat gives times in it.
  const { t } = useTranslation()
  const f = useFormat()
  if (query.error === undefined) return null
  const answered = query.currentData !== undefined
  const loud = !answered || urgent

  // " Shown as of 20:14.", with the day when the answer is from another one (a tab left open overnight).
  const asOf = (at: number) => {
    const today = isSameAthensDay(new Date(at), new Date())
    const time = today ? f.time(new Date(at)) : f.dateTime(new Date(at))
    // Greek has another word before one o'clock (decision 47.16).
    return ` ${t(today && isOneOClock(new Date(at)) ? 'components.list.asOfOneOClock' : 'components.list.asOf', {
      time,
    })}`
  }

  return (
    <div
      role={loud ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-md border text-sm',
        loud ? 'border-destructive p-4 text-destructive' : 'border-warning-foreground/20 bg-warning-soft px-4 py-2',
        urgent && 'bg-destructive/10 font-semibold',
        className,
      )}
    >
      <span>
        {loud ? failed : t('components.list.refreshFailed')}
        {answered && query.fulfilledTimeStamp ? asOf(query.fulfilledTimeStamp) : ''}
      </span>
      {canRetry ? (
        <Button
          type="button"
          variant="outline"
          className="aria-disabled:cursor-default aria-disabled:opacity-50 max-md:min-h-12"
          aria-disabled={query.isFetching}
          onClick={() => {
            if (query.isFetching) return
            onRetry?.()
            query.refetch()
          }}
        >
          {t('common.tryAgain')}
        </Button>
      ) : null}
    </div>
  )
}
