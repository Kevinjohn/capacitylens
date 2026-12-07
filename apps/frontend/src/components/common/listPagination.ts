/** Rows per page on every paginated management list. */
export const LIST_PAGE_SIZE = 25

/** One entry in a compact page list: a page number, or a gap standing for the pages left out. */
export type PageItem = { kind: 'page'; page: number } | { kind: 'ellipsis'; key: 'start' | 'end' }

// Seven entries keep the footer one line wide: first, last, the current page with a neighbour on
// each side, and up to two gaps.
const MAX_PAGE_ITEMS = 7

const pageRange = (first: number, last: number): PageItem[] =>
  Array.from({ length: last - first + 1 }, (_, index) => ({ kind: 'page', page: first + index }))

/**
 * Builds the compact page list for a footer, such as `1 2 3 4 5 … 8` or `1 … 4 5 6 … 8`. Pure.
 * The first and last pages are always present; `currentPage` is clamped into range.
 */
export function buildPageItems(currentPage: number, pageCount: number): PageItem[] {
  const last = Math.max(1, pageCount)
  if (last <= MAX_PAGE_ITEMS) return pageRange(1, last)
  const current = Math.min(Math.max(1, currentPage), last)
  if (current <= 4) {
    return [...pageRange(1, 5), { kind: 'ellipsis', key: 'end' }, ...pageRange(last, last)]
  }
  if (current >= last - 3) {
    return [...pageRange(1, 1), { kind: 'ellipsis', key: 'start' }, ...pageRange(last - 4, last)]
  }
  return [
    ...pageRange(1, 1),
    { kind: 'ellipsis', key: 'start' },
    ...pageRange(current - 1, current + 1),
    { kind: 'ellipsis', key: 'end' },
    ...pageRange(last, last),
  ]
}

/** Returns how many pages `total` rows fill, and never fewer than one. Pure. */
export function resolvePageCount(total: number, pageSize = LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** Returns the 1-based positions of the first and last rows on `currentPage`. Pure. */
export function resolvePageRange(
  currentPage: number,
  total: number,
  pageSize = LIST_PAGE_SIZE
): { first: number; last: number } {
  const page = Math.min(Math.max(1, currentPage), resolvePageCount(total, pageSize))
  return {
    first: Math.min((page - 1) * pageSize + 1, total),
    last: Math.min(page * pageSize, total),
  }
}

/**
 * Builds one page of a client-paged list. A page past the end, such as after the last row of the
 * final page was removed, returns the last page that has rows. Pure.
 */
export function buildPagedRows<Row>(
  rows: readonly Row[],
  page: number,
  pageSize = LIST_PAGE_SIZE
): { rows: Row[]; currentPage: number; total: number } {
  const currentPage = Math.min(Math.max(1, page), resolvePageCount(rows.length, pageSize))
  const start = (currentPage - 1) * pageSize
  return { rows: rows.slice(start, start + pageSize), currentPage, total: rows.length }
}
