import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { MEMBERSHIP_STATUSES } from '@capacitylens/shared/account/types'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import { DEFAULT_TEAM_MEMBER_QUERY } from '@/account/teamReadQuery'
import type { MemberListQuery, TeamMemberQuery } from '@/account/teamAccessApi'
import { useListSearch } from '@/components/common/useListSearch'

/** One member list's page and search, and the controls that change them. */
export interface MemberListControls {
  query: MemberListQuery
  searchInput: string
  setSearchInput(value: string): void
  clearSearch(): void
  setPage(page: number): void
}

/** The page and search of each member list the Team & access read asks for, and their controls. */
export interface TeamMemberQueryControls {
  query: TeamMemberQuery
  lists: Readonly<Record<MembershipStatus, MemberListControls>>
  /** The list whose page or search changed last, which the results announcement describes. */
  changedList: MembershipStatus
  /** Returns every member list to its first page with no search. */
  showAll(): void
}

/** Carries the shared member pages and searches below `TeamMemberQueryProvider`. */
export const TeamMemberQueryContext = createContext<TeamMemberQueryControls | null>(null)

interface MemberQueryState {
  query: TeamMemberQuery
  changedList: MembershipStatus
}

const DEFAULT_MEMBER_QUERY_STATE: MemberQueryState = {
  query: DEFAULT_TEAM_MEMBER_QUERY,
  changedList: 'active',
}

function useMemberListState(
  status: MembershipStatus,
  query: TeamMemberQuery,
  setState: Dispatch<SetStateAction<MemberQueryState>>
): MemberListControls {
  const listQuery = query[status]
  // A new search always starts on the list's first page.
  const commitSearch = useCallback(
    (search: string) =>
      setState((current) => ({
        query: { ...current.query, [status]: { search, page: 1 } },
        changedList: status,
      })),
    [status, setState]
  )
  const search = useListSearch({ committed: listQuery.search, commit: commitSearch })
  const setPage = useCallback(
    (page: number) =>
      setState((current) =>
        current.query[status].page === page
          ? current
          : {
              query: { ...current.query, [status]: { ...current.query[status], page } },
              changedList: status,
            }
      ),
    [status, setState]
  )
  return useMemo(
    () => ({
      query: listQuery,
      searchInput: search.input,
      setSearchInput: search.setInput,
      clearSearch: search.clear,
      setPage,
    }),
    [listQuery, search.input, search.setInput, search.clear, setPage]
  )
}

/** Creates member list state that starts every list on its first page with no search. */
export function useMemberQueryState(): TeamMemberQueryControls {
  const [{ query, changedList }, setState] = useState(DEFAULT_MEMBER_QUERY_STATE)
  const active = useMemberListState('active', query, setState)
  const suspended = useMemberListState('suspended', query, setState)
  const clearActive = active.clearSearch
  const clearSuspended = suspended.clearSearch
  const showAll = useCallback(() => {
    clearActive()
    clearSuspended()
    setState(DEFAULT_MEMBER_QUERY_STATE)
  }, [clearActive, clearSuspended])
  return useMemo(
    () => ({ query, lists: { active, suspended }, changedList, showAll }),
    [query, active, suspended, changedList, showAll]
  )
}

/** Returns the member pages and searches the shared Team & access read uses now. */
export function useTeamMemberQuery(): TeamMemberQuery {
  return useContext(TeamMemberQueryContext)?.query ?? DEFAULT_TEAM_MEMBER_QUERY
}

/**
 * Returns the member list controls of the enclosing `TeamMemberQueryProvider`.
 *
 * @throws `Error` when no provider is mounted above the caller.
 */
export function useTeamMemberQueryControls(): TeamMemberQueryControls {
  const controls = useContext(TeamMemberQueryContext)
  if (!controls) throw new Error('Member page controls need a TeamMemberQueryProvider.')
  return controls
}

/** Whether `query` asks for anything other than the first page of every member list. */
export function isDefaultMemberQuery(query: TeamMemberQuery): boolean {
  return MEMBERSHIP_STATUSES.every(
    (status) =>
      query[status].search === DEFAULT_TEAM_MEMBER_QUERY[status].search &&
      query[status].page === DEFAULT_TEAM_MEMBER_QUERY[status].page
  )
}
