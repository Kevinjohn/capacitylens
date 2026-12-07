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
  return useMemo(
    () => ({
      query,
      searchInput: search.input,
      setSearchInput: search.setInput,
      clearSearch: search.clear,
      setActivePage,
      setInactivePage,
    }),
    [query, search.input, search.setInput, search.clear, setActivePage, setInactivePage]
  )
}

/** Returns the member page and search the shared Team & access read uses now. */
export function useTeamMemberQuery(): TeamMemberQuery {
  return useContext(TeamMemberQueryContext)?.query ?? DEFAULT_TEAM_MEMBER_QUERY
}

/**
 * Returns the member page and search controls: the provider's when one is mounted, otherwise
 * state local to the caller, so the directory still pages when rendered on its own.
 */
export function useTeamMemberQueryControls(): TeamMemberQueryControls {
  const shared = useContext(TeamMemberQueryContext)
  const local = useMemberQueryState()
  return shared ?? local
}
