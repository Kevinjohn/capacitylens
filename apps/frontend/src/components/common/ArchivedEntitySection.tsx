import { Fragment, useState } from 'react'
import type { ArchiveRecoveryRow } from '@capacitylens/shared/domain/lifecycle'
import { Link } from 'react-router'
import { useArchiveRecovery } from '@/hooks/useArchiveRecovery'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { Button } from '@/components/ui/button'
import { Item, ItemActions, ItemContent, ItemGroup, ItemSeparator } from '@/components/ui/item'
import { ConfirmDialog } from './dialogs'
import { ClientPagedListContent } from './ClientPagedListContent'
import { useClientPagedList } from './useClientPagedList'
import { LIST_PAGE_SIZE } from './listPaginationModel'
import { m } from '@/i18n'
import { useExclusiveOperation } from '@/hooks/useExclusiveOperation'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'
import { useCan } from '@/auth/permissionContext'

type ArchivedEntity = ArchiveRecoveryRow['entity']

const entityHeadings: Record<ArchivedEntity, () => string> = {
  resources: () => m.list_resources_archived_heading(),
  clients: () => m.list_clients_archived_heading(),
  projects: () => m.list_projects_archived_heading(),
  activities: () => m.list_activities_archived_heading(),
}

const resourceArchivedGroups: readonly {
  key: 'studio' | 'supplementary' | 'external' | 'placeholders'
  heading: () => string
}[] = [
  { key: 'studio', heading: () => m.list_resources_archived_studio_heading() },
  { key: 'supplementary', heading: () => m.list_resources_archived_supplementary_heading() },
  { key: 'external', heading: () => m.list_resources_archived_external_heading() },
  { key: 'placeholders', heading: () => m.list_resources_archived_placeholders_heading() },
]

/** One archived row as the list renders it. */
interface ArchivedRowView {
  id: string
  name: string
  /** A resource's job title, included by the server only for roles with `members:manage`. */
  detail?: string
  /** Why an active row is hidden, and where its archived parent can be restored. */
  ancestor?: { message: string; href?: string }
  restorable: boolean
  anonymisable: boolean
}

interface ArchivedGroupView {
  key: string
  heading: string
  rows: ArchivedRowView[]
}

interface ArchivedRowActions {
  busy: boolean
  onRestore: (row: ArchivedRowView) => void
  onAnonymise?: (row: ArchivedRowView) => void
}

function ArchivedRow({
  row,
  busy,
  onRestore,
  onAnonymise,
}: { row: ArchivedRowView } & ArchivedRowActions) {
  return (
    <Item
      id={`archived-${row.id}`}
      size="sm"
      role="listitem"
      data-testid="archived-row"
      className="rounded-none"
    >
      <ItemContent className="min-w-0">
        <span className="font-medium">{row.name}</span>
        {row.detail !== undefined && (
          <span className="text-sm text-muted-foreground">{row.detail}</span>
        )}
        {row.ancestor && (
          <span className="text-xs text-muted-foreground">{row.ancestor.message}</span>
        )}
      </ItemContent>
      <ItemActions>
        {row.restorable && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            aria-label={m.settings_archived_restore_aria({ name: row.name })}
            onClick={() => onRestore(row)}
          >
            {m.settings_archived_restore()}
          </Button>
        )}
        {row.ancestor?.href && (
          <Button
            size="sm"
            variant="outline"
            render={<Link to={row.ancestor.href}>{m.list_archived_restore_parent()}</Link>}
          />
        )}
        {row.anonymisable && onAnonymise && (
          <Button
            size="sm"
            variant="danger-soft"
            disabled={busy}
            aria-label={m.settings_archived_anonymise_aria({ name: row.name })}
            onClick={() => onAnonymise(row)}
          >
            {m.settings_archived_anonymise()}
          </Button>
        )}
      </ItemActions>
    </Item>
  )
}

// Each archived heading pages and searches its own rows.
function ArchivedRows({
  rows,
  name,
  ...actions
}: { rows: ArchivedRowView[]; name: string } & ArchivedRowActions) {
  const list = useClientPagedList(rows, (row) => row.name)
  // "Restore parent" links to `#archived-<id>`: show the page holding that row once it is listed.
  const { hash } = window.location
  const [shownHash, setShownHash] = useState('')
  if (hash !== shownHash) {
    const index = rows.findIndex((row) => `#archived-${encodeURIComponent(row.id)}` === hash)
    if (index >= 0) {
      setShownHash(hash)
      list.setSearch('')
      list.setPage(Math.floor(index / LIST_PAGE_SIZE) + 1)
    }
  }
  return (
    <ClientPagedListContent list={list} name={name}>
      {(pageRows) => (
        <ItemGroup className="rounded-md border bg-card">
          {pageRows.map((row, index) => (
            <Fragment key={row.id}>
              {index > 0 && <ItemSeparator />}
              <ArchivedRow row={row} {...actions} />
            </Fragment>
          ))}
        </ItemGroup>
      )}
    </ClientPagedListContent>
  )
}

/** Resources are listed by group with a heading each; other entities under one heading. */
function ArchivedList({
  entity,
  rows,
  groups,
  className,
  children,
  ...actions
}: {
  entity: ArchivedEntity
  rows: ArchivedRowView[]
  groups: ArchivedGroupView[]
  className: string
  children?: React.ReactNode
} & ArchivedRowActions) {
  return (
    <section className={className} data-testid={`archived-${entity}-section`}>
      {entity === 'resources' ? (
        groups.map((group) => (
          <section
            key={group.key}
            className="space-y-3"
            data-testid={`archived-resources-${group.key}-group`}
          >
            <h2 className="text-lg font-semibold">
              {group.heading} ({group.rows.length})
            </h2>
            <ArchivedRows rows={group.rows} name={group.heading} {...actions} />
          </section>
        ))
      ) : (
        <>
          <h2 className="text-lg font-semibold">
            {entityHeadings[entity]()} ({rows.length})
          </h2>
          <ArchivedRows rows={rows} name={entityHeadings[entity]()} {...actions} />
        </>
      )}
      {children}
    </section>
  )
}

function toRecoveryRowView(row: ArchiveRecoveryRow, mayAnonymise: boolean): ArchivedRowView {
  return {
    id: row.id,
    name: row.label,
    ...(row.entity === 'resources' && row.detail !== undefined ? { detail: row.detail } : {}),
    ...(row.parent
      ? {
          ancestor: {
            message: m.list_hidden_by_archived_parent({
              type:
                row.parent.entity === 'clients'
                  ? m.settings_archived_type_clients()
                  : m.settings_archived_type_projects(),
              name: row.parent.label,
            }),
            href: `/${row.parent.entity}#archived-${encodeURIComponent(row.parent.id)}`,
          },
        }
      : {}),
    restorable: row.archived,
    anonymisable: row.archived && row.entity === 'resources' && mayAnonymise,
  }
}

/**
 * Renders archived rows from the role-projected archive recovery read. Editors receive identity
 * fields and restore controls; Owners and Admins also receive resource job titles and anonymise
 * controls when permitted.
 */
export function ArchiveRecoverySection({ entity }: { entity: ArchivedEntity }) {
  const { data, error } = useArchiveRecovery()
  const actions = useLifecycleOperations()
  const [anonymising, setAnonymising] = useState<{
    companyId: string | null
    id: string
    name: string
  } | null>(null)
  const mayAnonymise = useCan('resources:anonymise')
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  if (anonymising && anonymising.companyId !== activeCompanyId) setAnonymising(null)
  const { busy, run, locked } = useExclusiveOperation()
  const setNotice = useStore((state) => state.setNotice)
  const recoveryRows = data?.rows.filter((row) => row.entity === entity) ?? []
  if (error) return <p role="alert">{error}</p>
  if (!recoveryRows.length) return null
  const rows = recoveryRows.map((row) => toRecoveryRowView(row, mayAnonymise))
  const groups = resourceArchivedGroups
    .map((group) => ({
      key: group.key,
      heading: group.heading(),
      rows: recoveryRows
        .filter((row) => row.entity === 'resources' && row.group === group.key)
        .map((row) => toRecoveryRowView(row, mayAnonymise)),
    }))
    .filter((group) => group.rows.length > 0)
  const onAnonymise = (row: ArchivedRowView) => {
    if (entity !== 'resources' || !mayAnonymise || locked()) return
    setAnonymising({ companyId: activeCompanyId, id: row.id, name: row.name })
  }
  return (
    <ArchivedList
      entity={entity}
      rows={rows}
      groups={groups}
      className={`mt-8 ${entity === 'resources' ? 'space-y-8' : 'space-y-3'}`}
      busy={busy}
      onRestore={(row) =>
        run(
          () => actions.restore(entity, row.id),
          (failure) => setNotice(resolveErrorMessage(failure), 'error')
        )
      }
      {...(mayAnonymise ? { onAnonymise } : {})}
    >
      {anonymising && (
        <ConfirmDialog
          title={m.settings_archived_anonymise_title()}
          message={m.settings_archived_anonymise_message({ name: anonymising.name })}
          confirmLabel={m.settings_archived_anonymise()}
          onConfirm={() => {
            run(
              () => actions.anonymise(anonymising.id),
              (failure) => setNotice(resolveErrorMessage(failure), 'error')
            )
            setAnonymising(null)
          }}
          onCancel={() => setAnonymising(null)}
        />
      )}
    </ArchivedList>
  )
}

/** Renders archived records for roles that can write, using the role-projected archive read. */
export function ArchivedEntitySection({ entity }: { entity: ArchivedEntity }) {
  const mayWrite = useCan('planning:write')
  if (!mayWrite) return null
  return <ArchiveRecoverySection entity={entity} />
}
