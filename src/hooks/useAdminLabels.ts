import { useMemo } from 'react'
import { useGetAdminLabelsQuery } from '@/api/adminLabelsApi'

/**
 * Row 255: names the admins behind user ids a record keeps, by their label (email, else username: the spec 0036
 * rule the other admin records use). A custom hook: a function starting with `use` that calls other hooks.
 * Returns a lookup that gives the label, or null while it loads, when the backend does not know the id, or when
 * the id is empty: the caller then keeps its own fallback (the short id it showed before).
 */
export function useAdminLabels(ids: (string | null | undefined)[]): (id: string | null | undefined) => string | null {
  // Each id once, sorted, so the same ids in another order share one request.
  // Array.from turns the Set back into a list (this build's target cannot spread a Set).
  const idsKey = Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id !== '')))
    .sort()
    .join(',')
  // `skip` sends no request while there is no id to ask about.
  const { data } = useGetAdminLabelsQuery(idsKey, { skip: idsKey === '' })
  // useMemo keeps the same Map until a new answer arrives.
  const byId = useMemo(() => new Map((data ?? []).map((admin) => [admin.id, admin.label])), [data])
  return (id) => (id ? byId.get(id) ?? null : null)
}
