import { useRef } from 'react'
import type { ReactNode } from 'react'
import { m } from '@/i18n'
import { ListPagination } from './ListPagination'
import { ListResultsStatus } from './ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from './ListSearch'
import { LIST_PAGE_SIZE, resolvePageRange } from './listPaginationModel'
import type { ClientPagedList } from './useClientPagedList'

// Announces a search or a page change, and stays silent for a short list nobody is searching.
function describeResults(list: ClientPagedList<unknown>): string {
  const query = list.search.trim()
  if (query !== '' && list.total === 0) return m.list_search_no_matches({ query })
  if (query === '' && list.total <= LIST_PAGE_SIZE) return ''
  return m.pagination_showing_range({
    ...resolvePageRange(list.page, list.total),
    total: list.total,
  })
}

/**
 * Shows one client-paged list that has rows: its search field when shown, the page's rows, a
 * no-matches state with *Clear search* in place of the rows, and the page footer. The caller keeps
 * its own empty state for a list without rows.
 */
export function ClientPagedListContent<T>({
  list,
  name,
  children,
}: {
  list: ClientPagedList<T>
  /** The list's visible heading, which names its search field and page navigation. */
  name: string
  children(rows: T[]): ReactNode
}) {
  const searchRef = useRef<HTMLInputElement>(null)
  const query = list.search.trim()
  return (
    <div className="flex flex-col gap-3">
      {list.showSearch && (
        <ListSearchInput
          value={list.search}
          onValueChange={list.setSearch}
          label={m.list_search_label({ list: name })}
          placeholder={m.list_search_placeholder()}
          inputRef={searchRef}
        />
      )}
      <ListResultsStatus>{describeResults(list)}</ListResultsStatus>
      {query !== '' && list.total === 0 ? (
        <ListSearchNoMatches
          onClear={() => {
            list.setSearch('')
            searchRef.current?.focus()
          }}
        >
          {m.list_search_no_matches({ query })}
        </ListSearchNoMatches>
      ) : (
        <>
          {children(list.rows)}
          <ListPagination
            currentPage={list.page}
            total={list.total}
            onPageChange={list.setPage}
            label={m.list_pages_label({ list: name })}
          />
        </>
      )}
    </div>
  )
}
