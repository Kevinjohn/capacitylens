import { Fragment, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ArchiveRecoveryRow } from '@capacitylens/shared/domain/lifecycle'
import { Link, useLocation, useNavigate } from 'react-router'
import { SectionLinks, SectionPanel } from './SectionLinks'
import { SectionNav } from '@/components/common/SectionNav'
import { ListPage } from './ListPage'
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
      tabIndex={-1}
      id={`archived-${row.id}`}
      size="sm"
      role="listitem"
      data-testid="archived-row"
      className="rounded-none px-3 hover:bg-accent/30 focus-within:bg-accent/30"
    >
      <ItemContent className="min-w-0 wrap-anywhere">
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
  target,
  ...actions
}: { rows: ArchivedRowView[]; name: string; target: ArchiveTarget | null } & ArchivedRowActions) {
  const list = useClientPagedList(rows, (row) => row.name)
  // "Restore parent" links to `#archived-<id>`: show the page holding that row once it is listed.
  const [shownTarget, setShownTarget] = useState<ArchiveTarget | null>(null)
  useEffect(() => {
    if (shownTarget) document.getElementById(`archived-${shownTarget.id}`)?.focus()
  }, [shownTarget])
  if (target && (target.locationKey !== shownTarget?.locationKey || target.id !== shownTarget.id)) {
    const index = rows.findIndex((row) => row.id === target.id)
    if (index >= 0) {
      setShownTarget(target)
      list.setSearch('')
      list.setPage(Math.floor(index / LIST_PAGE_SIZE) + 1)
    }
  }
  return (
    <ClientPagedListContent list={list} name={name}>
      {(pageRows) => (
        <ItemGroup className="rounded-lg border bg-card">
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
  target,
  children,
  ...actions
}: {
  entity: ArchivedEntity
  rows: ArchivedRowView[]
  groups: ArchivedGroupView[]
  target: ArchiveTarget | null
  children?: ReactNode
} & ArchivedRowActions) {
  return (
    <section
      className={entity === 'resources' ? undefined : 'space-y-3'}
      data-testid={`archived-${entity}-section`}
    >
      {entity === 'resources' ? (
        <SectionLinks
          label={m.list_resources_archived_heading()}
          sections={groups.map((group) => ({
            id: `archive-group-${group.key}`,
            label: group.heading,
          }))}
        >
          {groups.map((group) => (
            <SectionPanel id={`archive-group-${group.key}`} key={group.key}>
              <section className="space-y-3" data-testid={`archived-resources-${group.key}-group`}>
                <h2
                  tabIndex={-1}
                  id={`archive-group-${group.key}`}
                  className="scroll-mt-4 text-base font-semibold"
                >
                  {group.heading} ({group.rows.length})
                </h2>
                <ArchivedRows rows={group.rows} name={group.heading} target={target} {...actions} />
              </section>
            </SectionPanel>
          ))}
        </SectionLinks>
      ) : (
        <>
          <h2 className="text-base font-semibold">
            {entityHeadings[entity]()} ({rows.length})
          </h2>
          <ArchivedRows rows={rows} name={entityHeadings[entity]()} target={target} {...actions} />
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
function ArchivedEntityView({
  entity,
  recoveryRows,
  target,
}: {
  entity: ArchivedEntity
  recoveryRows: ArchiveRecoveryRow[]
  target: ArchiveTarget | null
}) {
  const actions = useLifecycleOperations()
  const [anonymising, setAnonymising] = useState<{
    id: string
    name: string
  } | null>(null)
  const mayAnonymise = useCan('resources:anonymise')
  const { busy, run, locked } = useExclusiveOperation()
  const setNotice = useStore((state) => state.setNotice)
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
    setAnonymising({ id: row.id, name: row.name })
  }
  return (
    <ArchivedList
      entity={entity}
      rows={rows}
      groups={groups}
      target={target}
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

type EntityView = 'active' | 'archived'

interface ArchiveTarget {
  locationKey: string
  id: string
}

interface ArchivedEntitySectionProps {
  entity: ArchivedEntity
  title: string
  description?: string
  addLabel?: string
  onAdd?: () => void
  children?: ReactNode
}

function ArchiveRecoverySection({ entity, children, onAdd, ...page }: ArchivedEntitySectionProps) {
  const { data, error } = useArchiveRecovery()
  const { hash, key, search } = useLocation()
  const navigate = useNavigate()
  const rows = error ? [] : (data?.rows.filter((row) => row.entity === entity) ?? [])
  const [view, setView] = useState<EntityView>('active')
  const [openedLink, setOpenedLink] = useState<string | null>(null)
  const activeContent = useRef<HTMLDivElement>(null)
  const archiveWasVisible = useRef(false)
  const archiveEmptied = !error && data !== null && rows.length === 0

  const linkedRow = rows.find((row) => hash === `#archived-${encodeURIComponent(row.id)}`)
  const linkedGroup = rows.some(
    (row) => row.entity === 'resources' && hash === `#archive-group-${row.group}`
  )
  const link = key + hash
  const target = linkedRow ? { locationKey: key, id: linkedRow.id } : null
  if ((linkedRow || linkedGroup) && openedLink !== link) {
    setOpenedLink(link)
    setView('archived')
  } else if (view === 'archived' && archiveEmptied) {
    setView('active')
  }

  const showArchive = view === 'archived' && !archiveEmptied
  useEffect(() => {
    if (archiveWasVisible.current && archiveEmptied) activeContent.current?.focus()
    archiveWasVisible.current = showArchive
  }, [archiveEmptied, showArchive])

  function changeView(next: EntityView) {
    setView(next)
    if (hash) void navigate({ search, hash: '' }, { replace: true })
  }

  const add =
    onAdd &&
    (() => {
      setView('active')
      if (hash.startsWith('#archived-') || hash.startsWith('#archive-group-')) {
        void navigate({ search, hash: '' }, { replace: true })
      }
      onAdd()
    })

  return (
    <ListPage {...page} {...(add ? { onAdd: add } : {})}>
      <SectionNav
        label={m.list_entity_view_label()}
        value={view}
        options={
          rows.length > 0 || showArchive
            ? [
                { value: 'active', label: m.list_entity_view_active() },
                { value: 'archived', label: m.list_entity_view_archived() },
              ]
            : []
        }
        onChange={changeView}
      >
        <div
          hidden={showArchive}
          ref={activeContent}
          tabIndex={-1}
          role="region"
          aria-label={m.list_entity_view_active()}
        >
          {children}
        </div>
        {error && <p role="alert">{error}</p>}
        {showArchive && !error && !data && <p role="status">{m.app_loading()}</p>}
        {showArchive && rows.length > 0 && (
          <ArchivedEntityView entity={entity} recoveryRows={rows} target={target} />
        )}
      </SectionNav>
    </ListPage>
  )
}

/** Switches between active and role-projected archive recovery views. */
export function ArchivedEntitySection({ entity, ...page }: ArchivedEntitySectionProps) {
  const mayWrite = useCan('planning:write')
  const companyId = useStore((state) => state.activeCompanyId)
  if (!mayWrite) return <ListPage {...page} />
  return <ArchiveRecoverySection key={companyId} entity={entity} {...page} />
}
