import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { teamAccessApi } from '@/account/teamAccessApi'
import { describeTeamMemberQuery } from '@/account/teamReadQuery'
import type {
  TeamAccessResult,
  TeamInvitation,
  TeamMember,
  TeamMemberQuery,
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
  /** The member page and search to read; the first page with no search when absent. */
  memberQuery?: TeamMemberQuery
  fail: FieldError['fail']
  clear?: FieldError['clear']
  /** The message the error slot shows now, so read recovery clears only its own notice. */
  error?: FieldError['error']
}

interface DirectorySnapshot extends Pick<
  TeamSnapshot,
  'memberPages' | 'viewerRole' | 'linkedResourceIds'
> {
  members: TeamMember[]
  invites: TeamInvitation[]
  signInTrackingEnabled: boolean
  resourceCandidates: { resourceId: string; label: string }[]
}

type DirectoryState =
  | { kind: 'hidden'; companyId: string | null }
  | { kind: 'loading'; companyId: string | null }
  | { kind: 'ready'; companyId: string; snapshot: DirectorySnapshot }
  | {
      kind: 'error'
      companyId: string
      /**
       * `authorized` keeps the last directory read for this query; `unavailable` means access was
       * refused; `failed` means the read failed with nothing to show for this page or search.
       */
      content:
        | { kind: 'authorized'; snapshot: DirectorySnapshot }
        | { kind: 'unavailable' }
        | { kind: 'failed' }
    }

/** A team read whose answer was not `ok`. Thrown so the query keeps its last successful data. */
export class TeamReadError extends Error {
  readonly result: Exclude<TeamAccessResult<unknown>, { kind: 'ok' }>

  constructor(result: Exclude<TeamAccessResult<unknown>, { kind: 'ok' }>) {
    super(result.message ?? `Team read failed with status ${result.status}.`)
    this.result = result
  }
}

async function readOk<T>(read: Promise<TeamAccessResult<T>>): Promise<T> {
  const result = await read
  if (result.kind !== 'ok') throw new TeamReadError(result)
  return result.value
}

/**
 * The one team query key for a scope, company and member query; every Team & access reader shares
 * it. The default member query adds nothing, so the default read keeps its plain key.
 */
export function teamQueryKey(
  scope: ApiQueryScope,
  companyId: string | null,
  memberQuery?: TeamMemberQuery
) {
  const routeKey = api.api.team.show.queryKey({ params: { companyId: companyId ?? '' } })
  const query = describeTeamMemberQuery(memberQuery)
  return buildScopeQueryKey(
    scope,
    Object.keys(query).length > 0 ? [...routeKey, { memberQuery: query }] : routeKey
  )
}

/**
 * Shared query options for the combined Team & access read, scoped to the active identity. While a
 * new member page or search loads, the previous page stays on screen, but only within the same
 * scope and company, so a switch never shows another scope's members.
 */
export function teamQueryOptions(
  scope: ApiQueryScope,
  companyId: string | null,
  options: { enabled: boolean; memberQuery?: TeamMemberQuery | undefined }
) {
  const { memberQuery } = options
  const query = describeTeamMemberQuery(memberQuery)
  const baseKey = teamQueryKey(scope, companyId)
  const sameScope = (key: readonly unknown[]) =>
    JSON.stringify(key.slice(0, baseKey.length)) === JSON.stringify(baseKey)
  return {
    ...scopedRouteQuery(
      api.api.team.show.queryOptions({ params: { companyId: companyId ?? '' } }),
      scope,
      ({ signal }) => readTeam(companyId ?? '', { signal, memberQuery }),
      {
        enabled: options.enabled,
        refetchOnWindowFocus: false,
        retry: false,
        ...(Object.keys(query).length > 0 ? { extraKey: [{ memberQuery: query }] } : {}),
      }
    ),
    placeholderData: (
      previous: TeamSnapshot | undefined,
      previousQuery: { queryKey: readonly unknown[] } | undefined
    ) => (previousQuery && sameScope(previousQuery.queryKey) ? previous : undefined),
  }
}

/** Reads members, invitations and admission requests for the shared team query. */
export function readTeam(
  companyId: string,
  options: { signal: AbortSignal; memberQuery?: TeamMemberQuery | undefined }
): Promise<TeamSnapshot> {
  return readOk(teamAccessApi.getTeam(companyId, options))
}

// Tracks in-flight team reads that bypass TanStack Query's observer, per client and team key, so
// concurrent cache patches fall back to a reload instead of superseding them. Only
// `whileReadingTeamOutsideQuery` changes it; ESLint refuses a direct `getTeam` call elsewhere.
const activeReconciliations = new WeakMap<QueryClient, Map<string, number>>()

function adjustActiveReconciliations(
  queryClient: QueryClient,
  teamKey: readonly unknown[],
  delta: 1 | -1
) {
  const key = JSON.stringify(teamKey)
  let counts = activeReconciliations.get(queryClient)
  if (!counts) {
    counts = new Map()
    activeReconciliations.set(queryClient, counts)
  }
  const next = (counts.get(key) ?? 0) + delta
  if (next > 0) counts.set(key, next)
  else counts.delete(key)
}

/** Runs `read`, a team read outside the shared query, with cache patches for `teamKey` refused. */
async function whileReadingTeamOutsideQuery<T>(
  queryClient: QueryClient,
  teamKey: readonly unknown[],
  read: () => Promise<T>
): Promise<T> {
  adjustActiveReconciliations(queryClient, teamKey, 1)
  try {
    return await read()
  } finally {
    adjustActiveReconciliations(queryClient, teamKey, -1)
  }
}

// Whether a reconciliation read is in flight for any member page or search under `scopeKey`.
function isReconcilingInScope(queryClient: QueryClient, scopeKey: readonly unknown[]): boolean {
  const scope = JSON.stringify(scopeKey)
  const pagePrefix = `${scope.slice(0, -1)},`
  for (const key of activeReconciliations.get(queryClient)?.keys() ?? []) {
    if (key === scope || key.startsWith(pagePrefix)) return true
  }
  return false
}

/**
 * Applies a confirmed mutation response directly to the shared team cache only when the query
 * shown is settled in `success` with no fetch in flight and no page of the scope is reconciling.
 * Patching over an errored, fetching or reconciling query would mask a failed read or supersede an
 * authoritative refresh, so callers fall back to a fresh team read when this returns `false`.
 *
 * The patch reaches every cached member page and search of the scope, because each holds the same
 * invitations and admission queue; a page shown again never replays rows the change removed. Each
 * updater must therefore match rows by id rather than assume which members a page holds.
 */
export function applyTeamSnapshotPatch(
  queryClient: QueryClient,
  keys: { shown: readonly unknown[]; scope: readonly unknown[] },
  updater: (current: TeamSnapshot) => TeamSnapshot
): boolean {
  if (queryClient.isFetching({ queryKey: keys.shown, exact: true }) > 0) return false
  if (isReconcilingInScope(queryClient, keys.scope)) return false
  const state = queryClient.getQueryState<TeamSnapshot>(keys.shown)
  if (state?.status !== 'success' || state.data === undefined) return false
  queryClient.setQueriesData<TeamSnapshot>({ queryKey: keys.scope }, (current) =>
    current === undefined ? current : updater(current)
  )
  return true
}

const isAccessRefusal = (error: unknown): boolean =>
  error instanceof TeamReadError && error.result.kind === 'rejected' && error.result.status === 403

function resolveFailureMessage(error: unknown, fallback: (status: number) => string): string {
  if (!(error instanceof TeamReadError)) {
    return m.settings_err_server({ error: resolveErrorMessage(error) })
  }
  const { result } = error
  return result.kind === 'rejected' && result.message ? result.message : fallback(result.status)
}

function toSnapshot(team: TeamSnapshot): DirectorySnapshot {
  return {
    members: team.members,
    memberPages: team.memberPages,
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
      content: snapshot ? { kind: 'authorized', snapshot } : { kind: 'failed' },
    }
  }
  return snapshot ? { kind: 'ready', companyId, snapshot } : { kind: 'loading', companyId }
}

function useDirectoryQuery(options: TeamDirectoryOptions, scope: ApiQueryScope) {
  const { enabled, activeCompanyId, memberQuery } = options
  const { userId, masqueradeGeneration } = scope
  // Stable key, so the reload and replace callbacks keep their identity between renders.
  const teamKey = useMemo(
    () =>
      teamQueryKey(
        { userId, companyId: activeCompanyId, masqueradeGeneration },
        activeCompanyId,
        memberQuery
      ),
    [userId, activeCompanyId, masqueradeGeneration, memberQuery]
  )
  // Every member page and search of this scope and company starts with this key.
  const scopeTeamKey = useMemo(
    () =>
      teamQueryKey({ userId, companyId: activeCompanyId, masqueradeGeneration }, activeCompanyId),
    [userId, activeCompanyId, masqueradeGeneration]
  )
  const teamQuery = useQuery<TeamSnapshot>(
    teamQueryOptions(
      { userId, companyId: activeCompanyId, masqueradeGeneration },
      activeCompanyId,
      {
        enabled: enabled && !!activeCompanyId,
        memberQuery,
      }
    )
  )
  return { teamKey, scopeTeamKey, teamQuery }
}

function useReadFailureNotices(
  { fail, clear, error: shownError }: Pick<TeamDirectoryOptions, 'fail' | 'clear' | 'error'>,
  teamQuery: ReturnType<typeof useDirectoryQuery>['teamQuery']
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
    const notice = isAccessRefusal(error)
      ? m.settings_members_err_access_changed()
      : resolveFailureMessage(error, (status) => m.settings_members_err_load({ status }))
    readNoticeRef.current = notice
    fail(null, notice)
    // Report each failed read once and clear its notice when the shared read recovers.
  }, [teamQuery.error, teamQuery.errorUpdatedAt, teamQuery.status, hadDirectory, fail, clear])
}

/** Owns authoritative team reads, self-gating and reload generations. */
export function useTeamDirectory(options: TeamDirectoryOptions) {
  const { activeCompanyId, memberQuery } = options
  const queryClient = useQueryClient()
  const scope = useQueryScope()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  // The key takes the company from the caller; the scope supplies the user and view-as generation.
  const { teamKey, scopeTeamKey, teamQuery } = useDirectoryQuery(
    { ...options, enabled: options.enabled && !masqueradeActive },
    scope
  )
  useReadFailureNotices(options, teamQuery)

  // Each reload requests a new read generation. A generation is accepted once the team read it
  // started settles successfully, including when another shared consumer recovers a failed query.
  const requestedGeneration = useRef(0)
  const requestedAtRef = useRef(0)
  const wasErroredRef = useRef(false)
  const [acceptedReadGeneration, setAcceptedReadGeneration] = useState(0)
  useEffect(() => {
    if (teamQuery.status === 'error') {
      wasErroredRef.current = true
      return
    }
    if (teamQuery.status !== 'success' || teamQuery.isFetching) return
    // The page shown settled on a read that finished after the latest reload was requested, even
    // when page changes during the reload left that reload waiting on another page.
    const readSinceRequest =
      !teamQuery.isPlaceholderData && teamQuery.dataUpdatedAt >= requestedAtRef.current
    if (wasErroredRef.current || readSinceRequest) {
      wasErroredRef.current = false
      setAcceptedReadGeneration((accepted) => Math.max(accepted, requestedGeneration.current))
    }
  }, [teamQuery.status, teamQuery.isFetching, teamQuery.isPlaceholderData, teamQuery.dataUpdatedAt])

  // A reply can land after the member page or search changed, so reloads read the key shown now.
  const currentTeamKey = useRef(teamKey)
  const currentMemberQuery = useRef(memberQuery)
  useLayoutEffect(() => {
    currentTeamKey.current = teamKey
    currentMemberQuery.current = memberQuery
  }, [teamKey, memberQuery])
  // A key with no data yet joins its read in flight instead of reading again, and that read may
  // have started before the change being reloaded for, so it is cancelled first. Every page of the
  // scope is invalidated: the one shown refetches and the others refetch when shown again.
  const refreshScope = useCallback(async () => {
    await queryClient.cancelQueries({
      queryKey: scopeTeamKey,
      predicate: (query) => query.state.data === undefined,
    })
    await queryClient.invalidateQueries({ queryKey: scopeTeamKey })
  }, [queryClient, scopeTeamKey])
  const reload = useCallback((): number => {
    const generation = ++requestedGeneration.current
    const requestedKey = currentTeamKey.current
    const requestedAt = Date.now()
    requestedAtRef.current = requestedAt
    const dataUpdatesBefore = queryClient.getQueryState(requestedKey)?.dataUpdateCount ?? 0
    void (async () => {
      await refreshScope()
      // A page or search change during the reload starts a read of its own, after this request.
      if (queryClient.isFetching({ queryKey: currentTeamKey.current, exact: true }) > 0) {
        await queryClient.refetchQueries(
          { queryKey: currentTeamKey.current, exact: true },
          { cancelRefetch: false }
        )
      }
      const shownKey = currentTeamKey.current
      const state = queryClient.getQueryState(shownKey)
      if (state?.status !== 'success') return
      // A cancelled read settles on the data it started from, which this generation never read.
      const readAfterRequest =
        shownKey === requestedKey
          ? state.dataUpdateCount > dataUpdatesBefore
          : state.dataUpdatedAt >= requestedAt
      if (readAfterRequest) {
        wasErroredRef.current = false
        setAcceptedReadGeneration((accepted) => Math.max(accepted, generation))
      }
    })()
    return generation
  }, [queryClient, refreshScope])
  const reloadInvites = refreshScope
  const applyTeamPatch = useCallback(
    (updater: (current: TeamSnapshot) => TeamSnapshot): boolean =>
      applyTeamSnapshotPatch(
        queryClient,
        { shown: currentTeamKey.current, scope: scopeTeamKey },
        updater
      ),
    [queryClient, scopeTeamKey]
  )
  // Reconciliation reads the page and search shown when it runs, not when the change started.
  const reconcileDirectory = useCallback(async (): Promise<TeamAccessResult<TeamSnapshot>> => {
    const shownKey = currentTeamKey.current
    const shownMemberQuery = currentMemberQuery.current
    const interruptedRead = queryClient.isFetching({ queryKey: shownKey, exact: true }) > 0
    await queryClient.cancelQueries({ queryKey: shownKey, exact: true })
    const generation = requestedGeneration.current
    const beforeState = queryClient.getQueryState(shownKey)
    const baselineUpdateCount = beforeState?.dataUpdateCount ?? 0
    const baselineErrorCount = beforeState?.errorUpdateCount ?? 0
    return whileReadingTeamOutsideQuery(queryClient, shownKey, async () => {
      let replaced = false
      try {
        const result = await teamAccessApi.getTeam(activeCompanyId ?? '', {
          memberQuery: shownMemberQuery,
        })
        if (result.kind !== 'ok') return result
        const afterState = queryClient.getQueryState(shownKey)
        const superseded =
          afterState !== undefined &&
          (afterState.fetchStatus === 'fetching' ||
            afterState.dataUpdateCount !== baselineUpdateCount ||
            afterState.errorUpdateCount !== baselineErrorCount)
        // A page whose first read was cancelled has nothing to replace; the reload below reads it.
        if (!superseded && queryClient.getQueryData(shownKey) !== undefined) {
          queryClient.setQueryData(shownKey, result.value)
          replaced = true
          // This read began after every generation requested so far, so it serves them all.
          setAcceptedReadGeneration((accepted) => Math.max(accepted, generation))
        }
        return result
      } finally {
        // The cancel above ended a read whose generation is still waiting; read again for it.
        if (interruptedRead && !replaced) reload()
      }
    })
  }, [queryClient, activeCompanyId, reload])

  const directory = useMemo(
    () => deriveDirectory(activeCompanyId, { data: teamQuery.data, error: teamQuery.error }),
    [activeCompanyId, teamQuery.data, teamQuery.error]
  )

  return {
    directory,
    /** Whether the directory still shows the previous member page while the requested one loads. */
    showingPreviousPage: teamQuery.isPlaceholderData,
    /** Whether the page shown is the server's answer to the member query shown, read just now. */
    pageSettled: !teamQuery.isPlaceholderData && !teamQuery.isFetching,
    reconcileDirectory,
    reload,
    acceptedReadGeneration,
    reloadInvites,
    applyTeamPatch,
  }
}
