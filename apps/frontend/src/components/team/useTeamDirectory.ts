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

// Tracks in-flight team reads that bypass TanStack Query's observer, per client and scope key, so
// concurrent cache patches fall back to a reload instead of superseding them. Only
// `whileReadingTeamOutsideQuery` changes it; ESLint refuses a direct `getTeam` call elsewhere.
const activeReconciliations = new WeakMap<QueryClient, Map<string, number>>()

function adjustActiveReconciliations(
  queryClient: QueryClient,
  scopeKey: readonly unknown[],
  delta: 1 | -1
) {
  const key = JSON.stringify(scopeKey)
  let counts = activeReconciliations.get(queryClient)
  if (!counts) {
    counts = new Map()
    activeReconciliations.set(queryClient, counts)
  }
  const next = (counts.get(key) ?? 0) + delta
  if (next > 0) counts.set(key, next)
  else counts.delete(key)
}

/** Runs `read`, a team read outside the shared query, with cache patches for `scopeKey` refused. */
async function whileReadingTeamOutsideQuery<T>(
  queryClient: QueryClient,
  scopeKey: readonly unknown[],
  read: () => Promise<T>
): Promise<T> {
  adjustActiveReconciliations(queryClient, scopeKey, 1)
  try {
    return await read()
  } finally {
    adjustActiveReconciliations(queryClient, scopeKey, -1)
  }
}

function isReconciling(queryClient: QueryClient, scopeKey: readonly unknown[]): boolean {
  return (activeReconciliations.get(queryClient)?.get(JSON.stringify(scopeKey)) ?? 0) > 0
}

/**
 * Applies a confirmed mutation response directly to every cached member page and search of the
 * scope, only when the page shown is settled in `success` with no read in flight, through the query
 * or reconciling outside it. A read in flight would overwrite or discard the patch and an errored
 * page would hide its failure, so callers read again when this returns `false`. A page no longer
 * shown has no read in flight: the query cancels a read when its last observer leaves.
 *
 * Every page holds the same invitations and admission queue, so a page shown again never replays
 * rows the change removed; each updater must match rows by id.
 */
export function applyTeamSnapshotPatch(
  queryClient: QueryClient,
  keys: { shown: readonly unknown[]; scope: readonly unknown[] },
  updater: (current: TeamSnapshot) => TeamSnapshot
): boolean {
  if (queryClient.isFetching({ queryKey: keys.shown, exact: true }) > 0) return false
  if (isReconciling(queryClient, keys.scope)) return false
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

  // Each reload requests a read generation and records when. A generation is accepted once the page
  // shown settles, with no read in flight, on data updated at or after its request. Reload cancels
  // every read of the scope in flight and starts a new one, and a reconciliation answer stands only
  // when no read began while it was reading, so that data was read after the change asked for.
  const reloadRequestedAt = useRef<number[]>([])
  const [acceptedReadGeneration, setAcceptedReadGeneration] = useState(0)
  useEffect(() => {
    if (teamQuery.status !== 'success' || teamQuery.isFetching) return
    const served = reloadRequestedAt.current.filter((at) => at <= teamQuery.dataUpdatedAt).length
    setAcceptedReadGeneration((accepted) => Math.max(accepted, served))
  }, [teamQuery.status, teamQuery.isFetching, teamQuery.dataUpdatedAt])

  // A reply can land after the member page or search changed, so callers act on the key shown now.
  const currentTeamKey = useRef(teamKey)
  const currentMemberQuery = useRef(memberQuery)
  useLayoutEffect(() => {
    currentTeamKey.current = teamKey
    currentMemberQuery.current = memberQuery
  }, [teamKey, memberQuery])
  // A read in flight may have begun before the change being reloaded for, and a key with no data
  // would join it instead of reading again, so reads are cancelled first. The page shown then reads
  // again, and the others read again when shown.
  const refreshScope = useCallback(async () => {
    await queryClient.cancelQueries({ queryKey: scopeTeamKey })
    await queryClient.invalidateQueries({ queryKey: scopeTeamKey })
  }, [queryClient, scopeTeamKey])
  const reload = useCallback((): number => {
    reloadRequestedAt.current.push(Date.now())
    void refreshScope()
    return reloadRequestedAt.current.length
  }, [refreshScope])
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
    const beforeState = queryClient.getQueryState(shownKey)
    const baselineUpdateCount = beforeState?.dataUpdateCount ?? 0
    const baselineErrorCount = beforeState?.errorUpdateCount ?? 0
    return whileReadingTeamOutsideQuery(queryClient, scopeTeamKey, async () => {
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
        }
        return result
      } finally {
        // The cancel above ended a read a generation may still wait on; read again for it.
        if (interruptedRead && !replaced) reload()
      }
    })
  }, [queryClient, scopeTeamKey, activeCompanyId, reload])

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
