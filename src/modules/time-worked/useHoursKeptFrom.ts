import { useGetInstanceConfigQuery } from '@/api/configApi'
import { firstKeptDay } from './timeWorkedFormat'

// Spec 0078 (AC-9): the first day whose hours are surely still kept, from the co-op's "Work records kept for" setting.
// Undefined while the settings load, or from a server without this setting; then only the server refuses.
export function useHoursKeptFrom(): string | undefined {
  const { data } = useGetInstanceConfigQuery({})
  return data?.recordsRetentionYears ? firstKeptDay(data.recordsRetentionYears) : undefined
}
