import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { useGetWeatherSupplementQuery } from '@/api/weatherSupplementApi'
import { usePageVisible } from '@/hooks/usePageVisible'
import { selectAccessToken } from '@/modules/auth/slices/authSlice'

const ASK_EVERY_SECONDS = 60
// The longest wait a browser timer can hold, about 24 days; a longer one would fire at once.
const LONGEST_TIMER_MS = 2 ** 31 - 1

// Spec 0112 (AC-20): whether the harsh weather supplement is on, asked once a minute while the tab is in front. The line on
// every page and the Dispatch panel share this one question. `current` is null from the end time on, without waiting for the
// next answer.
export function useWeatherSupplement() {
  const signedIn = !!useSelector(selectAccessToken)
  const pageVisible = usePageVisible()
  const query = useGetWeatherSupplementQuery(undefined, {
    skip: !signedIn,
    pollingInterval: pageVisible ? ASK_EVERY_SECONDS * 1000 : 0,
    // Each page draws its own frame and starts the minute again, so on arrival an answer older than a minute is asked anew.
    refetchOnMountOrArgChange: ASK_EVERY_SECONDS,
  })
  const { refetch, isUninitialized } = query
  // Back from another tab: ask at once, not a minute later.
  const [wasVisible, setWasVisible] = useState(pageVisible)
  useEffect(() => {
    if (pageVisible === wasVisible) return
    setWasVisible(pageVisible)
    if (pageVisible && !isUninitialized) void refetch()
  }, [pageVisible, wasVisible, isUninitialized, refetch])

  const on = query.data?.current ?? null
  const endsAtMs = on?.endsAt ? new Date(on.endsAt).getTime() : null
  // Draws once more at the end time; the comparison below then says it is over.
  const [, redraw] = useState(0)
  useEffect(() => {
    if (endsAtMs === null) return
    const wait = endsAtMs - Date.now()
    if (wait <= 0) return
    const timer = setTimeout(() => redraw((n) => n + 1), Math.min(wait, LONGEST_TIMER_MS))
    return () => clearTimeout(timer)
  }, [endsAtMs])

  // At the end time itself it is already off (AC-3).
  const current = endsAtMs !== null && endsAtMs <= Date.now() ? null : on
  return { query, current, percentSetting: query.data?.percentSetting }
}
