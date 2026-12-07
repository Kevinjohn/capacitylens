import { describe, expect, it } from 'vitest'
import { buildPageItems, buildPagedRows, resolvePageCount } from './listPagination'

const labels = (currentPage: number, pageCount: number) =>
  buildPageItems(currentPage, pageCount)
    .map((item) => (item.kind === 'page' ? String(item.page) : '…'))
    .join(' ')

describe('list pagination', () => {
  it('lists every page up to seven and compacts longer runs around the current page', () => {
    expect(labels(1, 1)).toBe('1')
    expect(labels(3, 7)).toBe('1 2 3 4 5 6 7')
    expect(labels(1, 8)).toBe('1 2 3 4 5 … 8')
    expect(labels(4, 8)).toBe('1 2 3 4 5 … 8')
    expect(labels(5, 10)).toBe('1 … 4 5 6 … 10')
    expect(labels(7, 10)).toBe('1 … 6 7 8 9 10')
    expect(labels(10, 10)).toBe('1 … 6 7 8 9 10')
    expect(labels(99, 10)).toBe('1 … 6 7 8 9 10')
  })

  it('counts at least one page and fills each with 25 rows', () => {
    expect(resolvePageCount(0)).toBe(1)
    expect(resolvePageCount(25)).toBe(1)
    expect(resolvePageCount(26)).toBe(2)
  })

  it('slices a client-paged list and returns the last page when the requested one emptied', () => {
    const rows = Array.from({ length: 51 }, (_, index) => index + 1)
    expect(buildPagedRows(rows, 2)).toMatchObject({ currentPage: 2, total: 51 })
    expect(buildPagedRows(rows, 3).rows).toEqual([51])

    // Removing row 51 leaves page 3 empty, so the list falls back to page 2.
    const afterRemoval = buildPagedRows(rows.slice(0, 50), 3)
    expect(afterRemoval.currentPage).toBe(2)
    expect(afterRemoval.rows).toHaveLength(25)
    expect(afterRemoval.rows[0]).toBe(26)
    expect(buildPagedRows([], 4)).toEqual({ rows: [], currentPage: 1, total: 0 })
  })
})
