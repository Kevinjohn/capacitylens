import { useState } from 'react'
import { useStore } from '@/store/useStore'
import { LIST_PAGE_SIZE, resolvePageCount } from './listPaginationModel'

/** A client-paged list shows its search field once it holds more rows than this. */
export const LIST_SEARCH_THRESHOLD = 10

/** One page of a client-paged list, with its search and page controls. */
export interface ClientPagedList<T> {
  /** The rows on the current page, in the order they were given. */
  rows: T[]
  /** How many rows match the search, across every page. */
  total: number
  /** The 1-based page shown, always within the matching rows' pages. */
  page: number
  setPage(page: number): void
  /** The search field's text as typed. */
  search: string
  /** Replaces the search text and returns to the first page. */
  setSearch(search: string): void
  /** Whether to show the search field: the list is long enough, or a search is active. */
  showSearch: boolean
}

/**
 * Filters rows already in their display order by a trimmed, case-insensitive substring of each
 * row's `searchText`, then slices the page shown. Search and page are local state that starts again
 * on the first page with no search when the caller remounts or the active company changes. A page
 * past the end, as after removing the last row on it, becomes the last page.
 */
export function useClientPagedList<T>(
  rows: readonly T[],
  searchText: (row: T) => string
): ClientPagedList<T> {
  const companyId = useStore((state) => state.activeCompanyId)
  const [view, setView] = useState({ companyId, search: '', page: 1 })
  // A list stays mounted across a company switch, so its search and page start again here.
  const current = view.companyId === companyId ? view : { companyId, search: '', page: 1 }
  if (current !== view) setView(current)
  const query = current.search.trim().toLocaleLowerCase()
  const matching =
    query === '' ? rows : rows.filter((row) => searchText(row).toLocaleLowerCase().includes(query))
  const page = Math.min(Math.max(1, current.page), resolvePageCount(matching.length))
  // Keep the clamped page, so rows added later do not move the list back to a page it left.
  if (page !== current.page) setView({ ...current, page })
  const start = (page - 1) * LIST_PAGE_SIZE
  return {
    rows: matching.slice(start, start + LIST_PAGE_SIZE),
    total: matching.length,
    page,
    setPage: (next) => setView((shown) => ({ ...shown, page: next })),
    search: current.search,
    setSearch: (next) => setView((shown) => ({ ...shown, search: next, page: 1 })),
    showSearch: rows.length > LIST_SEARCH_THRESHOLD || current.search !== '',
  }
}
