import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { requestApi } from '@/api/queryClient'
import type { Route } from '@capacitylens/backend/registry'
import { m, readActiveDateLocale, useLocale } from '@/i18n'
import { TeamSection } from './TeamSection'

type AuditPage = Route.Response<'api.company_audit_events.index'>['data']
type AuditEvent = AuditPage['items'][number]

function describeEvent(event: AuditEvent): string {
  const target = event.targetName
  switch (event.action) {
    case 'member.role_changed':
      return target
        ? m.audit_activity_role_changed_target({ target })
        : m.audit_activity_role_changed()
    case 'member.status_changed':
      return target
        ? m.audit_activity_member_status_target({ target })
        : m.audit_activity_member_status()
    case 'member.sessions.revoke':
      return target
        ? m.audit_activity_member_sessions_target({ target })
        : m.audit_activity_member_sessions()
    case 'ownership.transferred':
      return target ? m.audit_activity_ownership_target({ target }) : m.audit_activity_ownership()
    case 'admission.completed':
    case 'invitation.accepted':
      return target
        ? m.audit_activity_member_joined_target({ target })
        : m.audit_activity_member_joined()
    case 'member_resource.linked':
      return target
        ? m.audit_activity_member_resource_linked_target({ target })
        : m.audit_activity_member_resource_linked()
    case 'member_resource.unlinked':
      return target
        ? m.audit_activity_member_resource_unlinked_target({ target })
        : m.audit_activity_member_resource_unlinked()
    case 'company.initialized':
      return m.audit_activity_company_created()
    case 'company.language.update':
      return m.audit_activity_company_language()
    case 'import.applied':
    case 'import.csv_applied':
      return m.audit_activity_import()
    case 'company.anonymise':
      return m.audit_activity_anonymised()
    case 'company.example_data':
      return m.audit_activity_example_data()
    case 'company.demo_capture':
      return m.audit_activity_demo_capture()
    case 'allocation.create':
    case 'allocation.duplicate':
      return m.audit_activity_allocation_created()
    case 'allocation.delete':
      return m.audit_activity_allocation_deleted()
    case 'allocation.create_group':
      return m.audit_activity_allocations_repeated()
    case 'allocation.delete_group':
      return m.audit_activity_allocations_deleted()
    case 'allocation.restore_group':
      return m.audit_activity_allocations_restored()
    case 'allocation.update':
    case 'allocation.reassign':
      return m.audit_activity_allocations_updated()
    case 'time_off.create':
    case 'time_off.repeat':
      return m.audit_activity_time_off_created()
    case 'time_off.update':
      return m.audit_activity_time_off_updated()
    case 'time_off.delete':
    case 'time_off.delete_group':
      return m.audit_activity_time_off_deleted()
    case 'time_off.restore_group':
      return m.audit_activity_time_off_restored()
    case 'settings.update':
      return m.audit_activity_settings_updated()
    case 'catalogue.create':
      return m.audit_activity_catalogue_created()
    case 'catalogue.archive':
      return m.audit_activity_catalogue_archived()
    case 'catalogue.restore':
      return m.audit_activity_catalogue_restored()
    case 'catalogue.update':
      return m.audit_activity_catalogue_updated()
    case 'catalogue.delete':
      return m.audit_activity_catalogue_deleted()
    case 'resource.create':
      return m.audit_activity_resource_created()
    case 'resource.archive':
      return m.audit_activity_resource_archived()
    case 'resource.restore':
      return m.audit_activity_resource_restored()
    case 'resource.update':
      return m.audit_activity_resource_updated()
    case 'closure.create':
      return m.audit_activity_closure_created()
    case 'closure.update':
      return m.audit_activity_closure_updated()
    case 'closure.delete':
      return m.audit_activity_closure_deleted()
    default:
      return m.audit_activity_company_change()
  }
}

function formatRecordedAt(value: string, formatter: Intl.DateTimeFormat): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return formatter.format(date)
}

/** Reads the Owner-visible company activity only after its tab is opened. */
export function CompanyAuditLog({ companyId }: { companyId: string | null }) {
  useLocale()
  const dateFormatter = new Intl.DateTimeFormat(readActiveDateLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const [{ items, nextCursor }, setPage] = useState<AuditPage>({ items: [], nextCursor: null })
  const [request, setRequest] = useState<{ cursor: string | null; offset: number } | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'denied'>('loading')
  const loading = status === 'loading'
  const firstNewRow = useRef<HTMLTableRowElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)

  // TeamAccessView remounts this panel when the company or signed-in user changes.
  useEffect(() => {
    if (companyId === null) return
    const controller = new AbortController()
    const { signal } = controller
    const cursor = request?.cursor ?? null
    void requestApi('api.company_audit_events.index', {
      params: { companyId },
      query: cursor === null ? {} : { cursor },
      signal,
    }).then(
      (result) => {
        if (signal.aborted) return
        if (!result.ok) {
          if (result.failure.status === 401 || result.failure.status === 403) {
            setPage({ items: [], nextCursor: null })
            setStatus('denied')
          } else {
            setStatus('failed')
          }
          return
        }
        const data = result.data.data
        setPage((previous) => ({
          items: [...previous.items, ...data.items],
          nextCursor: data.nextCursor,
        }))
        setStatus('ready')
      },
      () => {
        if (!signal.aborted) setStatus('failed')
      }
    )
    return () => controller.abort()
  }, [companyId, request])

  useLayoutEffect(() => {
    if (
      request !== null &&
      (document.activeElement === moreButton.current || document.activeElement === document.body)
    ) {
      firstNewRow.current?.focus()
    }
  }, [items, request])

  const loadPage = () => {
    if (loading) return
    setStatus('loading')
    setRequest({ cursor: nextCursor, offset: items.length })
  }

  return (
    <TeamSection
      title={m.audit_log_heading()}
      description={m.audit_log_retention()}
      testId="company-audit-log"
      busy={loading}
    >
      {loading && (
        <p role="status">
          {items.length > 0 ? m.audit_log_loading_older() : m.audit_log_loading()}
        </p>
      )}
      {status === 'denied' && <p role="alert">{m.audit_log_access_changed()}</p>}
      {status === 'ready' && items.length === 0 && <p>{m.audit_log_empty()}</p>}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <caption className="sr-only">{m.audit_log_heading()}</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 font-medium">
                  {m.audit_log_when()}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {m.audit_log_who()}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {m.audit_log_activity()}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((event, index) => (
                <tr
                  key={`${event.recordedAt}:${event.action}:${index}`}
                  ref={index === request?.offset ? firstNewRow : undefined}
                  tabIndex={-1}
                >
                  <td className="px-3 py-2">{formatRecordedAt(event.recordedAt, dateFormatter)}</td>
                  <td className="px-3 py-2">
                    {event.actorName ?? m.audit_log_unavailable_person()}
                  </td>
                  <td className="px-3 py-2">{describeEvent(event)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {status === 'failed' && <p role="alert">{m.audit_log_load_failed()}</p>}
      {(status === 'failed' || nextCursor !== null || (loading && request !== null)) && (
        <Button
          type="button"
          ref={moreButton}
          variant="outline"
          aria-disabled={loading}
          onClick={loadPage}
        >
          {nextCursor === null || status === 'failed'
            ? m.audit_log_retry()
            : m.audit_log_load_older()}
        </Button>
      )}
    </TeamSection>
  )
}
