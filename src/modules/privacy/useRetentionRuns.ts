import { useGetRetentionRunsQuery } from '@/api/retentionRunApi'
import { usePageVisible } from '@/hooks/usePageVisible'

// The jobs run once a night, so ten minutes is often enough to notice a change.
const RETENTION_POLL_MS = 10 * 60_000

// Spec 0078 (AC-12): the one request the Privacy page and its sidebar mark share (RTK Query sends it once for both).
// A custom hook: a function that calls other hooks, so both places ask in the same way.
export function useRetentionRuns() {
  const pageVisible = usePageVisible()
  // 0 means no polling: not while the tab is in the background.
  return useGetRetentionRunsQuery(undefined, { pollingInterval: pageVisible ? RETENTION_POLL_MS : 0 })
}
