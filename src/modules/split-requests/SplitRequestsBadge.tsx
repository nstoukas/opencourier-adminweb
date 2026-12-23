import { useEffect, useRef } from 'react'
// useTranslation gives t, which looks a key up in the reader's language.
import { useTranslation } from 'react-i18next'
import { useGetSplitRequestCountQuery } from '@/api/splitRequestApi'
import { playChatSound } from '@/modules/chat/chatSound'
import { NavBadge } from '@/components/layouts/NavBadge'

// A rider waits at the restaurant, paid by the minute, until someone answers: asked every 15 s.
export const SPLIT_COUNT_POLL_MS = 15_000

// Spec 0047 (AC-4, cross check 14): the sidebar's count of open split requests, like Reviews' count, and the
// chat's quiet sound when it goes up, so a rider flagging an order is not missed for ten minutes. One count
// for the whole co-op, never per rider (binding value 5).
export function SplitRequestsBadge() {
  const { t } = useTranslation()
  // Row 11 review: asked whether or not the tab is in front, or the sound never plays in exactly the case it
  // exists for (an admin on another tab). A hidden tab may slow this to once a minute, well inside the limit.
  const { data, isError } = useGetSplitRequestCountQuery(undefined, {
    pollingInterval: SPLIT_COUNT_POLL_MS,
  })
  const open = data?.open ?? 0
  // The count last seen, so the sound plays only when it rises (not on the first load).
  const lastSeen = useRef<number | null>(null)
  useEffect(() => {
    if (!data) return
    if (lastSeen.current !== null && data.open > lastSeen.current) playChatSound()
    lastSeen.current = data.open
  }, [data])

  if (!data && isError) {
    return (
      <NavBadge tone="unknown" label={t('splitRequests.badge.countFailed')}>
        {'?'}
      </NavBadge>
    )
  }
  if (open === 0) return null
  return (
    // Always with "!": a rider is standing at a restaurant until someone answers.
    <NavBadge tone="count" label={t('splitRequests.badge.waiting', { number: open })}>
      {open}
      {'!'}
    </NavBadge>
  )
}
