import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useStore } from '@/store/useStore'
import { useClientPagedList } from './useClientPagedList'

interface Hero {
  id: string
  name: string
}

const makeHeroes = (count: number): Hero[] =>
  Array.from({ length: count }, (_, index) => ({ id: `h${index + 1}`, name: `Hero ${index + 1}` }))

const byName = (hero: Hero) => hero.name

function renderPagedList(initialRows: Hero[]) {
  return renderHook(({ rows }) => useClientPagedList(rows, byName), {
    initialProps: { rows: initialRows },
  })
}

describe('useClientPagedList', () => {
  it('slices 25 rows per page in the order given', () => {
    const { result } = renderPagedList(makeHeroes(30))
    expect(result.current.total).toBe(30)
    expect(result.current.page).toBe(1)
    expect(result.current.rows.map((hero) => hero.id)).toEqual(
      makeHeroes(25).map((hero) => hero.id)
    )

    act(() => result.current.setPage(2))
    expect(result.current.page).toBe(2)
    expect(result.current.rows.map((hero) => hero.id)).toEqual(['h26', 'h27', 'h28', 'h29', 'h30'])
  })

  it('filters by a trimmed, case-insensitive substring of the search text', () => {
    const rows = [
      { id: 'bruce', name: 'Bruce Wayne' },
      { id: 'diana', name: 'Diana Prince' },
      { id: 'damian', name: 'Damian Wayne' },
    ]
    const { result } = renderPagedList(rows)

    act(() => result.current.setSearch('  wAYNE '))
    expect(result.current.rows.map((hero) => hero.id)).toEqual(['bruce', 'damian'])
    expect(result.current.total).toBe(2)

    act(() => result.current.setSearch('Kent'))
    expect(result.current.rows).toEqual([])
    expect(result.current.total).toBe(0)

    act(() => result.current.setSearch('   '))
    expect(result.current.total).toBe(3)
  })

  it('returns to the first page when the search changes', () => {
    const { result } = renderPagedList(makeHeroes(60))
    act(() => result.current.setPage(3))
    expect(result.current.page).toBe(3)

    act(() => result.current.setSearch('Hero 1'))
    expect(result.current.page).toBe(1)
    expect(result.current.rows[0]?.id).toBe('h1')
  })

  it('moves to the last page when the rows on the page shown are removed', () => {
    const { result, rerender } = renderPagedList(makeHeroes(26))
    act(() => result.current.setPage(2))
    expect(result.current.rows.map((hero) => hero.id)).toEqual(['h26'])

    rerender({ rows: makeHeroes(25) })
    expect(result.current.page).toBe(1)
    expect(result.current.rows).toHaveLength(25)

    // The clamped page holds, so a row added later does not return the list to page 2.
    rerender({ rows: makeHeroes(26) })
    expect(result.current.page).toBe(1)
  })

  it('shows the search above ten rows and keeps it while a search is active', () => {
    const { result, rerender } = renderPagedList(makeHeroes(10))
    expect(result.current.showSearch).toBe(false)

    rerender({ rows: makeHeroes(11) })
    expect(result.current.showSearch).toBe(true)

    act(() => result.current.setSearch('Hero 1'))
    rerender({ rows: makeHeroes(10) })
    expect(result.current.showSearch).toBe(true)

    act(() => result.current.setSearch(''))
    expect(result.current.showSearch).toBe(false)
  })

  it('starts again on the first page with no search when the active company changes', () => {
    act(() => useStore.setState({ activeCompanyId: 'gotham' }))
    const { result } = renderPagedList(makeHeroes(60))
    act(() => result.current.setSearch('Hero'))
    act(() => result.current.setPage(2))
    expect(result.current.page).toBe(2)

    act(() => useStore.setState({ activeCompanyId: 'metropolis' }))
    expect(result.current.search).toBe('')
    expect(result.current.page).toBe(1)
    expect(result.current.total).toBe(60)
    act(() => useStore.setState({ activeCompanyId: null }))
  })
})
