import { useStore } from '@/store/useStore'
import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { ColorSwatch, EmptyState, ListPage } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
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
  const { creating, setCreating, editing, setEditing, confirming, setConfirming } =
    useEntityListState<Discipline>()

  // Management is alphabetical for scanning; the scheduler deliberately keeps discipline sortOrder.
  const sorted = useMemo(() => [...disciplines].sort(byName), [disciplines])

  return (
    <ListPage
      title={m.list_disciplines_title()}
      addLabel={m.list_disciplines_add()}
      onAdd={() => setCreating(true)}
    >
      {sorted.length === 0 ? (
        <EmptyState
          icon={Tag}
          description={m.list_disciplines_empty_desc()}
          action={{
            label: m.list_disciplines_empty_action(),
            onClick: () => setCreating(true),
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_disciplines_empty()}
        </EmptyState>
      ) : (
        <EntityRows
          rows={sorted}
          rowTestId="discipline-row"
          contentClassName="flex-row items-center gap-2"
          renderContent={(discipline) => (
            <>
              <ColorSwatch color={discipline.color ?? NEUTRAL_COLOR} />
              {discipline.name}
            </>
          )}
          editLabel={(discipline) => m.list_edit_aria({ name: discipline.name })}
          removeLabel={(discipline) => m.list_disciplines_delete_aria({ name: discipline.name })}
          onEdit={setEditing}
          onRemove={setConfirming}
        />
      )}

      {creating && <DisciplineForm onClose={() => setCreating(false)} />}
      {editing && <DisciplineForm discipline={editing} onClose={() => setEditing(null)} />}
      {confirming && (
        <ConfirmRemoveDialog
          item={confirming}
          removal="delete"
          title={m.list_disciplines_delete_title()}
          message={m.list_disciplines_delete_message({ name: confirming.name })}
          remove={(discipline) => deleteEntity(discipline.id)}
          onClose={() => setConfirming(null)}
        />
      )}
    </ListPage>
  )
}
