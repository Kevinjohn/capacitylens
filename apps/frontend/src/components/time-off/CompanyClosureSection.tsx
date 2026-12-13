import { useMemo } from 'react'
import { startOfWeekISO } from '@capacitylens/shared/lib/dateMath'
import { CalendarOff } from 'lucide-react'
import type { Closure } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { useEntityListState } from '@/hooks/useEntityListState'
import { formatShortDateRange } from '@/lib/dateDisplay'
import { useDateStyle } from '@/store/useDateStyle'
import { resolveWeekStart } from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { useStore } from '@/store/useStore'
import { AddButton, EmptyState } from '@/components/common/ui'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import { EntityRows } from '@/components/common/EntityRows'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { ItemDescription, ItemTitle } from '@/components/ui/item'
import { ClosureForm } from './ClosureForm'
import { useCompanyToday } from '@/hooks/useCompanyToday'
import { buildClosureList } from './timeOffView'

interface ClosureItemsProps {
  closures: Closure[]
  onEdit: (closure: Closure) => void
  onDelete: (closure: Closure) => void
}

function ClosureItems({ closures, onEdit, onDelete }: ClosureItemsProps) {
  const dateStyle = useDateStyle()
  // Include the row's visible date range in each action's accessible name so voice input identifies the correct closure.
  const labelContext = (closure: Closure) => ({
    name: closure.name,
    range: formatShortDateRange(closure.startDate, closure.endDate, dateStyle),
  })
  return (
    <EntityRows
      removal="delete"
      rows={closures}
      rowTestId="company-closure-row"
      renderContent={(closure) => (
        <>
          <ItemTitle>{closure.name}</ItemTitle>
          <ItemDescription>
            {formatShortDateRange(closure.startDate, closure.endDate, dateStyle)}
          </ItemDescription>
        </>
      )}
      editLabel={(closure) => m.list_closures_edit_aria(labelContext(closure))}
      removeLabel={(closure) => m.list_closures_delete_aria(labelContext(closure))}
      onEdit={onEdit}
      onRemove={onDelete}
    />
  )
}

/** Lists company closures available to the active company. */
export function CompanyClosureSection() {
  const data = useActiveScopedData()
  const calendarWeekStartsOn = useStore((state) =>
    resolveWeekStart(state.data, state.activeCompanyId)
  )
  const deleteEntity = useStore((state) => state.deleteClosure)
  const { dialog, create, edit, confirm, close } = useEntityListState<Closure>()
  const today = useCompanyToday()
  const currentWeekStart = startOfWeekISO(today, calendarWeekStartsOn)
  const closures = useMemo(
    () => buildClosureList(data.closures, currentWeekStart),
    [currentWeekStart, data.closures]
  )

  const list = useClientPagedList(closures, (closure) => closure.name)

  return (
    <section aria-labelledby="company-closures-heading" data-testid="company-closures-section">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="company-closures-heading" tabIndex={-1} className="text-base font-semibold">
          {m.list_closures_title()}
        </h2>
        <AddButton label={m.list_closures_add()} onClick={create} />
      </div>

      {closures.length === 0 ? (
        <div data-testid="company-closures-empty">
          <EmptyState icon={CalendarOff} description={m.list_closures_empty_desc()}>
            {m.list_closures_empty()}
          </EmptyState>
        </div>
      ) : (
        <ClientPagedListContent list={list} name={m.list_closures_title()}>
          {(rows) => <ClosureItems closures={rows} onEdit={edit} onDelete={confirm} />}
        </ClientPagedListContent>
      )}

      {dialog.kind === 'creating' && <ClosureForm onClose={close} />}
      {dialog.kind === 'editing' && (
        <ClosureForm key={dialog.item.id} closure={dialog.item} onClose={close} />
      )}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.item.id}
          item={dialog.item}
          removal="delete"
          title={m.list_closures_delete_title()}
          message={m.list_closures_delete_message()}
          remove={(closure) => deleteEntity(closure.id)}
          onClose={close}
        />
      )}
    </section>
  )
}
