import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { isBuiltinClient } from '@capacitylens/shared/data/internalClient'
import { ColorSwatch, EmptyState, ListPage } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ClientForm } from './ClientForm'
import type { Client } from '@capacitylens/shared/types/entities'
import { useLifecycleOperations } from '@/hooks/useLifecycleOperations'
import { m } from '@/i18n'
import { buildQuotedContextName } from '@capacitylens/shared/domain/privateNames'
import { useMemo } from 'react'
import { Briefcase, Plus } from 'lucide-react'
import { byName } from '@/lib/displayOrder'
import { ArchivedEntitySection } from '@/components/common/ArchivedEntitySection'

function buildClientArchiveMessage(client: Client): string {
  const name = client.isPrivate === true ? buildQuotedContextName(client.name) : client.name
  return m.list_clients_archive_message({ name })
}

interface ClientItemsProps {
  clients: Client[]
  onEdit: (client: Client) => void
  onArchive: (client: Client) => void
}

function ClientItems({ clients, onEdit, onArchive }: ClientItemsProps) {
  return (
    <EntityRows
      rows={clients}
      rowTestId="client-row"
      contentClassName="flex-row items-center gap-2"
      renderContent={(client) => (
        <>
          <ColorSwatch color={client.color} />
          {client.name}
        </>
      )}
      editLabel={(client) => m.list_edit_aria({ name: client.name })}
      removeLabel={(client) => m.list_clients_archive_aria({ name: client.name })}
      onEdit={onEdit}
      onRemove={onArchive}
    />
  )
}

/** Lists scoped clients while keeping the internal data anchor out of ordinary management. */
export function ClientList() {
  // The Internal client is a persisted bucket available to project and schedule selection, while ordinary client management hides it.
  const scoped = useActiveScopedData()
  const clients = useMemo(
    () => scoped.clients.filter((client) => !isBuiltinClient(client)).sort(byName),
    [scoped.clients]
  )

  const { archive } = useLifecycleOperations()
  const { creating, setCreating, editing, setEditing, confirming, setConfirming } =
    useEntityListState<Client>()

  return (
    <ListPage
      title={m.list_clients_title()}
      addLabel={m.list_clients_add()}
      onAdd={() => setCreating(true)}
    >
      {clients.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          description={m.list_clients_empty_desc()}
          action={{
            label: m.list_clients_empty_action(),
            onClick: () => setCreating(true),
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_clients_empty()}
        </EmptyState>
      ) : (
        <ClientItems clients={clients} onEdit={setEditing} onArchive={setConfirming} />
      )}

      <ArchivedEntitySection entity="clients" />

      {creating && <ClientForm onClose={() => setCreating(false)} />}
      {editing && <ClientForm client={editing} onClose={() => setEditing(null)} />}
      {confirming && (
        <ConfirmRemoveDialog
          item={confirming}
          removal="archive"
          title={m.list_clients_archive_title()}
          message={buildClientArchiveMessage(confirming)}
          remove={(client) => archive('clients', client.id)}
          onClose={() => setConfirming(null)}
        />
      )}
    </ListPage>
  )
}
