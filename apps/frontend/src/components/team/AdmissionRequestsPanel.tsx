import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { useQueryScope } from '@/api/useQueryScope'
import { isRole } from '@capacitylens/shared/account/types'
import type { AdmissionQueueStatus } from '@capacitylens/shared/account/types'
import { m } from '@/i18n'
import type { AdmissionRequest } from '@/account/teamAccessTypes'
import { resolveRoleLabel } from '@/lib/accessCopy'
import { CursorListPagination } from '@/components/common/ListPagination'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { useListSearch } from '@/components/common/useListSearch'
import { Button } from '@/components/ui/button'
import { useStore } from '@/store/useStore'
import { useAdmissionList } from './useAdmissionList'
import { TeamSection } from './TeamSection'
import { TeamTable } from './TeamTable'
import type { AdmissionListState } from './useAdmissionList'
import { admissionListsQueryKey, memberListsQueryKey, teamQueryKey } from './useTeamDirectory'

// Copy for each admission request list, resolved at render so it follows the active locale.
const ADMISSION_LIST_COPY = {
  pending: {
    heading: () => m.settings_admission_pending_heading(),
    pages: () => m.settings_admission_pages_pending(),
  },
  rejected: {
    heading: () => m.settings_admission_declined(),
    pages: () => m.settings_admission_pages_rejected(),
  },
  revoked: {
    heading: () => m.settings_admission_revoked(),
    pages: () => m.settings_admission_pages_revoked(),
  },
} satisfies Record<AdmissionQueueStatus, unknown>

/**
 * Lists people waiting for admission, a page per status, and lets an Owner or Admin approve or
 * decline each one. Declined and revoked people stay listed so a mistaken decision can be reversed.
 */
export function AdmissionRequestsPanel({ companyId }: { companyId: string | null }) {
  const scope = useQueryScope()
  const queryClient = useQueryClient()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const enabled = companyId !== null && !masqueradeActive
  const [search, setSearch] = useState('')
  const searchField = useListSearch({ committed: search, commit: setSearch })
  const searchRef = useRef<HTMLInputElement>(null)
  const lists = [
    useAdmissionList('pending', search, enabled),
    useAdmissionList('rejected', search, enabled),
    useAdmissionList('revoked', search, enabled),
  ]
  // Approval may grant a new company membership, so the team and the member lists are read again too.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: admissionListsQueryKey(scope) }),
      queryClient.invalidateQueries({ queryKey: teamQueryKey(scope, companyId), exact: true }),
      queryClient.invalidateQueries({ queryKey: memberListsQueryKey(scope) }),
    ])
  const admissionDecision = useMutation(api.api.admissionDecisions.store.mutationOptions())
  const [busy, setBusy] = useState(false)
  // A retired panel must not surface a late decision outcome in a successor context.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const [error, setError] = useState<string | null>(null)
  // A query that held data keeps its error while it refetches, so a retry checks `isFetching`.
  const listing = lists.some((list) => list.read.isError && !list.read.isFetching)
    ? 'failed'
    : lists.every((list) => list.read.isSuccess)
      ? 'ready'
      : 'loading'
  // Rows from the previous page or search say nothing yet about this one.
  const settled = lists.every((list) => !list.showingPreviousPage)
  const rowCount = lists.reduce((count, list) => count + list.requests.length, 0)
  // The server stops a long search part way, so an empty page with a next one is not the end.
  const nothingListed = rowCount === 0 && lists.every((list) => !list.hasNext)
  const noMatches =
    listing === 'ready' &&
    settled &&
    search !== '' &&
    nothingListed &&
    !lists.some((list) => list.matched)
  const showSearch = rowCount > 0 || search !== '' || searchField.input !== '' || !settled
  const clearSearch = () => {
    searchField.clear()
    searchRef.current?.focus()
  }

  const decide = async (request: AdmissionRequest, decision: 'approve' | 'reject') => {
    setBusy(true)
    setError(null)
    try {
      await admissionDecision.mutateAsync({
        params: { userId: request.userId },
        body: { decision, ...(companyId ? { companyId } : {}) },
      })
      if (!live.current) return
      await refresh()
    } catch (failure) {
      if (!live.current) return
      const apiFailure = readApiFailure(failure)
      if (apiFailure) {
        setError(apiFailure.message ?? m.settings_admission_failed())
        await refresh()
      } else {
        console.warn('AdmissionRequestsPanel: decision failed', failure)
        setError(m.settings_admission_failed())
      }
    } finally {
      if (live.current) setBusy(false)
    }
  }

  return (
    <TeamSection
      title={m.settings_admission_heading()}
      description={listing === 'ready' && rowCount > 0 ? m.settings_admission_intro() : undefined}
      testId="admission-requests"
      busy={busy || listing === 'loading' || !settled}
      actions={
        showSearch && (
          <ListSearchInput
            value={searchField.input}
            onValueChange={searchField.setInput}
            label={m.settings_admission_search_label()}
            placeholder={m.settings_admission_search_placeholder()}
            inputRef={searchRef}
            className="max-w-none sm:w-56"
          />
        )
      }
    >
      <ListResultsStatus>
        {noMatches ? m.settings_admission_no_matches({ query: search }) : ''}
      </ListResultsStatus>
      {listing === 'loading' && (
        <p role="status" className="text-sm text-muted-foreground">
          {m.settings_admission_loading()}
        </p>
      )}
      {listing === 'failed' && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-danger">
            {m.settings_admission_load_failed()}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              for (const list of lists) if (list.read.isError) void list.read.refetch()
            }}
          >
            {m.settings_admission_retry()}
          </Button>
        </div>
      )}
      {listing === 'ready' && settled && search === '' && nothingListed && (
        <p className="text-sm text-muted-foreground">{m.settings_admission_empty()}</p>
      )}
      {noMatches && (
        <ListSearchNoMatches onClear={clearSearch}>
          {m.settings_admission_no_matches({ query: search })}
        </ListSearchNoMatches>
      )}
      {listing === 'ready' &&
        lists.map((list) => (
          <AdmissionList key={list.status} list={list} busy={busy} decide={decide} />
        ))}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </TeamSection>
  )
}

/** One status's requests under its heading, with Previous and Next when it has more pages. */
function AdmissionList({
  list,
  busy,
  decide,
}: {
  list: AdmissionListState
  busy: boolean
  decide(request: AdmissionRequest, decision: 'approve' | 'reject'): Promise<void>
}) {
  if (list.requests.length === 0 && !list.hasPrevious && !list.hasNext) return null
  const copy = ADMISSION_LIST_COPY[list.status]
  return (
    <section data-testid={`admission-list-${list.status}`} className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-ink">{copy.heading()}</h3>
      {list.requests.length > 0 && (
        <TeamTable
          title={copy.heading()}
          columns={[m.settings_member_col_email(), m.settings_member_col_actions()]}
        >
          {list.requests.map((request) => (
            <tr key={request.userId} data-testid="admission-request">
              <td>
                <span className="block font-medium wrap-anywhere text-ink">{request.email}</span>
                {request.invitedRole && isRole(request.invitedRole) && (
                  <span className="block text-xs text-muted-foreground">
                    {m.settings_admission_role({ role: resolveRoleLabel(request.invitedRole) })}
                  </span>
                )}
              </td>
              <td className="text-right">
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    data-testid="admission-approve"
                    aria-label={m.settings_admission_approve_aria({ email: request.email })}
                    disabled={busy}
                    onClick={() => void decide(request, 'approve')}
                  >
                    {m.settings_admission_approve()}
                  </Button>
                  {request.approval === 'pending' && (
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="admission-reject"
                      aria-label={m.settings_admission_reject_aria({ email: request.email })}
                      disabled={busy}
                      onClick={() => void decide(request, 'reject')}
                    >
                      {m.settings_admission_reject()}
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </TeamTable>
      )}
      <CursorListPagination
        shown={list.requests.length}
        hasPrevious={list.hasPrevious}
        hasNext={list.hasNext}
        onPrevious={list.showPrevious}
        onNext={list.showNext}
        label={copy.pages()}
      />
    </section>
  )
}
