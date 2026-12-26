import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { StopCircle } from '@phosphor-icons/react'
import { useGetDispatchStopsQuery } from '@/api/dispatchStopApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useFormat } from '@/i18n/useFormat'
import { stoppedSentence } from './dispatchStopDisplay'

// Spec 0101 (AC-3): on Deliveries, one line while dispatch is stopped, and nothing while it runs. Stopping and restarting
// are on Dispatch. A first load that failed shows nothing on purpose; a failed refresh keeps the last line.
export function DispatchStoppedLine() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { language } = useFormat()
  const pageVisible = usePageVisible()
  const { data } = useGetDispatchStopsQuery(undefined, { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 })
  // `role="status"` reads out what is put in it, so the box itself is always there.
  return (
    <div role="status">
      {data?.current ? (
        <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm">
          <StopCircle aria-hidden="true" className="size-5 shrink-0 text-destructive" />
          <span className="min-w-0 flex-1 font-medium">{stoppedSentence(t, language, data.current)}</span>
          <Link href="/" className="underline underline-offset-2 max-md:py-3">
            {t('dispatchStop.line.open')}
          </Link>
        </p>
      ) : null}
    </div>
  )
}
