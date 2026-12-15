import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { TuyauNetworkError } from '@tuyau/core/client'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { toListPage } from '@/account/teamAccessTypes'
import type { MemberList, MemberListQuery, TeamSnapshot } from '@/account/teamAccessTypes'
import type { FieldError } from '@/hooks/useFieldError'
import { api, buildScopeQueryKey, client, scopedRouteQuery } from '@/api/queryClient'
import type { ApiQueryScope } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { useQueryScope } from '@/api/useQueryScope'
import { useStore } from '@/store/useStore'

interface TeamDirectoryOptions {
  enabled: boolean
  activeCompanyId: string | null
  fail: FieldError['fail']
  clear?: FieldError['clear']
  /** The message the error slot shows now, so read recovery clears only its own notice. */
  error?: FieldError['error']
}

type DirectorySnapshot = Pick<
  TeamSnapshot,
  'viewerRole' | 'linkedResourceIds' | 'signInTrackingEnabled' | 'resourceCandidates'
>

type DirectoryState =
  | { kind: 'hidden'; companyId: string | null }
  | { kind: 'loading'; companyId: string | null }
  | { kind: 'ready'; companyId: string; snapshot: DirectorySnapshot }
  | {
      kind: 'error'
      companyId: string
      content: { kind: 'authorized'; snapshot: DirectorySnapshot } | { kind: 'unavailable' }
    }

const TERMINAL_CONFLICT_CODES = new Set<string>([
  'E_INVITATION_USED',
  'E_CONFLICT',
  'E_AUTHORIZATION_CHANGED',
  'E_IDEMPOTENCY_CONFLICT',
  'E_ACCESS_CONTROL_ALREADY_MEMBER',
  'E_ACCESS_CONTROL_CONFLICT',
  'E_MASQUERADE_CONTEXT_CHANGED',
])

/** Unwraps Tuyau network errors to their underlying fetch cause. */
export function unwrapTeamError(error: unknown): unknown {
  return error instanceof TuyauNetworkError ? error.cause : error
}

/** Whether a team mutation failure leaves commitment unknown and should trigger a reload. */
export function isUnknownTeamMutationError(
  error: unknown,
  options?: { conflictUnknown?: boolean }
): boolean {
  const failure = readApiFailure(error)
  if (!failure) return true
  if (failure.status === 408) return true
  if (failure.status >= 500) return failure.code !== 'E_MAIL_UNAVAILABLE'
  if (failure.status === 409) {
    if (options?.conflictUnknown) return failure.code !== 'E_MASQUERADE_CONTEXT_CHANGED'
    return failure.code === undefined || !TERMINAL_CONFLICT_CODES.has(failure.code)
  }
  return false
}

/** The message for a failed team or list read; `fallback` words a status with no message. */
export function describeTeamReadFailure(
  error: unknown,
  fallback: (status: number) => string
): string {
  const failure = readApiFailure(error)
  if (!failure) {
    return m.settings_err_server({ error: resolveErrorMessage(unwrapTeamError(error)) })
  }
  return failure.message ?? fallback(failure.status)
}

/** The one team query key for a scope and company; every Team & access reader shares it. */
export function teamQueryKey(scope: ApiQueryScope, companyId: string | null) {
  return buildScopeQueryKey(
    scope,
    api.api.team.show.queryKey({ params: { companyId: companyId ?? '' } })
  )
}

/** Shared query options for the combined Team & access read, scoped to the active identity. */
export function teamQueryOptions(scope: ApiQueryScope, companyId: string | null, enabled: boolean) {
  return scopedRouteQuery(
    api.api.team.show.queryOptions({ params: { companyId: companyId ?? '' } }),
    scope,
    async ({ signal }): Promise<TeamSnapshot> => {
      const { data } = await client.request('api.team.show', {
        params: { companyId: companyId ?? '' },
        signal,
      })
      return {
        viewerRole: data.viewerRole,
        linkedResourceIds: data.linkedResourceIds,
        ownershipCandidates: data.ownershipCandidates,
        signInTrackingEnabled: data.signInTrackingEnabled,
        resourceCandidates: data.resourceCandidates,
      }
    },
    {
      enabled,
      refetchOnWindowFocus: false,
      retry: false,
    }
  )
}

/** The key every member list read of a scope starts with, for invalidation. */
export function memberListsQueryKey(scope: ApiQueryScope) {
  return buildScopeQueryKey(scope, api.api.members.index.pathKey())
}

/** The key every admission request list read of a scope starts with, for invalidation. */
export function admissionListsQueryKey(scope: ApiQueryScope) {
  return buildScopeQueryKey(scope, api.api.admissionRequests.index.pathKey())
}

/**
 * Query options for one page of one member list. Keeps the previous page visible within the same
 * scope while the next page or search loads.
 */
export function memberListQueryOptions(
  scope: ApiQueryScope,
  companyId: string | null,
  query: MemberListQuery,
  enabled: boolean
) {
  const listsKey = JSON.stringify(memberListsQueryKey(scope))
  const sameScope = (key: readonly unknown[]) => JSON.stringify(key.slice(0, -1)) === listsKey
  return {
    ...scopedRouteQuery(
      api.api.members.index.queryOptions({ params: { companyId: companyId ?? '' }, query }),
      scope,
      async ({ signal }): Promise<MemberList> => {
        const { data, metadata } = await client.request('api.members.index', {
          params: { companyId: companyId ?? '' },
          query: {
            status: query.status,
            page: query.page,
            ...(query.search === '' ? {} : { search: query.search }),
          },
          signal,
        })
        return { members: data, page: toListPage(metadata) }
      },
      { enabled, refetchOnWindowFocus: false, retry: false }
    ),
    placeholderData: (
      previous: MemberList | undefined,
      previousQuery?: { queryKey: readonly unknown[] }
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

const isAccessRefusal = (error: unknown): boolean => readApiFailure(error)?.status === 403

function deriveDirectory(
  companyId: string | null,
  team: { data: TeamSnapshot | undefined; error: unknown }
): DirectoryState {
  if (companyId === null) return { kind: 'loading', companyId }
  const snapshot = team.data
    ? {
        viewerRole: team.data.viewerRole,
        linkedResourceIds: team.data.linkedResourceIds,
        signInTrackingEnabled: team.data.signInTrackingEnabled,
        resourceCandidates: team.data.resourceCandidates,
      }
    : null
  if (team.error) {
    if (isAccessRefusal(team.error)) {
      return snapshot
        ? { kind: 'error', companyId, content: { kind: 'unavailable' } }
        : { kind: 'hidden', companyId }
    }
    return {
      kind: 'error',
      companyId,
      content: snapshot ? { kind: 'authorized', snapshot } : { kind: 'unavailable' },
    }
  }
  return snapshot ? { kind: 'ready', companyId, snapshot } : { kind: 'loading', companyId }
}

/** Owns the company-wide team read, failure notices, and query invalidation. */
export function useTeamDirectory(options: TeamDirectoryOptions) {
  const { activeCompanyId, fail, clear, error: shownError } = options
  const queryClient = useQueryClient()
  const scope = useQueryScope()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const { userId, masqueradeGeneration } = scope

  const queryScope = useMemo(
    () => ({ userId, companyId: activeCompanyId, masqueradeGeneration }),
    [userId, activeCompanyId, masqueradeGeneration]
  )
  const teamKey = useMemo(
    () => teamQueryKey(queryScope, activeCompanyId),
    [queryScope, activeCompanyId]
  )
  const listsKey = useMemo(() => memberListsQueryKey(queryScope), [queryScope])
  const admissionKey = useMemo(() => admissionListsQueryKey(queryScope), [queryScope])

  const teamQuery = useQuery<TeamSnapshot>(
    teamQueryOptions(
      queryScope,
      activeCompanyId,
      options.enabled && !masqueradeActive && !!activeCompanyId
    )
  )

  const hadDirectory = teamQuery.data !== undefined
  const readNoticeRef = useRef<string | null>(null)
  const shownErrorRef = useRef(shownError)
  const suppressedErrorAtRef = useRef(0)
  useEffect(() => {
    shownErrorRef.current = shownError
  }, [shownError])
  useEffect(() => {
    const error = teamQuery.error
    if (!error) {
      if (readNoticeRef.current !== null && teamQuery.status === 'success') {
        if (shownErrorRef.current === readNoticeRef.current) clear?.()
        readNoticeRef.current = null
      }
      return
    }
    if (isAccessRefusal(error) && !hadDirectory) return
    if (teamQuery.errorUpdatedAt === suppressedErrorAtRef.current) return
    const notice = isAccessRefusal(error)
      ? m.settings_members_err_access_changed()
      : describeTeamReadFailure(error, (status) => m.settings_members_err_load({ status }))
    readNoticeRef.current = notice
    fail(null, notice)
  }, [teamQuery.error, teamQuery.errorUpdatedAt, teamQuery.status, hadDirectory, fail, clear])

  const reload = useCallback(async (): Promise<boolean> => {
    const dataUpdatesBefore = queryClient.getQueryState(teamKey)?.dataUpdateCount ?? 0
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: teamKey, exact: true }),
      queryClient.invalidateQueries({ queryKey: listsKey }),
      queryClient.invalidateQueries({ queryKey: admissionKey }),
    ])
    const state = queryClient.getQueryState(teamKey)
    if (state?.status !== 'success' || state.dataUpdateCount <= dataUpdatesBefore) return false
    const lists = queryClient.getQueryCache().findAll({ queryKey: listsKey, type: 'active' })
    return !lists.some((list) => list.state.status === 'error')
  }, [queryClient, teamKey, listsKey, admissionKey])

  const reconcileDirectory = useCallback(async (): Promise<boolean> => {
    const ok = await reload()
    if (!ok) suppressedErrorAtRef.current = queryClient.getQueryState(teamKey)?.errorUpdatedAt ?? 0
    return ok
  }, [reload, queryClient, teamKey])

  const directory = useMemo(
    () => deriveDirectory(activeCompanyId, { data: teamQuery.data, error: teamQuery.error }),
    [activeCompanyId, teamQuery.data, teamQuery.error]
  )

  return { directory, reload, reconcileDirectory }
}
