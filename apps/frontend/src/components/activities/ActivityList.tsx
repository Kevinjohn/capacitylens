import { SectionLinks, SectionPanel } from '@/components/common/SectionLinks'
import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { EmptyState } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import type { ClientPagedList } from '@/components/common/useClientPagedList'
import { LIST_PAGE_SIZE } from '@/components/common/listPaginationModel'
import { ActivityForm } from './ActivityForm'
import type { Activity, ActivityKind } from '@capacitylens/shared/types/entities'
import { m, useLocale } from '@/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useRevealSavedSection } from '@/components/common/useRevealSavedSection'
import { ClipboardCheck } from 'lucide-react'
import { buildActivityListModel } from './activityListModel'
import { useStore } from '@/store/useStore'
import { isShownByPlanningState } from '@/data/planning/planningNotices'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { ArchivedEntitySection } from '@/components/common/ArchivedEntitySection'
import { buildArchiveImpactNotice } from '@/lib/archiveImpactCopy'

interface BoxInput {
  rows: Activity[]
  empty: string
  testid: string
  description: string
}

interface ActivityRowsProps {
  rows: Activity[]
  testid?: string
  selectedActivityId?: string
  selectedRowRef: React.RefObject<HTMLDivElement | null>
  onEdit: (activity: Activity) => void
  onArchive: (activity: Activity) => void
}

function ActivityRows({
  rows,
  testid,
  selectedActivityId,
  selectedRowRef,
  onEdit,
  onArchive,
}: ActivityRowsProps) {
  return (
    <EntityRows
      removal="archive"
      rows={rows}
      rowTestId="activity-row"
      embedded={testid === undefined}
      {...(testid === undefined ? {} : { groupTestId: testid })}
      rowProps={(activity) => {
        const selected = activity.id === selectedActivityId
        return {
          'ref': selected ? selectedRowRef : undefined,
          'aria-current': selected ? 'location' : undefined,
          'tabIndex': selected ? -1 : undefined,
        }
      }}
      renderContent={(activity) => <span className="font-medium">{activity.name}</span>}
      editLabel={(activity) => m.list_edit_aria({ name: activity.name })}
      removeLabel={(activity) => m.list_activities_archive_aria({ name: activity.name })}
      onEdit={onEdit}
      onRemove={onArchive}
    />
  )
}

type RenderRows = (rows: Activity[], testid?: string) => React.ReactNode

interface SectionProps {
  /** The section's visible heading, which names its search field and page navigation. */
  name: string
  selectedActivityId: string | undefined
  renderRows: RenderRows
}

// A newly selected activity in this section clears its search and shows the page holding the row,
// adjusting state during render so the row is mounted when ActivityList focuses it.
function useSelectedActivityPage<T>(
  list: ClientPagedList<T>,
  rows: readonly T[],
  activityOf: (row: T) => Activity,
  selectedActivityId: string | undefined
) {
  const [shownSelection, setShownSelection] = useState<string>()
  if (selectedActivityId === undefined || selectedActivityId === shownSelection) return
  const index = rows.findIndex((row) => activityOf(row).id === selectedActivityId)
  if (index === -1) return
  setShownSelection(selectedActivityId)
  list.setSearch('')
  list.setPage(Math.floor(index / LIST_PAGE_SIZE) + 1)
}

const activityItself = (activity: Activity) => activity

function ActivityBox({
  rows,
  empty,
  testid,
  description,
  name,
  selectedActivityId,
  renderRows,
}: BoxInput & SectionProps) {
  const list = useClientPagedList(rows, (activity) => activity.name)
  useSelectedActivityPage(list, rows, activityItself, selectedActivityId)
  if (rows.length === 0) {
    return (
      <EmptyState icon={ClipboardCheck} description={description}>
        {empty}
      </EmptyState>
    )
  }
  return (
    <ClientPagedListContent list={list} name={name}>
      {(pageRows) => renderRows(pageRows, testid)}
    </ClientPagedListContent>
  )
}

type ClientGroup = ReturnType<typeof buildActivityListModel>['clients'][number]
type ProjectGroup = ClientGroup['projects'][number]

/** One project-specific activity with the client and project it is listed under. */
interface ProjectActivityRow {
  client: ClientGroup
  project: ProjectGroup
  activity: Activity
}

// Pages count activities, not clients, so one large client cannot make a page unbounded.
const buildProjectActivityRows = (clients: ClientGroup[]): ProjectActivityRow[] =>
  clients.flatMap((client) =>
    client.projects.flatMap((project) =>
      project.activities.map((activity) => ({ client, project, activity }))
    )
  )

// A client or project whose activities continue on the next page keeps its heading on both pages.
function buildPageClients(rows: ProjectActivityRow[]): ClientGroup[] {
  const clients: ClientGroup[] = []
  let pageClient: ClientGroup | undefined
  let pageProject: ProjectGroup | undefined
  for (const { client, project, activity } of rows) {
    if (pageClient?.key !== client.key) {
      pageClient = { ...client, projects: [] }
      pageProject = undefined
      clients.push(pageClient)
    }
    if (pageProject?.key !== project.key) {
      pageProject = { ...project, activities: [] }
      pageClient.projects.push(pageProject)
    }
    pageProject.activities.push(activity)
  }
  return clients
}

const projectActivityOf = (row: ProjectActivityRow) => row.activity

function ProjectActivities({
  clients,
  name,
  selectedActivityId,
  renderRows,
}: SectionProps & { clients: ClientGroup[] }) {
  const rows = useMemo(() => buildProjectActivityRows(clients), [clients])
  // Searching also matches the client and project names the activity is listed under.
  const list = useClientPagedList(rows, ({ client, project, activity }) =>
    [activity.name, project.name, client.name].join('\n')
  )
  useSelectedActivityPage(list, rows, projectActivityOf, selectedActivityId)
  if (clients.length === 0) {
    return (
      <EmptyState icon={ClipboardCheck} description={m.list_activities_project_empty_desc()}>
        {m.list_activities_project_empty()}
      </EmptyState>
    )
  }
  return (
    <ClientPagedListContent list={list} name={name}>
      {(pageRows) => (
        <ProjectActivityGroups clients={buildPageClients(pageRows)} renderRows={renderRows} />
      )}
    </ClientPagedListContent>
  )
}

function ProjectActivityGroups({
  clients,
  renderRows,
}: {
  clients: ClientGroup[]
  renderRows: RenderRows
}) {
  return (
    <div data-testid="project-specific-activities" className="divide-y rounded-lg border bg-card">
      {clients.map((client) => (
        <section key={client.key}>
          <h3 className="bg-muted/50 px-3 py-2 text-sm font-semibold wrap-anywhere">
            {client.name}
          </h3>
          <div className="divide-y">
            {client.projects.map((project) => (
              <section
                key={project.key}
                className="grid items-start sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
              >
                <h4 className="px-3 pt-2.5 text-sm font-medium wrap-anywhere sm:pb-2.5">
                  {project.name}
                </h4>
                {renderRows(project.activities)}
              </section>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

interface ActivitySectionsProps {
  model: ReturnType<typeof buildActivityListModel>
  selectedActivityId: string | undefined
  renderRows: RenderRows
}

function ActivitySections({ model, selectedActivityId, renderRows }: ActivitySectionsProps) {
  const sections = model.kindOrder.map((kind) => ({
    kind,
    id: `activities-${kind}`,
    label: {
      internal: m.list_activities_internal_heading(),
      allProjects: m.list_activities_all_projects_heading(),
      project: m.list_activities_project_heading(),
    }[kind],
  }))
  return (
    <SectionLinks label={m.list_activities_sections()} sections={sections}>
      {sections.map(({ kind, id, label: name }) => {
        const section = { name, selectedActivityId, renderRows }
        return (
          <SectionPanel id={id} key={kind}>
            <div className="mb-3 flex items-center justify-between">
              <h2 id={id} tabIndex={-1} className="scroll-mt-4 text-base font-semibold">
                {name}
              </h2>
            </div>
            {kind === 'internal' && (
              <ActivityBox
                {...section}
                rows={model.internal}
                empty={m.list_activities_internal_empty()}
                testid="internal-activities"
                description={m.list_activities_empty_desc()}
              />
            )}
            {kind === 'allProjects' && (
              <ActivityBox
                {...section}
                rows={model.crossProject}
                empty={m.list_activities_all_projects_empty()}
                testid="cross-project-activities"
                description={m.list_activities_all_projects_empty_desc()}
              />
            )}
            {kind === 'project' && <ProjectActivities {...section} clients={model.clients} />}
          </SectionPanel>
        )
      })}
    </SectionLinks>
  )
}

/** Lists scoped activities with selection and editing actions. */
export function ActivityList({ selectedActivityId }: { selectedActivityId?: string }) {
  const { hash } = useLocation()
  const revealSection = useRevealSavedSection()
  const initialKind: ActivityKind =
    hash === '#activities-internal'
      ? 'internal'
      : hash === '#activities-allProjects'
        ? 'allProjects'
        : 'project'
  const revealActivityKind = (kind: ActivityKind) => {
    if (!hash.startsWith('#activities-')) return
    revealSection(`#activities-${kind}`)
  }
  const data = useActiveScopedData()
  const activities = data.activities
  const projects = data.projects
  const clients = data.clients
  const deleteActivity = useStore((state) => state.deleteActivity)
  const setNotice = useStore((state) => state.setNotice)
  const { dialog, create, edit, confirm, close } = useEntityListState<Activity>()
  const selectedRowRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    selectedRowRef.current?.focus()
  }, [selectedActivityId, activities])

  const activeLocale = useLocale()
  const activityList = useMemo(() => {
    void activeLocale
    return buildActivityListModel({
      activities,
      projects,
      clients,
      unavailableClient: m.list_activities_unavailable_client(),
      unavailableProject: m.list_activities_unavailable_project(),
    })
  }, [activities, activeLocale, clients, projects])

  const renderRows: RenderRows = (rows, testid) => (
    <ActivityRows
      rows={rows}
      {...(testid === undefined ? {} : { testid })}
      {...(selectedActivityId === undefined ? {} : { selectedActivityId })}
      selectedRowRef={selectedRowRef}
      onEdit={edit}
      onArchive={confirm}
    />
  )
  const archiveActivity = (activity: Activity) =>
    deleteActivity(activity.id).then(
      (receipt) => {
        const notice = receipt?.archived
          ? buildArchiveImpactNotice('activities', receipt.archived)
          : null
        if (notice) setNotice(notice)
      },
      (error: unknown) => {
        if (!isShownByPlanningState(error)) setNotice(resolveErrorMessage(error), 'error')
      }
    )

  return (
    <ArchivedEntitySection
      entity="activities"
      title={m.list_activities_title()}
      addLabel={m.list_activities_add()}
      onAdd={create}
    >
      <ActivitySections
        model={activityList}
        selectedActivityId={selectedActivityId}
        renderRows={renderRows}
      />

      {dialog.kind === 'creating' && (
        <ActivityForm initialKind={initialKind} onSaved={revealActivityKind} onClose={close} />
      )}
      {dialog.kind === 'editing' && (
        <ActivityForm
          key={dialog.item.id}
          activity={dialog.item}
          onSaved={revealActivityKind}
          onClose={close}
        />
      )}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.item.id}
          item={dialog.item}
          removal="archive"
          title={m.list_activities_archive_title()}
          message={m.list_activities_archive_message({ name: dialog.item.name })}
          remove={archiveActivity}
          onClose={close}
        />
      )}
    </ArchivedEntitySection>
  )
}
