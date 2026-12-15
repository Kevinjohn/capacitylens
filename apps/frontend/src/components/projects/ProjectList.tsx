import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { ColorSwatch, EmptyState } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ProjectForm } from './ProjectForm'
import type { Client, ID, Project } from '@capacitylens/shared/types/entities'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { m } from '@/i18n'
import { buildQuotedContextName } from '@capacitylens/shared/domain/privateNames'
import { resolveProjectColor } from '@/lib/barColors'
import { useMemo } from 'react'
import { Folder, Plus } from 'lucide-react'
import { createClientProjectDisplayNameComparator } from '@/lib/displayOrder'
import { ArchivedEntitySection } from '@/components/common/ArchivedEntitySection'
import { useNavigate } from 'react-router'
import { useStore } from '@/store/useStore'
import { Button } from '@/components/ui/button'
import { CalendarDays } from 'lucide-react'

function buildProjectArchiveMessage(project: Project): string {
  const name = project.isPrivate === true ? buildQuotedContextName(project.name) : project.name
  return m.list_projects_archive_message({ name })
}

interface ProjectItemsProps {
  projects: Project[]
  clientsById: Map<ID, Client>
  onEdit: (project: Project) => void
  onArchive: (project: Project) => void
  onViewSchedule: (project: Project) => void
}

function ProjectItems({
  projects,
  clientsById,
  onEdit,
  onArchive,
  onViewSchedule,
}: ProjectItemsProps) {
  return (
    <EntityRows
      removal="archive"
      rows={projects}
      rowTestId="project-row"
      contentClassName="wrap-break-word"
      renderContent={(project) => (
        <div className="flex min-w-0 flex-col gap-0 sm:flex-row sm:items-center sm:gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0">
              <ColorSwatch
                color={resolveProjectColor(project, clientsById.get(project.clientId))}
              />
            </span>
            <span className="font-medium wrap-break-word">{project.name}</span>
          </div>
          <span className="pl-6 text-sm text-muted-foreground wrap-break-word sm:pl-0">
            {clientsById.get(project.clientId)?.name ?? m.list_projects_no_client()}
          </span>
        </div>
      )}
      renderLeadingActions={(project) => (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={m.list_project_schedule_aria({ name: project.name })}
          title={m.list_project_schedule_aria({ name: project.name })}
          onClick={() => onViewSchedule(project)}
        >
          <CalendarDays aria-hidden="true" />
        </Button>
      )}
      editLabel={(project) => m.list_edit_aria({ name: project.name })}
      removeLabel={(project) => m.list_projects_archive_aria({ name: project.name })}
      onEdit={onEdit}
      onRemove={onArchive}
    />
  )
}

/** Lists scoped projects with their available management actions. */
export function ProjectList() {
  const navigate = useNavigate()
  const setFilters = useStore((state) => state.setFilters)
  const clearFilters = useStore((state) => state.clearFilters)
  const data = useActiveScopedData()
  const clients = data.clients
  const projects = useMemo(
    () => [...data.projects].sort(createClientProjectDisplayNameComparator(clients)),
    [clients, data.projects]
  )
  const clientsById = useMemo(
    () => new Map(clients.map((client) => [client.id, client])),
    [clients]
  )

  // The client name is on the row too; the line break keeps a search from spanning both names.
  const list = useClientPagedList(
    projects,
    (project) => `${project.name}\n${clientsById.get(project.clientId)?.name ?? ''}`
  )

  const { archive } = useLifecycleOperations()
  const { dialog, create, edit, confirm, close } = useEntityListState<Project>()

  return (
    <ArchivedEntitySection
      entity="projects"
      title={m.list_projects_title()}
      addLabel={m.list_projects_add()}
      onAdd={create}
    >
      {projects.length === 0 ? (
        <EmptyState
          icon={Folder}
          description={m.list_projects_empty_desc()}
          action={{
            label: m.list_projects_empty_action(),
            onClick: create,
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_projects_empty()}
        </EmptyState>
      ) : (
        <ClientPagedListContent list={list} name={m.list_projects_title()}>
          {(rows) => (
            <ProjectItems
              projects={rows}
              clientsById={clientsById}
              onEdit={edit}
              onArchive={confirm}
              onViewSchedule={(project) => {
                clearFilters()
                setFilters({ clientId: project.clientId, projectId: project.id })
                void navigate('/')
              }}
            />
          )}
        </ClientPagedListContent>
      )}

      {dialog.kind === 'creating' && <ProjectForm onClose={close} />}
      {dialog.kind === 'editing' && (
        <ProjectForm key={dialog.item.id} project={dialog.item} onClose={close} />
      )}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.item.id}
          item={dialog.item}
          removal="archive"
          title={m.list_projects_archive_title()}
          message={buildProjectArchiveMessage(dialog.item)}
          remove={(project) => archive('projects', project.id)}
          onClose={close}
        />
      )}
    </ArchivedEntitySection>
  )
}
