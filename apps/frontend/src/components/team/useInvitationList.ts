import { useCallback, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, buildScopeQueryKey, scopedRouteQuery } from '@/api/queryClient'
import type { ApiQueryScope } from '@/api/queryClient'
import { useQueryScope } from '@/api/useQueryScope'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { InvitationList, InvitationListQuery } from '@/account/teamAccessApi'
import { useListSearch } from '@/components/common/useListSearch'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { TeamReadError, describeTeamReadFailure } from './useTeamDirectory'

/** The key every open invitations read of a scope starts with, for invalidation. */
export function invitationListsQueryKey(scope: ApiQueryScope) {
  return buildScopeQueryKey(scope, api.api.invitations.index.pathKey())
}

/**
 * Query options for one page of the open invitations. While another page or search loads, the
 * previous one stays on screen, but only within the same scope and company, so a different user,
 * company or view as never shows the previous scope's rows.
 */
export function invitationListQueryOptions(
  scope: ApiQueryScope,
  companyId: string | null,
  query: InvitationListQuery,
  enabled: boolean
) {
  const listsKey = JSON.stringify(invitationListsQueryKey(scope))
  const sameScope = (key: readonly unknown[]) => JSON.stringify(key.slice(0, -1)) === listsKey
  return {
    ...scopedRouteQuery(
      api.api.invitations.index.queryOptions({ params: { companyId: companyId ?? '' }, query }),
      scope,
      async ({ signal }): Promise<InvitationList> => {
        const result = await teamAccessApi.listInvitations(companyId ?? '', query, signal)
        if (result.kind !== 'ok') throw new TeamReadError(result)
        return result.value
      },
      { enabled, refetchOnWindowFocus: false, retry: false }
    ),
    placeholderData: (
      previous: InvitationList | undefined,
      previousQuery?: { queryKey: readonly unknown[] }
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

/**
 * The open invitations list: its page and search, held here so a new scope (the caller is keyed by
 * user, company and view-as generation) starts on the first page with no search, and its own read.
 */
export function useInvitationList({
  companyId,
  enabled,
}: {
  companyId: string | null
  enabled: boolean
}) {
  const scope = useQueryScope()
  const { userId, masqueradeGeneration } = scope
  const queryClient = useQueryClient()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const [query, setQuery] = useState<InvitationListQuery>({ page: 1, search: '' })
  // A new search always starts on the list's first page.
  const commitSearch = useCallback((search: string) => setQuery({ page: 1, search }), [])
  const search = useListSearch({ committed: query.search, commit: commitSearch })
  const setPage = useCallback(
    (page: number) =>
      setQuery((current) => (current.page === page ? current : { ...current, page })),
    []
  )
  const read = useQuery(
    invitationListQueryOptions(
      scope,
      companyId,
      query,
      enabled && companyId !== null && !masqueradeActive
    )
  )
  // The server answers a page past the end, such as after the last invitation on it was revoked,
  // with the list's last page; follow it so Previous and Next start from the page shown.
  const servedPage =
    read.isSuccess && !read.isPlaceholderData && !read.isFetching
      ? read.data.page.currentPage
      : null
  if (servedPage !== null && servedPage !== query.page) setQuery({ ...query, page: servedPage })
  const listsKey = useMemo(
    () => invitationListsQueryKey({ userId, companyId: scope.companyId, masqueradeGeneration }),
    [userId, scope.companyId, masqueradeGeneration]
  )
  /** Reads every page and search of the open invitations again, after a change to them. */
  const reload = useCallback(
    () => queryClient.invalidateQueries({ queryKey: listsKey }),
    [queryClient, listsKey]
  )
  return {
    query,
    searchInput: search.input,
    setSearchInput: search.setInput,
    clearSearch: search.clear,
    setPage,
    data: read.data,
    showingPreviousPage: read.isPlaceholderData,
    error: read.isError
      ? describeTeamReadFailure(read.error, (code) => m.settings_invites_err_load({ status: code }))
      : null,
    reload,
  }
}

/** The open invitations' page, search, rows and controls. */
export type InvitationListState = ReturnType<typeof useInvitationList>
