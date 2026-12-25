import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { AdmissionQueueStatus } from '@capacitylens/shared/account/types'
import { api, client, scopedRouteQuery } from '@/api/queryClient'
import type { ApiQueryScope } from '@/api/queryClient'
import { useQueryScope } from '@/api/useQueryScope'
import { toNextCursor } from '@/account/teamAccessTypes'
import type {
  AdmissionListQuery,
  AdmissionRequest,
  AdmissionRequestList,
} from '@/account/teamAccessTypes'
import { admissionListsQueryKey } from './useTeamDirectory'

/** Query options for one page of one admission request list. */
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
      async ({ signal }): Promise<AdmissionRequestList> => {
        const { data, metadata } = await client.request('api.admission_requests.index', {
          query,
          signal,
        })
        return {
          requests: data.map((item): AdmissionRequest => ({
            userId: String(item.userId),
            email: item.email,
            requestedAt: item.requestedAt,
            invitedRole: item.invitation?.role ?? null,
            approval: query.status,
          })),
          nextCursor: toNextCursor(metadata),
        }
      },
      { enabled, refetchOnWindowFocus: false, retry: false }
    ),
    placeholderData: (
      previous: AdmissionRequestList | undefined,
      previousQuery?: { queryKey: readonly unknown[] }
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

/** One admission request list: cursor page history and its own scoped read. */
export function useAdmissionList(status: AdmissionQueueStatus, search: string, enabled: boolean) {
  const scope = useQueryScope()
  const [pages, setPages] = useState<{ search: string; cursors: string[] }>({
    search,
    cursors: [],
  })
  if (pages.search !== search) setPages({ search, cursors: [] })
  const cursors = pages.search === search ? pages.cursors : []
  const cursor = cursors.at(-1)
  const read = useQuery(
    admissionListQueryOptions(
      scope,
      {
        ...(scope.companyId ? { companyId: scope.companyId } : {}),
        status,
        ...(search === '' ? {} : { search }),
        ...(cursor === undefined ? {} : { cursor }),
      },
      enabled
    )
  )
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
