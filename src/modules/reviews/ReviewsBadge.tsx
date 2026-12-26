import { useTranslation } from 'react-i18next'
import { useGetReviewRequestCountQuery } from '@/api/reviewRequestApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { NavBadge } from '@/components/layouts/NavBadge'

export const REVIEW_COUNT_POLL_MS = 30_000

// Spec 0038 (AC-5): the sidebar's count of open review requests, with "!" while any is overdue. One count
// for the whole co-op, never per rider (binding value 5). Asked again every 30 s while the tab is visible.
export function ReviewsBadge() {
  const pageVisible = usePageVisible()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { data, isError } = useGetReviewRequestCountQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: pageVisible ? REVIEW_COUNT_POLL_MS : 0,
  })
  const open = data?.open ?? 0
  const overdue = data?.overdue ?? 0

  // A count that never loaded is not "none open": say it could not be counted.
  if (!data && isError) {
    return (
      <NavBadge tone="unknown" label={t('reviews.badge.notCounted')}>
        {'?'}
      </NavBadge>
    )
  }
  if (open === 0) return null
  return (
    // An overdue count shows "!" as well, and the label says it in words.
    <NavBadge
      tone="count"
      label={overdue > 0 ? t('reviews.badge.openOverdue', { open, overdue }) : t('reviews.badge.open', { open })}
    >
      {open}
      {overdue > 0 ? '!' : ''}
    </NavBadge>
  )
}
