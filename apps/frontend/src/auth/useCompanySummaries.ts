import { useQuery } from '@tanstack/react-query'
import { api, requestApi, scopedRouteQuery } from '@/api/queryClient'
import { useStore } from '@/store/useStore'
import type { CompanySummary } from '@/store/useStore'
import { isRole } from '@capacitylens/shared/account/types'
import { parseAccessGrant } from './accessGrant'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { hasDuplicateIdentity } from '@/lib/hasDuplicateIdentity'
import { m } from '@/i18n'
import { useAuth } from './authContext'

/** How long the boot read's company entry stands in for a `/api/v1/companies` read. */
export const BOOTSTRAP_DIRECTORY_FRESH_MS = 5_000

interface BootstrapDirectoryHandoff {
  userId: string
  list: CompanySummary[]
  membershipRevision: number
  publishedAt: number
}

let latestRefreshId = 0
let bootstrapHandoff: BootstrapDirectoryHandoff | null = null

function parseCompanySummary(entry: unknown): CompanySummary | null {
  if (!isRecord(entry)) return null
  if (typeof entry.id !== 'string' || entry.id.length === 0) return null
  if (typeof entry.name !== 'string') return null
  const grant = parseAccessGrant(entry)
  if (!isRole(entry.role) || !grant) {
    console.warn(
      'fetchCompanySummaries: the company directory had an unrecognized role or grant; marking it unavailable'
    )
    return { id: entry.id, name: entry.name, role: 'viewer', roleStatus: 'unavailable' }
  }
  return { id: entry.id, name: entry.name, role: entry.role, grant }
}

type ParseOutcome =
  | { kind: 'accepted'; valid: CompanySummary[]; complete: boolean; droppedCount: number }
  | { kind: 'rejected'; droppedCount: number }

function parseCompanySummaryList(body: unknown): ParseOutcome {
  if (!Array.isArray(body)) {
    console.warn(
      'fetchCompanySummaries: the company directory returned a non-array body; reporting null (callers keep their existing list)'
    )
    return { kind: 'rejected', droppedCount: 0 }
  }
  const valid = body
    .map(parseCompanySummary)
    .filter((entry): entry is CompanySummary => entry !== null)
  const droppedCount = body.length - valid.length
  if (droppedCount > 0) {
    console.warn(
      `fetchCompanySummaries: dropped ${droppedCount} malformed company directory row(s)`
    )
  }
  if (body.length > 0 && valid.length === 0) return { kind: 'rejected', droppedCount }
  if (hasDuplicateIdentity(valid, (summary) => summary.id)) {
    console.warn(
      'fetchCompanySummaries: the company directory had duplicate company ids; reporting null'
    )
    return { kind: 'rejected', droppedCount }
  }
  return {
    kind: 'accepted',
    valid,
    complete: droppedCount === 0 && valid.every((summary) => summary.roleStatus !== 'unavailable'),
    droppedCount,
  }
}

/** Reads the validated company directory. Null means the read failed; only a genuine empty array means no companies. */
export async function fetchCompanySummaries(requestOptions?: {
  signal?: AbortSignal
  isCurrent?: () => boolean
  onCompleteness?: (complete: boolean) => void
}): Promise<CompanySummary[] | null> {
  const isCurrent = requestOptions?.isCurrent ?? (() => true)
  try {
    const result = await requestApi(
      'api.companies.index',
      requestOptions?.signal ? { signal: requestOptions.signal } : {}
    )
    if (!result.ok) {
      if (
        result.failure.status === 403 &&
        (result.failure.code === 'E_ADMISSION_REQUIRED' ||
          result.failure.code === 'E_ACCOUNT_KIT_UNVERIFIED_EMAIL')
      ) {
        useStore.setState((state) => ({
          planningAuthLossVersion: state.planningAuthLossVersion + 1,
        }))
        return null
      }
      if (result.failure.status === 409 && isCurrent()) {
        bootstrapHandoff = null
        useStore.getState().setCompanySummaries({ list: [], complete: false, ambiguous: true })
        useStore.getState().setNotice(m.company_directory_ambiguous(), 'warning')
      }
      return null
    }
    const parsed = parseCompanySummaryList(result.data.data)
    if (parsed.droppedCount > 0 && isCurrent()) {
      useStore.getState().setNotice(m.company_directory_incomplete(), 'warning')
    }
    if (parsed.kind === 'rejected') return null
    requestOptions?.onCompleteness?.(parsed.complete)
    return parsed.valid
  } catch (error) {
    if (requestOptions?.signal?.aborted || !isCurrent()) return null
    console.warn(
      'fetchCompanySummaries: /api/v1/companies read failed; reporting null (callers keep their existing list)',
      error
    )
    return null
  }
}

/** Refreshes the company directory from `/api/v1/companies` and updates the store. */
export async function refreshCompanySummaries(requestOptions?: {
  signal?: AbortSignal
  isCurrent?: () => boolean
  preserveActiveCompanyIfMissing?: boolean
}): Promise<CompanySummary[] | null> {
  const callerIsCurrent = requestOptions?.isCurrent ?? (() => true)
  const refreshId = ++latestRefreshId
  bootstrapHandoff = null
  const listBefore = useStore.getState().companySummaries
  useStore.setState({ companySummariesLoadState: 'loading' })
  const isCurrent = () =>
    callerIsCurrent() &&
    refreshId === latestRefreshId &&
    useStore.getState().companySummaries === listBefore

  const completeness = { value: false }
  const list = await fetchCompanySummaries({
    ...requestOptions,
    isCurrent,
    onCompleteness: (value) => {
      completeness.value = value
    },
  })
  if (!isCurrent()) {
    if (refreshId === latestRefreshId && useStore.getState().companySummaries === listBefore) {
      useStore.setState({ companySummariesLoadState: 'idle' })
    }
    return list
  }
  if (list === null) {
    useStore.setState({ companySummariesLoadState: 'failed', companySummariesComplete: false })
    return null
  }
  useStore.getState().setCompanySummaries({ list, complete: completeness.value })
  const activeCompanyId = useStore.getState().activeCompanyId
  if (
    completeness.value &&
    requestOptions?.preserveActiveCompanyIfMissing !== true &&
    activeCompanyId !== null &&
    !list.some((company) => company.id === activeCompanyId)
  ) {
    useStore.getState().setActiveCompany(null)
    useStore.getState().setNotice(m.notice_company_access_removed(), 'warning')
  }
  return list
}

/** Publishes the company directory received from `/api/v1/bootstrap` into the shared store. */
export function publishBootstrapCompanySummaries(
  companies: unknown,
  userId: string,
  isCurrent: () => boolean
): void {
  if (!isCurrent() || !isRecord(companies)) return
  if (companies.ambiguous === true) {
    bootstrapHandoff = null
    useStore.getState().setCompanySummaries({ list: [], complete: false, ambiguous: true })
    useStore.getState().setNotice(m.company_directory_ambiguous(), 'warning')
    return
  }
  const parsed = parseCompanySummaryList(companies.items)
  if (parsed.droppedCount > 0 && isCurrent()) {
    useStore.getState().setNotice(m.company_directory_incomplete(), 'warning')
  }
  if (parsed.kind === 'rejected' || !isCurrent()) return
  useStore.getState().setCompanySummaries({ list: parsed.valid, complete: parsed.complete })
  bootstrapHandoff = {
    userId,
    list: useStore.getState().companySummaries,
    membershipRevision: useStore.getState().membershipRevision,
    publishedAt: Date.now(),
  }
}

/** Returns the directory from `/api/v1/bootstrap` while it is still fresh and unchanged; otherwise null. */
export function readFreshBootstrapDirectory(userId: string | null): CompanySummary[] | null {
  const state = useStore.getState()
  if (bootstrapHandoff === null || userId === null || bootstrapHandoff.userId !== userId) {
    return null
  }
  if (bootstrapHandoff.list !== state.companySummaries) return null
  if (bootstrapHandoff.membershipRevision !== state.membershipRevision) return null
  if (Date.now() - bootstrapHandoff.publishedAt >= BOOTSTRAP_DIRECTORY_FRESH_MS) return null
  return state.companySummaries
}

/** Keeps the single-company directory current in the store when no company is active yet. */
export function useCompanySummaries(): void {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const membershipRevision = useStore((state) => state.membershipRevision)
  const masqueradeToken = useStore((state) =>
    state.masquerade.kind === 'active' ? state.masquerade.state.token : null
  )
  const { user } = useAuth()
  const userId = user?.id ?? null

  useQuery(
    scopedRouteQuery(
      api.api.companies.index.queryOptions(),
      { userId, companyId: activeCompanyId, masqueradeToken },
      async ({ signal }) =>
        readFreshBootstrapDirectory(userId) !== null ||
        (await refreshCompanySummaries({ signal, isCurrent: () => !signal.aborted })) !== null,
      {
        enabled: !masqueradeActive && activeCompanyId === null,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        extraKey: [membershipRevision],
      }
    )
  )
}
