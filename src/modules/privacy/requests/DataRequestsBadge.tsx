import { useTranslation } from 'react-i18next'
import { useGetDataRequestsDueQuery } from '@/api/dataRequestApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { NavBadge } from '@/components/layouts/NavBadge'

const DATA_REQUEST_COUNT_POLL_MS = 60_000

// Spec 0078 (AC-13): beside "Data requests" in the sidebar, how many open requests are due within 7 days or overdue.
// With "!" while any is overdue. Asked again every minute while the tab shows.
export function DataRequestsBadge() {
  const pageVisible = usePageVisible()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { data, isError } = useGetDataRequestsDueQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: pageVisible ? DATA_REQUEST_COUNT_POLL_MS : 0,
  })

  // A count that never loaded is not "none due": say it could not be counted.
  if (!data && isError) {
    return (
      <NavBadge tone="unknown" label={t('privacy.requestsBadge.notCounted')}>
        {'?'}
      </NavBadge>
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
    <NavBadge tone="count" label={label}>
      {dueSoon + overdue}
      {overdue > 0 ? '!' : ''}
      {stale ? '?' : ''}
    </NavBadge>
  )
}
