import { useCallback, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, buildScopeQueryKey, client, scopedRouteQuery } from '@/api/queryClient'
import type { ApiQueryScope } from '@/api/queryClient'
import { useQueryScope } from '@/api/useQueryScope'
import { toListPage, toTeamInvitation } from '@/account/teamAccessTypes'
import type { InvitationList, InvitationListQuery } from '@/account/teamAccessTypes'
import { useListSearch } from '@/components/common/useListSearch'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { describeTeamReadFailure } from './useTeamDirectory'

/** The key every open invitations read of a scope starts with, for invalidation. */
export function invitationListsQueryKey(scope: ApiQueryScope) {
  return buildScopeQueryKey(scope, api.api.invitations.index.pathKey())
}

/** Query options for one page of the open invitations. */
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
        const { data, metadata } = await client.request('api.invitations.index', {
          params: { companyId: companyId ?? '' },
          query: { page: query.page, ...(query.search === '' ? {} : { search: query.search }) },
          signal,
        })
        return { invitations: data.flatMap(toTeamInvitation), page: toListPage(metadata) }
      },
      { enabled, refetchOnWindowFocus: false, retry: false }
    ),
    placeholderData: (
      previous: InvitationList | undefined,
      previousQuery?: { queryKey: readonly unknown[] }
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

/** The open invitations list: its page, search, rows and invalidation helper. */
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
  const servedPage =
    read.isSuccess && !read.isPlaceholderData && !read.isFetching
      ? read.data.page.currentPage
      : null
  if (servedPage !== null && servedPage !== query.page) setQuery({ ...query, page: servedPage })
  const listsKey = useMemo(
    () => invitationListsQueryKey({ userId, companyId: scope.companyId, masqueradeGeneration }),
    [userId, scope.companyId, masqueradeGeneration]
  )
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
