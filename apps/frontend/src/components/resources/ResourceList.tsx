import { useState } from 'react'
import type { Resource, ResourceKind } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { useEntityListState } from '@/hooks/useEntityListState'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { resolveResourceDisplayName } from '@/lib/metadata'
import { ListPage } from '@/components/common/ui'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ExternalForm } from '@/components/external/ExternalForm'
import { ResourceForm } from './ResourceForm'
import { ResourceListContent } from './ResourceListContent'
import { useResourceListModel } from './useResourceListModel'
import { ArchivedEntitySection } from '@/components/common/ArchivedEntitySection'

/** Shows scoped people and external resources using the resource list model. */
export function ResourceList() {
  const model = useResourceListModel()
  const { archive } = useLifecycleOperations()
  const { editing, setEditing, confirming, setConfirming } = useEntityListState<Resource>()
  const externalState = useEntityListState<Resource>()
  const [creatingKind, setCreatingKind] = useState<ResourceKind | null>(null)
  return (
    <ListPage
      title={m.list_resources_title()}
      addLabel={m.list_resources_add()}
      onAdd={() => setCreatingKind('person')}
    >
      <ResourceListContent
        model={model}
        onAdd={setCreatingKind}
        onEdit={setEditing}
        onRequestArchive={setConfirming}
        onAddExternal={() => externalState.setCreating(true)}
        onEditExternal={externalState.setEditing}
        onRequestExternalArchive={externalState.setConfirming}
      />
      <ArchivedEntitySection entity="resources" />
      {creatingKind && <ResourceForm kind={creatingKind} onClose={() => setCreatingKind(null)} />}
      {editing && <ResourceForm resource={editing} onClose={() => setEditing(null)} />}
      {confirming && (
        <ConfirmRemoveDialog
          item={confirming}
          removal="archive"
          title={m.list_resources_archive_title()}
          message={m.list_resources_archive_message({
            name: resolveResourceDisplayName(confirming),
          })}
          remove={(resource) => archive('resources', resource.id)}
          onClose={() => setConfirming(null)}
        />
      )}
      {externalState.creating && <ExternalForm onClose={() => externalState.setCreating(false)} />}
      {externalState.editing && (
        <ExternalForm
          resource={externalState.editing}
          onClose={() => externalState.setEditing(null)}
        />
      )}
      {externalState.confirming && (
        <ConfirmRemoveDialog
          item={externalState.confirming}
          removal="archive"
          title={m.list_resources_archive_title()}
          message={m.list_resources_archive_message({
            name: externalState.confirming.name ?? externalState.confirming.jobTitle,
          })}
          remove={(resource) => archive('resources', resource.id)}
          onClose={() => externalState.setConfirming(null)}
        />
      )}
    </ListPage>
  )
}
