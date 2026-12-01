import { useState } from 'react'
import type { Resource, ResourceKind } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { resolveResourceDisplayName } from '@/lib/metadata'
import { ListPage } from '@/components/common/ui'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ExternalForm } from '@/components/external/ExternalForm'
import { ResourceForm } from './ResourceForm'
import { ResourceListContent } from './ResourceListContent'
import { useResourceListModel } from './useResourceListModel'
import { ArchivedEntitySection } from '@/components/common/ArchivedEntitySection'

type ResourceDialog =
  | { kind: 'idle' }
  | { kind: 'creating'; resourceKind: ResourceKind }
  | { kind: 'editing'; resource: Resource }
  | { kind: 'confirming'; resource: Resource }

/** Shows scoped people and external resources using the resource list model. */
export function ResourceList() {
  const model = useResourceListModel()
  const { archive } = useLifecycleOperations()
  const [dialog, setDialog] = useState<ResourceDialog>({ kind: 'idle' })
  const create = (resourceKind: ResourceKind) => setDialog({ kind: 'creating', resourceKind })
  const edit = (resource: Resource) => setDialog({ kind: 'editing', resource })
  const confirm = (resource: Resource) => setDialog({ kind: 'confirming', resource })
  const close = () => setDialog((current) => (current === dialog ? { kind: 'idle' } : current))
  return (
    <ListPage
      title={m.list_resources_title()}
      addLabel={m.list_resources_add()}
      onAdd={() => create('person')}
    >
      <ResourceListContent
        model={model}
        onAdd={create}
        onEdit={edit}
        onRequestArchive={confirm}
        onAddExternal={() => create('external')}
        onEditExternal={edit}
        onRequestExternalArchive={confirm}
      />
      <ArchivedEntitySection entity="resources" />
      {dialog.kind === 'creating' &&
        (dialog.resourceKind === 'external' ? (
          <ExternalForm onClose={close} />
        ) : (
          <ResourceForm key={dialog.resourceKind} kind={dialog.resourceKind} onClose={close} />
        ))}
      {dialog.kind === 'editing' &&
        (dialog.resource.kind === 'external' ? (
          <ExternalForm key={dialog.resource.id} resource={dialog.resource} onClose={close} />
        ) : (
          <ResourceForm key={dialog.resource.id} resource={dialog.resource} onClose={close} />
        ))}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.resource.id}
          item={dialog.resource}
          removal="archive"
          title={m.list_resources_archive_title()}
          message={m.list_resources_archive_message({
            name:
              dialog.resource.kind === 'external'
                ? (dialog.resource.name ?? dialog.resource.jobTitle)
                : resolveResourceDisplayName(dialog.resource),
          })}
          remove={(resource) => archive('resources', resource.id)}
          onClose={close}
        />
      )}
    </ListPage>
  )
}
