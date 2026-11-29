import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { EmptyState, ListPage } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ActivityForm } from './ActivityForm'
import type { Activity } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { Fragment, useEffect, useMemo, useRef } from 'react'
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
      rows={rows}
      rowTestId="activity-row"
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

function ActivityBox({
  rows,
  empty,
  testid,
  description,
  renderRows,
}: BoxInput & { renderRows: RenderRows }) {
  if (rows.length === 0) {
    return (
      <EmptyState icon={ClipboardCheck} description={description}>
        {empty}
      </EmptyState>
    )
  }
  return renderRows(rows, testid)
}

function ProjectActivities({
  clients,
  renderRows,
}: {
  clients: ReturnType<typeof buildActivityListModel>['clients']
  renderRows: RenderRows
}) {
  if (clients.length === 0) {
    return (
      <EmptyState icon={ClipboardCheck} description={m.list_activities_project_empty_desc()}>
        {m.list_activities_project_empty()}
      </EmptyState>
    )
  }
  return (
    <div data-testid="project-specific-activities" className="space-y-6">
      {clients.map((client) => (
        <section key={client.key} className="space-y-3">
          <h3 className="text-base font-semibold">{client.name}</h3>
          <div className="space-y-4">
            {client.projects.map((project) => (
              <section key={project.key} className="space-y-2">
                <h4 className="text-sm font-medium text-muted-foreground">{project.name}</h4>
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
  renderRows: RenderRows
}

function ActivitySections({ model, renderRows }: ActivitySectionsProps) {
  const renderBox = (input: BoxInput) => <ActivityBox {...input} renderRows={renderRows} />
  return model.kindOrder.map((kind, index) => {
    const headingClassName = `mb-4 flex items-center justify-between${index > 0 ? ' mt-8' : ''}`
    if (kind === 'internal') {
      return (
        <Fragment key={kind}>
          <div className={headingClassName}>
            <h2 className="text-lg font-semibold">{m.list_activities_internal_heading()}</h2>
          </div>
          {renderBox({
            rows: model.internal,
            empty: m.list_activities_internal_empty(),
            testid: 'internal-activities',
            description: m.list_activities_empty_desc(),
          })}
        </Fragment>
      )
    }
    if (kind === 'allProjects') {
      return (
        <Fragment key={kind}>
          <div className={headingClassName}>
            <h2 className="text-lg font-semibold">{m.list_activities_all_projects_heading()}</h2>
          </div>
          {renderBox({
            rows: model.crossProject,
            empty: m.list_activities_all_projects_empty(),
            testid: 'cross-project-activities',
            description: m.list_activities_all_projects_empty_desc(),
          })}
        </Fragment>
      )
    }
    return (
      <Fragment key={kind}>
        <div className={headingClassName}>
          <h2 className="text-lg font-semibold">{m.list_activities_project_heading()}</h2>
        </div>
        <ProjectActivities clients={model.clients} renderRows={renderRows} />
      </Fragment>
    )
  })
}

/** Lists scoped activities with selection and editing actions. */
export function ActivityList({ selectedActivityId }: { selectedActivityId?: string }) {
  const data = useActiveScopedData()
  const activities = data.activities
  const projects = data.projects
  const clients = data.clients
  const deleteActivity = useStore((state) => state.deleteActivity)
  const setNotice = useStore((state) => state.setNotice)
  const { creating, setCreating, editing, setEditing, confirming, setConfirming } =
    useEntityListState<Activity>()
  const selectedRowRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    selectedRowRef.current?.focus()
  }, [selectedActivityId, activities])

  const activityList = useMemo(
    () =>
      buildActivityListModel({
        activities,
        projects,
        clients,
        unavailableClient: m.list_activities_unavailable_client(),
        unavailableProject: m.list_activities_unavailable_project(),
      }),
    [activities, clients, projects]
  )

  const renderRows: RenderRows = (rows, testid) => (
    <ActivityRows
      rows={rows}
      {...(testid === undefined ? {} : { testid })}
      {...(selectedActivityId === undefined ? {} : { selectedActivityId })}
      selectedRowRef={selectedRowRef}
      onEdit={setEditing}
      onArchive={setConfirming}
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
    <ListPage
      title={m.list_activities_title()}
      addLabel={m.list_activities_add()}
      onAdd={() => setCreating(true)}
    >
      <ActivitySections model={activityList} renderRows={renderRows} />

      <ArchivedEntitySection entity="activities" />

      {creating && <ActivityForm onClose={() => setCreating(false)} />}
      {editing && <ActivityForm activity={editing} onClose={() => setEditing(null)} />}
      {confirming && (
        <ConfirmRemoveDialog
          item={confirming}
          removal="archive"
          title={m.list_activities_archive_title()}
          message={m.list_activities_archive_message({ name: confirming.name })}
          remove={archiveActivity}
          onClose={() => setConfirming(null)}
        />
      )}
    </ListPage>
  )
}
