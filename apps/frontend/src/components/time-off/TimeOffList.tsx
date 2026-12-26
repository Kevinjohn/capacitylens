import { useAccessGrant } from '@/auth/permissionContext'
import { useStore } from '@/store/useStore'
import { startOfWeekISO } from '@capacitylens/shared/lib/dateMath'
import { hasPlaceholdersEnabled, resolveWeekStart } from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { useEntityListState } from '@/hooks/useEntityListState'
import { AddButton, EmptyState, ListPage } from '@/components/common/ui'
import { SectionLinks, SectionPanel } from '@/components/common/SectionLinks'
import { EntityRows } from '@/components/common/EntityRows'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import { ConfirmRemoveDialog } from '@/components/common/ConfirmRemoveDialog'
import { formatShortDate, formatShortDateEndpoint, formatDayCount } from '@/lib/dateDisplay'
import { useDateStyle } from '@/store/useDateStyle'
import { TimeOffForm } from './TimeOffForm'
import { buildTimeOffGroups } from './timeOffView'
import type { TimeOffGroup } from './timeOffView'
import type { TimeOff } from '@capacitylens/shared/types/entities'
import { m, useLocale } from '@/i18n'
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

/** One time-off entry with the group it is listed under. */
interface TimeOffListRow {
  group: TimeOffGroup
  entry: TimeOff
}

// Pages count entries, not people, so one person with many entries cannot make a page unbounded.
const buildTimeOffListRows = (groups: TimeOffGroup[]): TimeOffListRow[] =>
  groups.flatMap((group) => group.entries.map((entry) => ({ group, entry })))

// A person whose entries continue on the next page keeps their heading on both pages.
function buildPageGroups(rows: TimeOffListRow[]): TimeOffGroup[] {
  const groups: TimeOffGroup[] = []
  let source: TimeOffGroup | undefined
  for (const { group, entry } of rows) {
    if (group !== source) {
      source = group
      groups.push({ ...group, entries: [] })
    }
    groups.at(-1)?.entries.push(entry)
  }
  return groups
}

function PersonalTimeOffSection({ groups, onAdd, onEdit, onDelete }: PersonalTimeOffSectionProps) {
  const rows = useMemo(() => buildTimeOffListRows(groups), [groups])
  const list = useClientPagedList(rows, (row) => row.group.name)
  return (
    <section aria-labelledby="personal-time-off-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="personal-time-off-heading" tabIndex={-1} className="text-base font-semibold">
          {m.list_time_off_personal_title()}
        </h2>
        <AddButton label={m.list_time_off_add()} onClick={onAdd} />
      </div>
      {groups.length === 0 ? (
        <EmptyState icon={Calendar} description={m.list_time_off_empty_desc()}>
          {m.list_time_off_empty()}
        </EmptyState>
      ) : (
        <ClientPagedListContent list={list} name={m.list_time_off_personal_title()}>
          {(pageRows) => (
            <TimeOffGroups groups={buildPageGroups(pageRows)} onEdit={onEdit} onDelete={onDelete} />
          )}
        </ClientPagedListContent>
      )}
    </section>
  )
}

function TimeOffGroups({ groups, onEdit, onDelete }: Omit<PersonalTimeOffSectionProps, 'onAdd'>) {
  return (
    <div className="divide-y rounded-lg border bg-card" data-testid="timeoff-groups">
      {groups.map((group) => {
        const groupKey = group.kind === 'resource' ? `resource-${group.resourceId}` : group.kind
        const headingId = `time-off-group-${encodeURIComponent(groupKey)}`
        return (
          <section
            key={groupKey}
            aria-labelledby={headingId}
            className="grid items-start sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
            data-testid="timeoff-group"
            data-group-kind={group.kind}
            data-resource-id={group.kind === 'resource' ? group.resourceId : undefined}
          >
            <h3 id={headingId} className="px-3 pt-2.5 text-sm font-medium wrap-anywhere sm:pb-2.5">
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
      removal="delete"
      embedded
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
  const canSeeNotes = useAccessGrant().canSeeTimeOffNote
  const { dialog, create, edit, confirm, close } = useEntityListState<TimeOff>()

  const today = useCompanyToday()
  const currentWeekStart = startOfWeekISO(today, calendarWeekStartsOn)
  const activeLocale = useLocale()
  const groups = useMemo(() => {
    void activeLocale
    return buildTimeOffGroups({
      timeOff: data.timeOff,
      resources,
      weekStart: currentWeekStart,
      placeholdersEnabled,
    })
  }, [activeLocale, currentWeekStart, data.timeOff, placeholdersEnabled, resources])

  return (
    <ListPage title={m.list_time_off_title()}>
      <SectionLinks
        label={m.list_time_off_sections()}
        sections={[
          { id: 'company-closures-heading', label: m.list_closures_title() },
          { id: 'personal-time-off-heading', label: m.list_time_off_personal_title() },
        ]}
      >
        <SectionPanel id="company-closures-heading">
          <CompanyClosureSection />
        </SectionPanel>
        <SectionPanel id="personal-time-off-heading">
          <PersonalTimeOffSection groups={groups} onAdd={create} onEdit={edit} onDelete={confirm} />
        </SectionPanel>
      </SectionLinks>

      {dialog.kind === 'creating' && <TimeOffForm onClose={close} />}
      {dialog.kind === 'editing' && (
        <TimeOffForm key={dialog.item.id} timeOff={dialog.item} onClose={close} />
      )}
      {dialog.kind === 'confirming' && (
        <ConfirmRemoveDialog
          key={dialog.item.id}
          item={dialog.item}
          removal="delete"
          title={m.list_time_off_delete_title()}
          message={
            canSeeNotes
              ? m.list_time_off_delete_message()
              : m.list_time_off_delete_message_hidden_note()
          }
          remove={(timeOff) => deleteEntity(timeOff.id)}
          onClose={close}
        />
      )}
    </ListPage>
  )
}
