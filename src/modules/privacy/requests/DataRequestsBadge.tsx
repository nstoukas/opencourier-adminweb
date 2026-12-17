import { useTranslation } from 'react-i18next'
import { useGetDataRequestsDueQuery } from '@/api/dataRequestApi'
import { usePageVisible } from '@/hooks/usePageVisible'

const DATA_REQUEST_COUNT_POLL_MS = 60_000

// Spec 0078 (AC-13): beside "Data requests" in the sidebar, how many open requests are due within 7 days or overdue.
// Red with "!" while any is overdue, so it is not told by colour alone. Asked again every minute while the tab shows.
export function DataRequestsBadge() {
  const pageVisible = usePageVisible()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { data, isError } = useGetDataRequestsDueQuery(undefined, {
    pollingInterval: pageVisible ? DATA_REQUEST_COUNT_POLL_MS : 0,
  })

  // A count that never loaded is not "none due": say it could not be counted.
  if (!data && isError) {
    return (
      <span
        role="img"
        aria-label={t('privacy.requestsBadge.notCounted')}
        title={t('privacy.requestsBadge.notCounted')}
        className="ml-auto rounded-full bg-secondary px-1.5 py-0.5 text-xs font-semibold leading-none text-secondary-foreground"
      >
        {'?'}
      </span>
    )
  }
  const dueSoon = data?.dueSoon ?? 0
  const overdue = data?.overdue ?? 0
  if (dueSoon + overdue === 0 && !isError) return null
  // A refresh that failed after a good count keeps the count, with "?" and words saying it may be out of date.
  const stale = isError
  const label = stale
    ? t('privacy.requestsBadge.notRefreshed', { count: dueSoon + overdue })
    : [
    dueSoon > 0 ? t('privacy.requestsBadge.due', { count: dueSoon }) : null,
    overdue > 0 ? t('privacy.requestsBadge.overdue', { count: overdue }) : null,
  ]
        .filter(Boolean)
        .join('. ')
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={
        overdue > 0
          ? 'ml-auto rounded-full bg-destructive px-1.5 py-0.5 text-xs font-semibold leading-none text-destructive-foreground'
          : 'ml-auto rounded-full bg-secondary px-1.5 py-0.5 text-xs font-semibold leading-none text-secondary-foreground'
      }
    >
      {dueSoon + overdue}
      {overdue > 0 ? '!' : ''}
      {stale ? '?' : ''}
    </span>
  )
}
