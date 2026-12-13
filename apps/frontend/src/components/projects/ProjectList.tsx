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
      removal="archive"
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
