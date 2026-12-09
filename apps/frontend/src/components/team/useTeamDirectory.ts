import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { teamAccessApi } from '@/account/teamAccessApi'
import type {
  MemberList,
  MemberListQuery,
  TeamAccessResult,
  TeamInvitation,
  TeamSnapshot,
} from '@/account/teamAccessApi'
import type { FieldError } from '@/hooks/useFieldError'
import { api, buildScopeQueryKey, scopedRouteQuery } from '@/api/queryClient'
import type { ApiQueryScope } from '@/api/queryClient'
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
> & { invites: TeamInvitation[] }

type DirectoryState =
  | { kind: 'hidden'; companyId: string | null }
  | { kind: 'loading'; companyId: string | null }
  | { kind: 'ready'; companyId: string; snapshot: DirectorySnapshot }
  | {
      kind: 'error'
      companyId: string
      content: { kind: 'authorized'; snapshot: DirectorySnapshot } | { kind: 'unavailable' }
    }

/** A team read whose answer was not `ok`. Thrown so the query keeps its last successful data. */
export class TeamReadError extends Error {
  readonly result: Exclude<TeamAccessResult<unknown>, { kind: 'ok' }>

  constructor(result: Exclude<TeamAccessResult<unknown>, { kind: 'ok' }>) {
    super(result.message ?? `Team read failed with status ${result.status}.`)
    this.result = result
  }
}

/** Answers a team read's value, or throws its refusal as a {@link TeamReadError}. */
export async function readOk<T>(read: Promise<TeamAccessResult<T>>): Promise<T> {
  const result = await read
  if (result.kind !== 'ok') throw new TeamReadError(result)
  return result.value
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
    ({ signal }) => readTeam(companyId ?? '', signal),
    {
      enabled,
      refetchOnWindowFocus: false,
      retry: false,
    }
  )
}

/** Reads invitations and the other company-wide fields for the team query. */
export function readTeam(companyId: string, signal: AbortSignal): Promise<TeamSnapshot> {
  return readOk(teamAccessApi.getTeam(companyId, signal))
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
 * Query options for one page of one member list. While another page or search loads, the previous
 * one stays on screen, but only within the same scope and company, so a different user, company or
 * view as never shows the previous scope's rows.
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
      ({ signal }): Promise<MemberList> =>
        readOk(teamAccessApi.listMembers(companyId ?? '', query, signal)),
      { enabled, refetchOnWindowFocus: false, retry: false }
    ),
    placeholderData: (
      previous: MemberList | undefined,
      previousQuery?: { queryKey: readonly unknown[] }
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

/**
 * Applies a confirmed mutation response directly to the shared team cache only when the query is
 * settled in `success` with no read in flight. Patching over an errored or fetching query would
 * mask a failed read or be overwritten by it, so callers read again when this returns `false`.
 */
export function applyTeamSnapshotPatch(
  queryClient: QueryClient,
  teamKey: readonly unknown[],
  updater: (current: TeamSnapshot) => TeamSnapshot
): boolean {
  if (queryClient.isFetching({ queryKey: teamKey, exact: true }) > 0) return false
  const state = queryClient.getQueryState<TeamSnapshot>(teamKey)
  if (state?.status !== 'success' || state.data === undefined) return false
  queryClient.setQueryData<TeamSnapshot>(teamKey, (current) =>
    current === undefined ? current : updater(current)
  )
  return true
}

const isAccessRefusal = (error: unknown): boolean =>
  error instanceof TeamReadError && error.result.kind === 'rejected' && error.result.status === 403

/** The message for a failed team or member list read; `fallback` words a status with no message. */
export function describeTeamReadFailure(
  error: unknown,
  fallback: (status: number) => string
): string {
  if (!(error instanceof TeamReadError)) {
    return m.settings_err_server({ error: resolveErrorMessage(error) })
  }
  const { result } = error
  return result.kind === 'rejected' && result.message ? result.message : fallback(result.status)
}

function toSnapshot(team: TeamSnapshot): DirectorySnapshot {
  return {
    viewerRole: team.viewerRole,
    linkedResourceIds: team.linkedResourceIds,
    signInTrackingEnabled: team.signInTrackingEnabled,
    resourceCandidates: team.resourceCandidates,
    invites: team.invites,
  }
}

/** The directory as the combined team query holds it; nothing is copied out of it. */
function deriveDirectory(
  companyId: string | null,
  team: { data: TeamSnapshot | undefined; error: unknown }
): DirectoryState {
  if (companyId === null) return { kind: 'loading', companyId }
  const snapshot = team.data ? toSnapshot(team.data) : null
  if (team.error) {
    if (isAccessRefusal(team.error)) {
      // A refusal after a successful read in this scope means access changed while the page was open.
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

function useDirectoryQuery(options: TeamDirectoryOptions, scope: ApiQueryScope) {
  const { enabled, activeCompanyId } = options
  const { userId, masqueradeGeneration } = scope
  // Stable key, so the reload and replace callbacks keep their identity between renders.
  const teamKey = useMemo(
    () =>
      teamQueryKey({ userId, companyId: activeCompanyId, masqueradeGeneration }, activeCompanyId),
    [userId, activeCompanyId, masqueradeGeneration]
  )
  const listsKey = useMemo(
    () => memberListsQueryKey({ userId, companyId: activeCompanyId, masqueradeGeneration }),
    [userId, activeCompanyId, masqueradeGeneration]
  )
  const admissionKey = useMemo(
    () => admissionListsQueryKey({ userId, companyId: activeCompanyId, masqueradeGeneration }),
    [userId, activeCompanyId, masqueradeGeneration]
  )
  const teamQuery = useQuery<TeamSnapshot>(
    teamQueryOptions(
      { userId, companyId: activeCompanyId, masqueradeGeneration },
      activeCompanyId,
      enabled && !!activeCompanyId
    )
  )
  return { teamKey, listsKey, admissionKey, teamQuery }
}

function useReadFailureNotices(
  { fail, clear, error: shownError }: Pick<TeamDirectoryOptions, 'fail' | 'clear' | 'error'>,
  teamQuery: ReturnType<typeof useDirectoryQuery>['teamQuery'],
  /** When the failed read a reconciliation already reported was answered, so it is not reported twice. */
  reportedErrorAt: { readonly current: number }
) {
  const hadDirectory = teamQuery.data !== undefined
  const readNoticeRef = useRef<string | null>(null)
  const shownErrorRef = useRef(shownError)
  useEffect(() => {
    shownErrorRef.current = shownError
  }, [shownError])
  useEffect(() => {
    const error = teamQuery.error
    if (!error) {
      if (readNoticeRef.current !== null && teamQuery.status === 'success') {
        // The slot is shared with member actions; a refusal one of them set since stays.
        if (shownErrorRef.current === readNoticeRef.current) clear?.()
        readNoticeRef.current = null
      }
      return
    }
    if (isAccessRefusal(error) && !hadDirectory) return
    if (teamQuery.errorUpdatedAt === reportedErrorAt.current) return
    const notice = isAccessRefusal(error)
      ? m.settings_members_err_access_changed()
      : describeTeamReadFailure(error, (status) => m.settings_members_err_load({ status }))
    readNoticeRef.current = notice
    fail(null, notice)
    // Report each failed read once and clear its notice when the shared read recovers.
  }, [
    teamQuery.error,
    teamQuery.errorUpdatedAt,
    teamQuery.status,
    hadDirectory,
    fail,
    clear,
    reportedErrorAt,
  ])
}

/** Owns the company-wide team read, self-gating and reload generations. */
export function useTeamDirectory(options: TeamDirectoryOptions) {
  const { activeCompanyId } = options
  const queryClient = useQueryClient()
  const scope = useQueryScope()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  // The key takes the company from the caller; the scope supplies the user and view-as generation.
  const { teamKey, listsKey, admissionKey, teamQuery } = useDirectoryQuery(
    { ...options, enabled: options.enabled && !masqueradeActive },
    scope
  )
  const reportedErrorAt = useRef(0)
  useReadFailureNotices(options, teamQuery, reportedErrorAt)

  // Each reload requests a new read generation. A generation is accepted once the team read it
  // started settles successfully, including when another shared consumer recovers a failed query.
  const requestedGeneration = useRef(0)
  const wasErroredRef = useRef(false)
  const [acceptedReadGeneration, setAcceptedReadGeneration] = useState(0)
  useEffect(() => {
    if (teamQuery.status === 'error') {
      wasErroredRef.current = true
      return
    }
    if (teamQuery.status === 'success' && !teamQuery.isFetching && wasErroredRef.current) {
      wasErroredRef.current = false
      setAcceptedReadGeneration((accepted) => Math.max(accepted, requestedGeneration.current))
    }
  }, [teamQuery.status, teamQuery.isFetching, teamQuery.dataUpdatedAt])

  // Reads the team, every member list and every admission request list shown again for
  // `generation`, and accepts it once the team read it started succeeds and no member list read
  // failed. A cancelled read settles on the data it started from, which this generation never read.
  const readAgain = useCallback(
    async (generation: number): Promise<boolean> => {
      const dataUpdatesBefore = queryClient.getQueryState(teamKey)?.dataUpdateCount ?? 0
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: teamKey, exact: true }),
        queryClient.invalidateQueries({ queryKey: listsKey }),
        // A member's approval also leaves the admission request lists.
        queryClient.invalidateQueries({ queryKey: admissionKey }),
      ])
      const state = queryClient.getQueryState(teamKey)
      if (state?.status !== 'success' || state.dataUpdateCount <= dataUpdatesBefore) return false
      const lists = queryClient.getQueryCache().findAll({ queryKey: listsKey, type: 'active' })
      if (lists.some((list) => list.state.status === 'error')) return false
      wasErroredRef.current = false
      setAcceptedReadGeneration((accepted) => Math.max(accepted, generation))
      return true
    },
    [queryClient, teamKey, listsKey, admissionKey]
  )
  const reload = useCallback((): number => {
    const generation = ++requestedGeneration.current
    void readAgain(generation)
    return generation
  }, [readAgain])
  /** Reads everything again after a change whose outcome is unknown; `false` if the read failed. */
  const reconcileDirectory = useCallback(async (): Promise<boolean> => {
    const read = await readAgain(++requestedGeneration.current)
    // The caller reports a failed reconciliation in its own words.
    if (!read) reportedErrorAt.current = queryClient.getQueryState(teamKey)?.errorUpdatedAt ?? 0
    return read
  }, [readAgain, queryClient, teamKey])
  const reloadInvites = useCallback(
    () => queryClient.invalidateQueries({ queryKey: teamKey, exact: true }),
    [queryClient, teamKey]
  )
  const applyTeamPatch = useCallback(
    (updater: (current: TeamSnapshot) => TeamSnapshot): boolean =>
      applyTeamSnapshotPatch(queryClient, teamKey, updater),
    [queryClient, teamKey]
  )

  const directory = useMemo(
    () => deriveDirectory(activeCompanyId, { data: teamQuery.data, error: teamQuery.error }),
    [activeCompanyId, teamQuery.data, teamQuery.error]
  )

  return {
    directory,
    reconcileDirectory,
    reload,
    acceptedReadGeneration,
    reloadInvites,
    applyTeamPatch,
  }
}
