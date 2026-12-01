import { Fragment, useMemo, useState } from 'react'
import { resolveLifecycleStatus } from '@capacitylens/shared/domain/lifecycle'
import type { ArchiveRecoveryRow } from '@capacitylens/shared/domain/lifecycle'
import type { Resource } from '@capacitylens/shared/types/entities'
import { Link } from 'react-router'
import { useArchiveRecovery } from '@/hooks/useArchiveRecovery'
import { useInactiveCompanyData } from '@/hooks/useInactiveCompanyData'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { Button } from '@/components/ui/button'
import { Item, ItemActions, ItemContent, ItemGroup, ItemSeparator } from '@/components/ui/item'
import { ConfirmDialog } from './dialogs'
import { m } from '@/i18n'
import { useExclusiveOperation } from '@/hooks/useExclusiveOperation'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'
import { useCan } from '@/auth/permissionContext'
import {
  buildArchivedRows,
  buildResourceArchivedGroups,
  entityConfig,
  resolveRowName,
  resourceArchivedGroups,
} from './archivedEntityRows'
import type { ArchivedEntity, ArchivedRowModel, LifecycleRow } from './archivedEntityRows'

// The full inactive browser and the recovery-only list render the same rows and headings; they
// differ only in where the rows come from and which actions a row offers.

/** One archived row as the list renders it. */
interface ArchivedRowView {
  id: string
  name: string
  /** A resource's job title, shown under its name in the full inactive browser. */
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

function ArchivedRows({ rows, ...actions }: { rows: ArchivedRowView[] } & ArchivedRowActions) {
  return (
    <ItemGroup className="rounded-md border bg-card">
      {rows.map((row, index) => (
        <Fragment key={row.id}>
          {index > 0 && <ItemSeparator />}
          <ArchivedRow row={row} {...actions} />
        </Fragment>
      ))}
    </ItemGroup>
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
            <ArchivedRows rows={group.rows} {...actions} />
          </section>
        ))
      ) : (
        <>
          <h2 className="text-lg font-semibold">
            {entityConfig[entity].heading()} ({rows.length})
          </h2>
          <ArchivedRows rows={rows} {...actions} />
        </>
      )}
      {children}
    </section>
  )
}

function toPrivilegedRowView(
  entity: ArchivedEntity,
  { row, ancestor }: ArchivedRowModel,
  mayAnonymise: boolean
): ArchivedRowView {
  // A row hidden only by an archived ancestor is restored through that ancestor.
  const restorable = !ancestor || resolveLifecycleStatus(row) === 'archived'
  return {
    id: row.id,
    name: resolveRowName(row),
    ...(entity === 'resources' ? { detail: (row as Resource).jobTitle } : {}),
    ...(ancestor
      ? {
          ancestor: {
            message: ancestor.message,
            ...(ancestor.href ? { href: ancestor.href } : {}),
          },
        }
      : {}),
    restorable,
    anonymisable: restorable && entity === 'resources' && mayAnonymise,
  }
}

/** Shows archived records only when the current role can view inactive data. */
function PrivilegedArchivedEntitySection({ entity }: { entity: ArchivedEntity }) {
  const { data, mayViewInactive } = useInactiveCompanyData()
  const actions = useLifecycleOperations()
  const [anonymising, setAnonymising] = useState<{
    companyId: string | null
    row: LifecycleRow
  } | null>(null)
  const mayAnonymise = useCan('resources:anonymise')
  const setNotice = useStore((state) => state.setNotice)
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  if (anonymising && anonymising.companyId !== activeCompanyId) setAnonymising(null)
  const { busy, run, locked } = useExclusiveOperation()
  const models = useMemo(() => (data ? buildArchivedRows(data, entity) : []), [data, entity])
  const rowsById = useMemo(
    () => new Map(models.map((model) => [model.row.id, model.row])),
    [models]
  )
  const rows = models.map((model) => toPrivilegedRowView(entity, model, mayAnonymise))
  const groups =
    entity === 'resources'
      ? buildResourceArchivedGroups(models).map((group) => ({
          key: group.key,
          heading: group.heading(),
          rows: group.rows.map((model) => toPrivilegedRowView(entity, model, mayAnonymise)),
        }))
      : []

  const onRestore = (row: ArchivedRowView) =>
    run(
      () => actions.restore(entity, row.id),
      (error) => setNotice(resolveErrorMessage(error), 'error')
    )
  const onAnonymise = (row: ArchivedRowView) => {
    const target = rowsById.get(row.id)
    if (!target || entity !== 'resources' || !mayAnonymise || locked()) return
    setAnonymising({ companyId: activeCompanyId, row: target })
  }

  if (!mayViewInactive || !data || rows.length === 0) return null
  return (
    <ArchivedList
      entity={entity}
      rows={rows}
      groups={groups}
      className={`mt-8 ${entity === 'resources' ? 'space-y-8' : 'space-y-3'}`}
      busy={busy}
      onRestore={onRestore}
      onAnonymise={onAnonymise}
    >
      {anonymising && (
        <ConfirmDialog
          title={m.settings_archived_anonymise_title()}
          message={m.settings_archived_anonymise_message({ name: resolveRowName(anonymising.row) })}
          confirmLabel={m.settings_archived_anonymise()}
          onConfirm={() => {
            run(
              () => actions.anonymise(anonymising.row.id),
              (error) => setNotice(resolveErrorMessage(error), 'error')
            )
            setAnonymising(null)
          }}
          onCancel={() => setAnonymising(null)}
        />
      )}
    </ArchivedList>
  )
}

function toRecoveryRowView(row: ArchiveRecoveryRow): ArchivedRowView {
  return {
    id: row.id,
    name: row.label,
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
    anonymisable: false,
  }
}

/** Shows only identity labels and existing typed restore actions, without inactive details. */
export function ArchiveRecoverySection({ entity }: { entity: ArchiveRecoveryRow['entity'] }) {
  const { data, error } = useArchiveRecovery()
  const actions = useLifecycleOperations()
  const { busy, run } = useExclusiveOperation()
  const setNotice = useStore((state) => state.setNotice)
  const recoveryRows = data?.rows.filter((row) => row.entity === entity) ?? []
  if (error) return <p role="alert">{error}</p>
  if (!recoveryRows.length) return null
  const groups = resourceArchivedGroups
    .map((group) => ({
      key: group.key,
      heading: group.heading(),
      rows: recoveryRows
        .filter((row) => row.entity === 'resources' && row.group === group.key)
        .map(toRecoveryRowView),
    }))
    .filter((group) => group.rows.length > 0)
  return (
    <ArchivedList
      entity={entity}
      rows={recoveryRows.map(toRecoveryRowView)}
      groups={groups}
      className="mt-8 space-y-3"
      busy={busy}
      onRestore={(row) =>
        run(
          () => actions.restore(entity, row.id),
          (failure) => setNotice(resolveErrorMessage(failure), 'error')
        )
      }
    />
  )
}

/** Keeps the full inactive browser privileged while Editors receive recovery identities only. */
export function ArchivedEntitySection({ entity }: { entity: ArchivedEntity }) {
  const mayViewInactive = useCan('members:manage')
  const mayWrite = useCan('planning:write')
  if (mayViewInactive) return <PrivilegedArchivedEntitySection entity={entity} />
  if (mayWrite) return <ArchiveRecoverySection entity={entity} />
  return null
}
