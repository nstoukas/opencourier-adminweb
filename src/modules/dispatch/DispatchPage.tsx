import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import { useGetDispatchSettingsQuery } from '@/api/configApi'
import { useGetDispatchBoardQuery } from '@/api/dispatchBoardApi'
import { Button, Skeleton } from '@/admin-web-components'
import type { DispatchBoardDto } from '@/backend-admin-sdk'
import { PageHeader } from '@/components/layouts/PageHeader'
import { usePageVisible } from '@/hooks/usePageVisible'
import { minutesText } from '@/utils/durationText'
import { LoadNotice } from '@/components/LoadNotice'
import { DispatchPanel } from '@/modules/dispatch-stop/DispatchPanel'
import { WeatherSupplementPanel } from '@/modules/weather-supplement/WeatherSupplementPanel'
import { cn } from '@/ui-shared-utils'
import { AttentionList } from './AttentionList'
import { BUSY_COLOR, FREE_COLOR, STALE_AFTER_SECONDS, WAITING_COLOR } from './dispatchDisplay'

const POLL_MS = 10_000

// `ssr: false`: Leaflet needs `window`, which does not exist while the server draws the page.
const DispatchMap = dynamic(() => import('./DispatchMap'), {
  ssr: false,
  loading: () => <Skeleton className="h-[420px] w-full xl:h-[560px]" />,
})

// Each item's words are a translation key, looked up when the legend draws. The shapes are the map's own.
const LEGEND = [
  { label: 'dispatch.map.free', look: 'rounded-full border-2', style: { borderColor: FREE_COLOR } },
  { label: 'dispatch.map.busy', look: 'rounded-full', style: { backgroundColor: BUSY_COLOR } },
  { label: 'dispatch.map.waiting', look: 'rounded-[2px]', style: { backgroundColor: WAITING_COLOR } },
]

// One of the four figures. A <div> may group a <dt> with its <dd>s inside a <dl>.
function Figure({
  label,
  value,
  line,
  warning = false,
}: {
  label: string
  value: number
  line: string
  warning?: boolean
}) {
  return (
    <div
      className={cn('min-w-0 px-3 py-4 max-xl:odd:pl-0 xl:first:pl-0', warning && 'bg-warning-soft')}
      data-testid={`stat-${label}`}
    >
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      <dd className="text-sm text-muted-foreground">{line}</dd>
    </div>
  )
}

function Figures({ cards }: { cards: DispatchBoardDto['cards'] }) {
  const { t } = useTranslation()
  const { active, waiting, couriers, deliveredToday } = cards
  return (
    <dl className="grid grid-cols-2 border-y xl:grid-cols-4">
      <Figure
        label={t('dispatch.cards.active')}
        value={active.total}
        line={t('dispatch.cards.activeLine', { toPickup: active.toPickup, toDropoff: active.toDropoff })}
      />
      <Figure
        label={t('dispatch.cards.waiting')}
        value={waiting.total}
        line={
          waiting.oldestWaitingMinutes === null
            ? t('dispatch.cards.nothingWaiting')
            : t('dispatch.cards.oldestWaiting', { duration: minutesText(waiting.oldestWaitingMinutes, t) })
        }
        warning={waiting.total > 0}
      />
      <Figure
        label={t('dispatch.cards.couriers')}
        value={couriers.total}
        // Row 221: Online riders matching cannot reach (no position, or too old) are said, not counted as free.
        line={[
          t('dispatch.cards.couriersLine', { busy: couriers.busy, free: couriers.free, lastCall: couriers.lastCall }),
          couriers.noPosition ? t('dispatch.cards.couriersNoPosition', { count: couriers.noPosition }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      <Figure
        label={t('dispatch.cards.delivered')}
        value={deliveredToday.total}
        line={
          deliveredToday.medianMinutes === null
            ? t('dispatch.cards.noDeliveries')
            : t('dispatch.cards.median', { duration: minutesText(deliveredToday.medianMinutes, t) })
        }
      />
    </dl>
  )
}

function DispatchSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" className="space-y-4" data-testid="dispatch-skeleton">
      <span className="sr-only">{t('common.loading')}</span>
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  )
}

// Spec 0034: what is waiting, what is stuck and where working riders are, from one answer asked
// every 10 s. Nothing here times, counts or ranks a rider (AC-10).
export function DispatchPage() {
  const { t } = useTranslation()
  const pageVisible = usePageVisible()
  // RTK Query keeps the last good `data` when a poll fails, so the page stays on screen (AC-15).
  // `refetchOnMountOrArgChange`: coming back to this page asks at once, instead of showing the
  // cached board until the next poll. `fulfilledTimeStamp` is when the last good answer arrived,
  // so a cached board can never read as just updated (review of row 90).
  const boardQuery = useGetDispatchBoardQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: pageVisible ? POLL_MS : 0,
    refetchOnMountOrArgChange: true,
  })
  const { data, refetch, fulfilledTimeStamp } = boardQuery
  // `error` stays set while the next try runs; `isError` would drop for that moment, and the words would blink.
  const isError = boardQuery.error !== undefined
  const region = useGetDispatchSettingsQuery().data?.region
  const lastGoodAt = fulfilledTimeStamp ?? null

  // Ticks once a second, for "updated N s ago" and each row's minutes.
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!pageVisible) return
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [pageVisible])

  // Polling restarts ten seconds after the tab comes back: ask at once instead.
  useEffect(() => {
    // `void`: nothing waits for this; a failed answer shows through `isError` like any poll.
    // Only when the tab comes back, not on every answer, so `lastGoodAt` is left out of the list.
    if (pageVisible && lastGoodAt !== null) void refetch()
  }, [pageVisible])

  const secondsAgo = lastGoodAt === null ? null : Math.max(0, Math.floor((nowMs - lastGoodAt) / 1000))
  const unreachable = isError && (secondsAgo === null || secondsAgo > STALE_AFTER_SECONDS)
  const description = unreachable
    ? t('dispatch.unreachable')
    : secondsAgo === null
    ? t('dispatch.live')
    : t('dispatch.liveUpdated', { seconds: secondsAgo })

  return (
    <>
      <PageHeader
        title={t('dispatch.title')}
        description={description}
        action={
          <Button asChild variant="outline">
            <Link href="/deliveries">{t('dispatch.allDeliveries')}</Link>
          </Button>
        }
      />
      <DispatchPanel board={data?.dispatchStop} />
      <WeatherSupplementPanel />
      {!data ? (
        isError ? (
          <LoadNotice query={boardQuery} failed={`${t('dispatch.unreachable')}. ${t('dispatch.retrying')}`} />
        ) : (
          <DispatchSkeleton />
        )
      ) : (
        <div className="space-y-6">
          <Figures cards={data.cards} />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
            <AttentionList rows={data.attention} more={data.attentionMore} nowMs={nowMs} />
            <section aria-labelledby="map-title" className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="map-title" className="text-lg font-semibold">
                  {t('dispatch.map.title')}
                </h2>
                <ul
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
                  aria-label={t('dispatch.map.legendLabel')}
                >
                  {LEGEND.map((item) => (
                    <li key={item.label} className="flex items-center gap-1">
                      <span aria-hidden="true" className={cn('inline-block size-3', item.look)} style={item.style} />
                      {t(item.label)}
                    </li>
                  ))}
                </ul>
              </div>
              <DispatchMap map={data.map} region={region} />
              {data.map.couriers.length === 0 ? (
                // Row 369: the map draws only riders with a recent position, so an empty map can still have riders working.
                <p className="text-sm text-muted-foreground">
                  {data.cards.couriers.total === 0 ? t('dispatch.map.noRiders') : t('dispatch.map.noPositions')}
                </p>
              ) : null}
            </section>
          </div>
        </div>
      )}
    </>
  )
}
