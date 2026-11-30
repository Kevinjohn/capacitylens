import { useStore } from '@/store/useStore'
import { startOfWeekISO } from '@capacitylens/shared/lib/dateMath'
import { hasPlaceholdersEnabled, resolveWeekStart } from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { AddButton, EmptyState, ListPage } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { formatShortDate, formatShortDateEndpoint, formatDayCount } from '@/lib/dateDisplay'
import { useDateStyle } from '@/store/useDateStyle'
import { TimeOffForm } from './TimeOffForm'
import { buildTimeOffGroups } from './timeOffView'
import type { TimeOffGroup } from './timeOffView'
import type { TimeOff } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { useMemo } from 'react'
import { Calendar } from 'lucide-react'
import { CompanyClosureSection } from './CompanyClosureSection'
import { useCompanyToday } from '@/hooks/useCompanyToday'

interface PersonalTimeOffSectionProps {
  groups: TimeOffGroup[]
  onAdd: () => void
  onEdit: (timeOff: TimeOff) => void
  onDelete: (timeOff: TimeOff) => void
}

function PersonalTimeOffSection({ groups, onAdd, onEdit, onDelete }: PersonalTimeOffSectionProps) {
  return (
    <section aria-labelledby="personal-time-off-heading">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="personal-time-off-heading" className="text-base font-semibold">
          {m.list_time_off_personal_title()}
        </h2>
        <AddButton label={m.list_time_off_add()} onClick={onAdd} />
      </div>
      {groups.length === 0 ? (
        <EmptyState icon={Calendar} description={m.list_time_off_empty_desc()}>
          {m.list_time_off_empty()}
        </EmptyState>
      ) : (
        <TimeOffGroups groups={groups} onEdit={onEdit} onDelete={onDelete} />
      )}
    </section>
  )
}

function TimeOffGroups({ groups, onEdit, onDelete }: Omit<PersonalTimeOffSectionProps, 'onAdd'>) {
  return (
    <div className="flex flex-col gap-6" data-testid="timeoff-groups">
      {groups.map((group) => {
        const groupKey = group.kind === 'resource' ? `resource-${group.resourceId}` : group.kind
        const headingId = `time-off-group-${encodeURIComponent(groupKey)}`
        return (
          <section
            key={groupKey}
            aria-labelledby={headingId}
            data-testid="timeoff-group"
            data-group-kind={group.kind}
            data-resource-id={group.kind === 'resource' ? group.resourceId : undefined}
          >
            <h3 id={headingId} className="mb-2 text-sm font-semibold">
              {group.name}
            </h3>
            <TimeOffRows
              entries={group.entries}
              resourceName={group.name}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </section>
        )
      })}
    </div>
  )
}

interface TimeOffRowsProps {
  entries: TimeOff[]
  resourceName: string
  onEdit: (timeOff: TimeOff) => void
  onDelete: (timeOff: TimeOff) => void
}

function TimeOffRows({ entries, resourceName, onEdit, onDelete }: TimeOffRowsProps) {
  const dateStyle = useDateStyle()
  const labelContext = (timeOff: TimeOff) => ({
    name: resourceName,
    start: formatShortDateEndpoint(timeOff.startDate, timeOff.endDate, dateStyle),
    end: formatShortDateEndpoint(timeOff.endDate, timeOff.startDate, dateStyle),
  })
  return (
    <EntityRows
      rows={entries}
      rowTestId="timeoff-row"
      renderContent={(timeOff) => (
        <span className="text-sm text-muted-foreground">
          {formatShortDate(timeOff.startDate, dateStyle)} ·{' '}
          {formatDayCount(timeOff.startDate, timeOff.endDate)}
        </span>
      )}
      editLabel={(timeOff) => m.list_time_off_edit_aria(labelContext(timeOff))}
      removeLabel={(timeOff) => m.list_time_off_delete_aria(labelContext(timeOff))}
      onEdit={onEdit}
      onRemove={onDelete}
    />
  )
}

/** Lists scoped time-off entries and their available actions. */
export function TimeOffList() {
  const data = useActiveScopedData()
  const resources = data.resources
  const placeholdersEnabled = useStore((state) =>
    hasPlaceholdersEnabled(state.data, state.activeCompanyId)
  )
  const calendarWeekStartsOn = useStore((state) =>
    resolveWeekStart(state.data, state.activeCompanyId)
  )
  const deleteEntity = useStore((state) => state.deleteTimeOff)
  const { creating, setCreating, editing, setEditing, confirming, setConfirming } =
    useEntityListState<TimeOff>()

  const today = useCompanyToday()
  const currentWeekStart = startOfWeekISO(today, calendarWeekStartsOn)
  const groups = useMemo(
    () =>
      buildTimeOffGroups({
        timeOff: data.timeOff,
        resources,
        weekStart: currentWeekStart,
        placeholdersEnabled,
      }),
    [currentWeekStart, data.timeOff, placeholdersEnabled, resources]
  )

  return (
    <ListPage title={m.list_time_off_title()}>
      <div className="flex flex-col gap-8">
        <CompanyClosureSection />
        <PersonalTimeOffSection
          groups={groups}
          onAdd={() => setCreating(true)}
          onEdit={setEditing}
          onDelete={setConfirming}
        />
      </div>

      {creating && <TimeOffForm onClose={() => setCreating(false)} />}
      {editing && <TimeOffForm timeOff={editing} onClose={() => setEditing(null)} />}
      {confirming && (
        <ConfirmRemoveDialog
          item={confirming}
          removal="delete"
          title={m.list_time_off_delete_title()}
          message={m.list_time_off_delete_message()}
          remove={(timeOff) => deleteEntity(timeOff.id)}
          onClose={() => setConfirming(null)}
        />
      )}
    </ListPage>
  )
}
