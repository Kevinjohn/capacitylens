import { useStore } from '@/store/useStore'
import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { ColorSwatch, EmptyState, ListPage } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { NEUTRAL_COLOR } from '@/lib/palette'
import { DisciplineForm } from './DisciplineForm'
import type { Discipline } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { useMemo } from 'react'
import { Plus, Tag } from 'lucide-react'
import { byName } from '@/lib/displayOrder'

/** Lists scoped disciplines and their available management actions. */
export function DisciplineList() {
  const disciplines = useActiveScopedData().disciplines
  const deleteEntity = useStore((state) => state.deleteDiscipline)
  const { dialog, create, edit, confirm, close } = useEntityListState<Discipline>()

  // Management is alphabetical for scanning; the scheduler deliberately keeps discipline sortOrder.
  const sorted = useMemo(() => [...disciplines].sort(byName), [disciplines])
  const list = useClientPagedList(sorted, (discipline) => discipline.name)

  return (
    <ListPage title={m.list_disciplines_title()} addLabel={m.list_disciplines_add()} onAdd={create}>
      {sorted.length === 0 ? (
        <EmptyState
          icon={Tag}
          description={m.list_disciplines_empty_desc()}
          action={{
            label: m.list_disciplines_empty_action(),
            onClick: create,
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_disciplines_empty()}
        </EmptyState>
      ) : (
        <ClientPagedListContent list={list} name={m.list_disciplines_title()}>
          {(rows) => (
            <EntityRows
              removal="delete"
              rows={rows}
              rowTestId="discipline-row"
              contentClassName="flex-row items-center gap-2"
              renderContent={(discipline) => (
                <>
                  <ColorSwatch color={discipline.color ?? NEUTRAL_COLOR} />
                  {discipline.name}
                </>
              )}
              editLabel={(discipline) => m.list_edit_aria({ name: discipline.name })}
              removeLabel={(discipline) =>
                m.list_disciplines_delete_aria({ name: discipline.name })
              }
              onEdit={edit}
              onRemove={confirm}
            />
          )}
        </ClientPagedListContent>
      )}

      {dialog.kind === 'creating' && <DisciplineForm onClose={close} />}
      {dialog.kind === 'editing' && (
        <DisciplineForm key={dialog.item.id} discipline={dialog.item} onClose={close} />
      )}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.item.id}
          item={dialog.item}
          removal="delete"
          title={m.list_disciplines_delete_title()}
          message={m.list_disciplines_delete_message({ name: dialog.item.name })}
          remove={(discipline) => deleteEntity(discipline.id)}
          onClose={close}
        />
      )}
    </ListPage>
  )
}
