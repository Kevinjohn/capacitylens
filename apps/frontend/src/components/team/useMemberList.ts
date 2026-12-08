import { useCallback, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import { useQueryScope } from '@/api/useQueryScope'
import { useListSearch } from '@/components/common/useListSearch'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { describeTeamReadFailure, memberListQueryOptions } from './useTeamDirectory'

/**
 * One member list: its page and search, held here so a new scope (the caller is keyed by user,
 * company and view-as generation) starts on the first page with no search, and its own read.
 * `onQueryChange` runs when the page or the sent search changes.
 */
export function useMemberList(
  status: MembershipStatus,
  {
    companyId,
    enabled,
    onQueryChange,
  }: { companyId: string | null; enabled: boolean; onQueryChange(status: MembershipStatus): void }
) {
  const scope = useQueryScope()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const [query, setQuery] = useState({ page: 1, search: '' })
  // A new search always starts on the list's first page.
  const commitSearch = useCallback(
    (search: string) => {
      setQuery({ page: 1, search })
      onQueryChange(status)
    },
    [status, onQueryChange]
  )
  const search = useListSearch({ committed: query.search, commit: commitSearch })
  const setPage = useCallback(
    (page: number) => {
      setQuery((current) => (current.page === page ? current : { ...current, page }))
      onQueryChange(status)
    },
    [status, onQueryChange]
  )
  const read = useQuery(
    memberListQueryOptions(
      scope,
      companyId,
      { status, ...query },
      enabled && companyId !== null && !masqueradeActive
    )
  )
  // The server answers a page past the end, such as after the last member on it was suspended,
  // with the list's last page; follow it so Previous and Next start from the page shown.
  const servedPage =
    read.isSuccess && !read.isPlaceholderData && !read.isFetching
      ? read.data.page.currentPage
      : null
  if (servedPage !== null && servedPage !== query.page) setQuery({ ...query, page: servedPage })
  return {
    status,
    query,
    searchInput: search.input,
    setSearchInput: search.setInput,
    clearSearch: search.clear,
    setPage,
    data: read.data,
    showingPreviousPage: read.isPlaceholderData,
    error: read.isError
      ? describeTeamReadFailure(read.error, (code) => m.settings_members_err_load({ status: code }))
      : null,
  }
}

/** One member list's page, search, rows and controls. */
export type MemberListState = ReturnType<typeof useMemberList>
