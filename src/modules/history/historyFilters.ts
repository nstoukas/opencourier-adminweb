import type { ParsedUrlQuery } from 'querystring'
import { isDay } from '@/modules/time-worked/timeWorkedFormat'

// Spec 0107 (AC-10): the History page's filters, as the address holds them. All optional.
export type HistoryFilters = {
  adminUserId?: string
  // Athens days, YYYY-MM-DD, both included.
  from?: string
  to?: string
}

// `?from=a&from=b` arrives as a list; the first one counts. An empty value is no filter.
function one(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value) || undefined
}

export function filtersFromQuery(query: ParsedUrlQuery): HistoryFilters {
  return { adminUserId: one(query.adminUserId), from: one(query.from), to: one(query.to) }
}

// The translation key of what is wrong with the days, or null. Said here, so the server is not asked for a refusal.
export function dayProblem({ from, to }: HistoryFilters): string | null {
  if ((from && !isDay(from)) || (to && !isDay(to))) return 'history.badDay'
  // Days written this way compare in order as plain text.
  if (from && to && from > to) return 'history.badOrder'
  return null
}
