import { useEffect, useState } from 'react'

// How long after the last key a search is sent, so typing a word sends one request, not one per letter.
export const SEARCH_DELAY_MS = 300

// Rows on one page of the couriers, deliveries, restaurants and closed SOS lists.
export const DEFAULT_PAGE_SIZE = 10

// The search box's text, and `search`: the same text trimmed, a moment after the last key, or undefined when empty.
export function useListSearch() {
  const [text, setText] = useState('')
  const [search, setSearch] = useState<string | undefined>(undefined)
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim() || undefined), SEARCH_DELAY_MS)
    // Runs before the next letter's effect, so only the last letter's timer ever ends.
    return () => clearTimeout(timer)
  }, [text])
  const clear = () => {
    setText('')
    // At once: a clear is one act, with nothing more to wait for.
    setSearch(undefined)
  }
  return { text, setText, search, clear }
}

export type ListPage = { page: number; setPage: (page: number) => void; perPage: number; filters: string }

// The open page of a list. `filters` is every filter in one text: when it changes the list is another one, so page 1.
// State set while drawing makes React draw again at once with the new value, before anything is asked with the old
// page. An effect would come one draw, and one request, too late.
export function useListPage(filters: string, perPage: number): ListPage {
  const [state, setState] = useState({ filters, page: 1 })
  if (state.filters !== filters) setState({ filters, page: 1 })
  return {
    page: state.filters === filters ? state.page : 1,
    setPage: (page) => setState({ filters, page }),
    perPage,
    filters,
  }
}

export type ListPagerState = ListPage & {
  // Undefined until the first answer for these filters.
  total: number | undefined
  pageCount: number
}

// The pager's numbers. `answered` is the total in the answer on show, undefined while a page loads: then the last
// total of the same filters stands, so the pager (and the keyboard's place in it) stays.
export function useListPager(list: ListPage, answered: number | undefined): ListPagerState {
  const [known, setKnown] = useState<{ filters: string; total: number } | null>(null)
  if (answered !== undefined && (known?.filters !== list.filters || known.total !== answered)) {
    setKnown({ filters: list.filters, total: answered })
  }
  const total = answered ?? (known?.filters === list.filters ? known.total : undefined)
  const pageCount = Math.max(1, Math.ceil((total ?? 0) / list.perPage))
  // The list got shorter than the open page: go to the last one, in the same draw, so "none" never shows in between.
  if (answered !== undefined && list.page > pageCount) list.setPage(pageCount)
  return { ...list, total, pageCount }
}
