import { useEffect } from 'react'
import { useGetRetentionRunsQuery } from '@/api/retentionRunApi'
import { usePageVisible } from '@/hooks/usePageVisible'

// The jobs run once a night, so ten minutes is often enough to notice a change.
const RETENTION_POLL_MS = 10 * 60_000

// Spec 0078 (AC-12): the one request the Privacy page and its sidebar mark share (RTK Query sends it once for both).
// A custom hook: a function that calls other hooks, so both places ask in the same way.
// `alwaysFresh` asks on every opening, for the page an admin opens to check.
export function useRetentionRuns({ alwaysFresh = false } = {}) {
  const pageVisible = usePageVisible()
  const runs = useGetRetentionRunsQuery(undefined, {
    // 0 means no polling: not while the tab is in the background.
    pollingInterval: pageVisible ? RETENTION_POLL_MS : 0,
    refetchOnMountOrArgChange: alwaysFresh,
  })

  // The timer starts again from zero in a new frame and every time the tab comes back, so on its own an admin who
  // keeps switching tabs would never ask again. At both moments the age of the answer decides (review of slice 1, M1).
  const { fulfilledTimeStamp: answeredAt, refetch } = runs
  // `void` says on purpose that nothing waits for the answer here: the hook draws it when it comes.
  useEffect(() => {
    if (pageVisible && answeredAt && Date.now() - answeredAt >= RETENTION_POLL_MS) void refetch()
  }, [pageVisible, answeredAt, refetch])

  return runs
}
