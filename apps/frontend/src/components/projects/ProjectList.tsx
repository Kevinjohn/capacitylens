import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { ColorSwatch, EmptyState, ListPage } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ProjectForm } from './ProjectForm'
import type { Client, ID, Project } from '@capacitylens/shared/types/entities'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { m } from '@/i18n'
import { buildQuotedContextName } from '@capacitylens/shared/domain/privateNames'
import { resolveProjectColor } from '@capacitylens/shared/lib/color'
import { useMemo } from 'react'
import { Folder, Plus } from 'lucide-react'
import { createClientProjectDisplayNameComparator } from '@/lib/displayOrder'
import { ArchivedEntitySection } from '@/components/common/ArchivedEntitySection'

function buildProjectArchiveMessage(project: Project): string {
  const name = project.isPrivate === true ? buildQuotedContextName(project.name) : project.name
  return m.list_projects_archive_message({ name })
}

interface ProjectItemsProps {
  projects: Project[]
  clientsById: Map<ID, Client>
  onEdit: (project: Project) => void
  onArchive: (project: Project) => void
}

function ProjectItems({ projects, clientsById, onEdit, onArchive }: ProjectItemsProps) {
  return (
    <EntityRows
      rows={projects}
      rowTestId="project-row"
      contentClassName="flex-row items-center gap-2"
      renderContent={(project) => (
        <>
          <ColorSwatch color={resolveProjectColor(project, clientsById.get(project.clientId))} />
          <span className="font-medium">{project.name}</span>
          <span className="text-sm text-muted-foreground">
            · {clientsById.get(project.clientId)?.name ?? m.list_projects_no_client()}
          </span>
        </>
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

  const { archive } = useLifecycleOperations()
  const { creating, setCreating, editing, setEditing, confirming, setConfirming } =
    useEntityListState<Project>()

  return (
    <ListPage
      title={m.list_projects_title()}
      addLabel={m.list_projects_add()}
      onAdd={() => setCreating(true)}
    >
      {projects.length === 0 ? (
        <EmptyState
          icon={Folder}
          description={m.list_projects_empty_desc()}
          action={{
            label: m.list_projects_empty_action(),
            onClick: () => setCreating(true),
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_projects_empty()}
        </EmptyState>
      ) : (
        <ProjectItems
          projects={projects}
          clientsById={clientsById}
          onEdit={setEditing}
          onArchive={setConfirming}
        />
      )}

      <ArchivedEntitySection entity="projects" />

      {creating && <ProjectForm onClose={() => setCreating(false)} />}
      {editing && <ProjectForm project={editing} onClose={() => setEditing(null)} />}
      {confirming && (
        <ConfirmRemoveDialog
          item={confirming}
          removal="archive"
          title={m.list_projects_archive_title()}
          message={buildProjectArchiveMessage(confirming)}
          remove={(project) => archive('projects', project.id)}
          onClose={() => setConfirming(null)}
        />
      )}
    </ListPage>
  )
}
