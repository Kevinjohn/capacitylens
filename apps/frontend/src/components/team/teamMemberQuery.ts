import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { DEFAULT_TEAM_MEMBER_QUERY } from '@/account/teamReadQuery'
import type { TeamMemberQuery } from '@/account/teamAccessApi'
import { useListSearch } from '@/components/common/useListSearch'

/** The member page and search the Team & access read asks for, and the controls that change it. */
export interface TeamMemberQueryControls {
  query: TeamMemberQuery
  searchInput: string
  setSearchInput(value: string): void
  clearSearch(): void
  /** Returns to the first page of every member with no search. */
  showAll(): void
  setActivePage(page: number): void
  setInactivePage(page: number): void
}

/** Carries the shared member page and search below `TeamMemberQueryProvider`. */
export const TeamMemberQueryContext = createContext<TeamMemberQueryControls | null>(null)

/** Creates member page and search state that starts on the first page with no search. */
export function useMemberQueryState(): TeamMemberQueryControls {
  const [query, setQuery] = useState<TeamMemberQuery>(DEFAULT_TEAM_MEMBER_QUERY)
  // A new search always starts on the first page of each section.
  const commitSearch = useCallback(
    (search: string) => setQuery({ ...DEFAULT_TEAM_MEMBER_QUERY, search }),
    []
  )
  const search = useListSearch({ committed: query.search, commit: commitSearch })
  const setActivePage = useCallback(
    (activePage: number) =>
      setQuery((current) =>
        current.activePage === activePage ? current : { ...current, activePage }
      ),
    []
  )
  const setInactivePage = useCallback(
    (inactivePage: number) =>
      setQuery((current) =>
        current.inactivePage === inactivePage ? current : { ...current, inactivePage }
      ),
    []
  )
  const { clear } = search
  const showAll = useCallback(() => {
    clear()
    setQuery(DEFAULT_TEAM_MEMBER_QUERY)
  }, [clear])
  return useMemo(
    () => ({
      query,
      searchInput: search.input,
      setSearchInput: search.setInput,
      clearSearch: clear,
      showAll,
      setActivePage,
      setInactivePage,
    }),
    [query, search.input, search.setInput, clear, showAll, setActivePage, setInactivePage]
  )
}

/** Returns the member page and search the shared Team & access read uses now. */
export function useTeamMemberQuery(): TeamMemberQuery {
  return useContext(TeamMemberQueryContext)?.query ?? DEFAULT_TEAM_MEMBER_QUERY
}

/**
 * Returns the member page and search controls of the enclosing `TeamMemberQueryProvider`.
 *
 * @throws `Error` when no provider is mounted above the caller.
 */
export function useTeamMemberQueryControls(): TeamMemberQueryControls {
  const controls = useContext(TeamMemberQueryContext)
  if (!controls) throw new Error('Member page controls need a TeamMemberQueryProvider.')
  return controls
}

/** Whether `query` asks for anything other than the first page of every member. */
export function isDefaultMemberQuery(query: TeamMemberQuery): boolean {
  return (
    query.search === DEFAULT_TEAM_MEMBER_QUERY.search &&
    query.activePage === DEFAULT_TEAM_MEMBER_QUERY.activePage &&
    query.inactivePage === DEFAULT_TEAM_MEMBER_QUERY.inactivePage
  )
}
