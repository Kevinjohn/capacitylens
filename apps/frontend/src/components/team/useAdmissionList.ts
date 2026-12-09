import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { AdmissionQueueStatus } from '@capacitylens/shared/account/types'
import { api, scopedRouteQuery } from '@/api/queryClient'
import type { ApiQueryScope } from '@/api/queryClient'
import { useQueryScope } from '@/api/useQueryScope'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { AdmissionListQuery, AdmissionRequestList } from '@/account/teamAccessApi'
import { admissionListsQueryKey, readOk } from './useTeamDirectory'

/**
 * Query options for one page of one admission request list. While another page or search loads,
 * the previous one stays on screen, but only within the same scope, so a different user, company
 * or view as never shows the previous scope's rows.
 */
export function admissionListQueryOptions(
  scope: ApiQueryScope,
  query: AdmissionListQuery,
  enabled: boolean
) {
  const listsKey = JSON.stringify(admissionListsQueryKey(scope))
  const sameScope = (key: readonly unknown[]) => JSON.stringify(key.slice(0, -1)) === listsKey
  return {
    ...scopedRouteQuery(
      api.api.admissionRequests.index.queryOptions({ query }),
      scope,
      ({ signal }): Promise<AdmissionRequestList> =>
        readOk(teamAccessApi.listAdmissionRequests(query, signal)),
      { enabled, refetchOnWindowFocus: false, retry: false }
    ),
    placeholderData: (
      previous: AdmissionRequestList | undefined,
      previousQuery?: { queryKey: readonly unknown[] }
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

/**
 * One admission request list: the cursors of the pages read after its first, held for the search
 * they belong to so a new search starts on the first page, and its own read.
 */
export function useAdmissionList(status: AdmissionQueueStatus, search: string, enabled: boolean) {
  const scope = useQueryScope()
  const [pages, setPages] = useState<{ search: string; cursors: string[] }>({
    search,
    cursors: [],
  })
  // A new search, including a return to an earlier one, starts again on the first page.
  if (pages.search !== search) setPages({ search, cursors: [] })
  const cursors = pages.search === search ? pages.cursors : []
  const cursor = cursors.at(-1)
  const read = useQuery(
    admissionListQueryOptions(
      scope,
      {
        status,
        ...(search === '' ? {} : { search }),
        ...(cursor === undefined ? {} : { cursor }),
      },
      enabled
    )
  )
  // A later page whose last requests were decided comes back empty; step back to the page before.
  const settled = read.isSuccess && !read.isPlaceholderData && !read.isFetching
  if (
    settled &&
    cursors.length > 0 &&
    read.data.requests.length === 0 &&
    read.data.nextCursor === null
  ) {
    setPages({ search, cursors: cursors.slice(0, -1) })
  }
  const nextCursor = read.isPlaceholderData ? null : (read.data?.nextCursor ?? null)
  return {
    status,
    read,
    requests: read.data?.requests ?? [],
    showingPreviousPage: read.isPlaceholderData,
    hasPrevious: cursors.length > 0,
    hasNext: nextCursor !== null,
    showPrevious: () => setPages({ search, cursors: cursors.slice(0, -1) }),
    showNext: () => {
      if (nextCursor !== null) setPages({ search, cursors: [...cursors, nextCursor] })
    },
  }
}

/** One admission request list's rows, page controls and read. */
export type AdmissionListState = ReturnType<typeof useAdmissionList>
