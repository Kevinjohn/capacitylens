import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { isBuiltinClient } from '@capacitylens/shared/data/internalClient'
import { ColorSwatch, EmptyState } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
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
import { useNavigate } from 'react-router'
import { useStore } from '@/store/useStore'
import { Button } from '@/components/ui/button'
import { CalendarDays } from 'lucide-react'

function buildClientArchiveMessage(client: Client): string {
  const name = client.isPrivate === true ? buildQuotedContextName(client.name) : client.name
  return m.list_clients_archive_message({ name })
}

interface ClientItemsProps {
  clients: Client[]
  onEdit: (client: Client) => void
  onArchive: (client: Client) => void
  onViewSchedule: (client: Client) => void
}

function ClientItems({ clients, onEdit, onArchive, onViewSchedule }: ClientItemsProps) {
  return (
    <EntityRows
      removal="archive"
      rows={clients}
      rowTestId="client-row"
      contentClassName="flex-row items-center gap-2"
      renderContent={(client) => (
        <>
          <ColorSwatch color={client.color} />
          {client.name}
        </>
      )}
      renderLeadingActions={(client) => (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={m.list_client_schedule_aria({ name: client.name })}
          title={m.list_client_schedule_aria({ name: client.name })}
          onClick={() => onViewSchedule(client)}
        >
          <CalendarDays aria-hidden="true" />
        </Button>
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
  const navigate = useNavigate()
  const setFilters = useStore((state) => state.setFilters)
  const clearFilters = useStore((state) => state.clearFilters)
  // The Internal client is a persisted bucket available to project and schedule selection, while ordinary client management hides it.
  const scoped = useActiveScopedData()
  const clients = useMemo(
    () => scoped.clients.filter((client) => !isBuiltinClient(client)).sort(byName),
    [scoped.clients]
  )

  const list = useClientPagedList(clients, (client) => client.name)

  const { archive } = useLifecycleOperations()
  const { dialog, create, edit, confirm, close } = useEntityListState<Client>()

  return (
    <ArchivedEntitySection
      entity="clients"
      title={m.list_clients_title()}
      addLabel={m.list_clients_add()}
      onAdd={create}
    >
      {clients.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          description={m.list_clients_empty_desc()}
          action={{
            label: m.list_clients_empty_action(),
            onClick: create,
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_clients_empty()}
        </EmptyState>
      ) : (
        <ClientPagedListContent list={list} name={m.list_clients_title()}>
          {(rows) => (
            <ClientItems
              clients={rows}
              onEdit={edit}
              onArchive={confirm}
              onViewSchedule={(client) => {
                clearFilters()
                setFilters({ clientId: client.id })
                void navigate('/')
              }}
            />
          )}
        </ClientPagedListContent>
      )}

      {dialog.kind === 'creating' && <ClientForm onClose={close} />}
      {dialog.kind === 'editing' && (
        <ClientForm key={dialog.item.id} client={dialog.item} onClose={close} />
      )}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.item.id}
          item={dialog.item}
          removal="archive"
          title={m.list_clients_archive_title()}
          message={buildClientArchiveMessage(dialog.item)}
          remove={(client) => archive('clients', client.id)}
          onClose={close}
        />
      )}
    </ArchivedEntitySection>
  )
}
