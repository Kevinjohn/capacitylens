import { isPlaceholderResource } from '@capacitylens/shared/types/entities'
import type { ID } from '@capacitylens/shared/types/entities'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { m, useLocale } from '@/i18n'
import { formatWeekColumnRange } from '@/lib/dateDisplay'
import { resolveResourceDisplayName } from '@/lib/metadata'
import { useDateStyle } from '@/store/useDateStyle'
import { PersonScheduleTrigger } from '@/components/person-schedule/PersonScheduleTrigger'
import { resolveResourceAvatarUrl } from '@/account/resolveResourceAvatarUrl'
import { buildPeriodTotals } from './capacityOverviewBar'
import type { CapacityDisplayMode } from './capacityOverviewBar'
import type { CapacityOverviewPeriod } from './capacityOverviewDates'
import { PeriodCell, TotalsCell } from './CapacityOverviewCells'
import type { CapacityOverviewGroup, CapacityOverviewModel } from './capacityOverviewModel'
import { SURFACE_2_CLASS } from './OverviewLegend'

/** Resource titles and actions used when opening a person schedule. */
export interface PersonScheduleTriggerHandlers {
  personScheduleTitlesByResourceId: ReadonlyMap<string, string>
  onViewSchedule: (resourceId: ID, opener: HTMLButtonElement) => void
}

// The person column is sticky so rows pass under it while the week columns scroll. Every sticky
// cell paints an opaque background of its own row's surface for that reason.
const STICKY_CLASS = 'sticky left-0 z-10 min-w-[148px] sm:min-w-[240px] text-left'

function formatPeopleCount(count: number): string {
  return count === 1
    ? m.capacity_overview_people_one({ count: String(count) })
    : m.capacity_overview_people_other({ count: String(count) })
}

function GroupRow({
  group,
  collapsed,
  onToggle,
  periodCount,
}: {
  group: CapacityOverviewGroup
  collapsed: boolean
  onToggle: () => void
  periodCount: number
}) {
  const people = group.rows.filter((row) => row.resource.kind !== 'placeholder').length
  return (
    <tr data-testid="capacity-overview-group" className={SURFACE_2_CLASS}>
      <th
        scope="row"
        className={`${STICKY_CLASS} ${SURFACE_2_CLASS} border-b border-line-soft p-0 font-normal`}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex w-full cursor-pointer items-center gap-[9px] px-[18px] py-[9px] text-[11px] font-semibold uppercase tracking-[.09em] text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          {collapsed ? (
            <ChevronRight aria-hidden="true" className="size-3.5 text-faint" />
          ) : (
            <ChevronDown aria-hidden="true" className="size-3.5 text-faint" />
          )}
          <span
            aria-hidden="true"
            className="inline-block size-[5px] shrink-0 rounded-full"
            style={{ backgroundColor: group.color ?? 'var(--color-faint)' }}
          />
          <span className="min-w-0 truncate">{group.title}</span>
          {people > 0 ? (
            <span className="shrink-0 font-mono text-[11.5px] font-normal tracking-normal normal-case whitespace-nowrap text-faint">
              {formatPeopleCount(people)}
            </span>
          ) : null}
        </button>
      </th>
      {Array.from({ length: periodCount }, (_unused, index) => (
        <td key={index} className="border-b border-l border-line-soft p-0" />
      ))}
    </tr>
  )
}

function PersonCell({
  group,
  row,
  personScheduleTitlesByResourceId,
  onViewSchedule,
}: {
  group: CapacityOverviewGroup
  row: CapacityOverviewGroup['rows'][number]
} & PersonScheduleTriggerHandlers) {
  const { resource } = row
  const scheduleTitle =
    personScheduleTitlesByResourceId.get(resource.id) ?? resolveResourceDisplayName(resource)
  const imageUrl = resolveResourceAvatarUrl(resource)
  // Placeholders sit in the uncoloured Unassigned demand band, so they always show their own colour,
  // even with a discipline. The schedule intentionally gives a placeholder its discipline's colour.
  return (
    <th
      scope="row"
      className={`${STICKY_CLASS} border-b border-line-soft bg-surface px-[18px] py-2 font-normal`}
    >
      <div className="flex min-w-0 items-center gap-[11px]">
        <PersonScheduleTrigger
          resourceId={resource.id}
          scheduleTitle={scheduleTitle}
          avatarName={resource.name ?? resource.jobTitle}
          color={group.color ?? resource.color}
          placeholder={isPlaceholderResource(resource)}
          {...(imageUrl ? { imageUrl } : {})}
          onViewSchedule={onViewSchedule}
        />
        <div className="min-w-0">
          <span className="block truncate text-[13.5px] font-[550] tracking-[-0.005em] text-ink">
            {resolveResourceDisplayName(resource)}
          </span>
          <span className="block truncate text-[11.5px] text-faint">{resource.jobTitle}</span>
        </div>
      </div>
    </th>
  )
}

function CapacityTableHead({
  periods,
  rangeLabels,
  totals,
}: {
  periods: CapacityOverviewPeriod[]
  rangeLabels: string[]
  totals: ReturnType<typeof buildPeriodTotals> | undefined
}) {
  // The bottom rule belongs to the last header tier, so toggling Totals never changes the header's
  // weight; the person cell of the totals tier stays empty so the column width cannot shift.
  // The totals cells begin 40px below the date row, matching its fixed h-10 height.
  const labelRule = totals ? 'border-b-0 pb-1.5' : 'border-b border-line pb-3'
  return (
    <thead>
      <tr>
        <th
          scope="col"
          className={`${STICKY_CLASS} top-0 z-40 h-10 bg-surface px-3 pt-2.5 text-[11px] font-semibold uppercase tracking-[.09em] text-muted-foreground sm:px-[18px] ${labelRule}`}
        >
          {m.capacity_overview_person()}
        </th>
        {periods.map((period, index) => (
          <th
            key={period.key}
            scope="col"
            className={`sticky top-0 z-30 h-10 whitespace-nowrap border-l border-line-soft bg-surface px-3 py-2.5 text-center text-[12px] font-semibold text-muted-foreground ${labelRule}`}
          >
            {rangeLabels[index]}
          </th>
        ))}
      </tr>
      {totals && (
        <tr data-testid="capacity-overview-totals" aria-label={m.capacity_overview_totals_row()}>
          <td className={`${STICKY_CLASS} top-10 z-40 border-b border-line bg-surface p-0`} />
          {periods.map((period, index) => {
            const periodTotals = totals[index]
            return periodTotals ? (
              <TotalsCell
                key={period.key}
                totals={periodTotals}
                rangeLabel={rangeLabels[index] ?? ''}
              />
            ) : null
          })}
        </tr>
      )}
    </thead>
  )
}

function CapacityTableBody({
  model,
  rangeLabels,
  collapsedGroups,
  toggleGroup,
  capacityDisplayMode,
  personScheduleTitlesByResourceId,
  onViewSchedule,
}: {
  model: CapacityOverviewModel
  rangeLabels: string[]
  collapsedGroups: Set<string>
  toggleGroup: (key: string) => void
  capacityDisplayMode: CapacityDisplayMode
} & PersonScheduleTriggerHandlers) {
  const hasRows = model.groups.some((group) => group.rows.length > 0)
  return (
    <tbody>
      {model.groups.map((group) => {
        const collapsed = collapsedGroups.has(group.key)
        return (
          <Fragment key={group.key}>
            <GroupRow
              group={group}
              collapsed={collapsed}
              onToggle={() => toggleGroup(group.key)}
              periodCount={model.periods.length}
            />
            {!collapsed &&
              group.rows.map((row) => (
                <tr key={row.resource.id} className="bg-surface">
                  <PersonCell
                    group={group}
                    row={row}
                    personScheduleTitlesByResourceId={personScheduleTitlesByResourceId}
                    onViewSchedule={onViewSchedule}
                  />
                  {row.periods.map((result) => (
                    <PeriodCell
                      key={result.period.key}
                      result={result}
                      capacityDisplayMode={capacityDisplayMode}
                      rangeLabel={rangeLabels[result.period.index] ?? ''}
                    />
                  ))}
                </tr>
              ))}
          </Fragment>
        )
      })}
      {!hasRows && (
        <tr>
          <td colSpan={model.periods.length + 1} className="border-b border-line-soft py-10">
            <div className="sticky left-0 w-[100cqi] px-4 text-center text-[13px] font-medium text-muted-foreground">
              {m.capacity_overview_no_people()}
            </div>
          </td>
        </tr>
      )}
    </tbody>
  )
}

/** Builds the capacity grid from the prepared model and trigger handlers. */
export function CapacityTable({
  model,
  showTotals,
  capacityDisplayMode,
  personScheduleTitlesByResourceId,
  onViewSchedule,
}: {
  model: CapacityOverviewModel
  showTotals: boolean
  capacityDisplayMode: CapacityDisplayMode
} & PersonScheduleTriggerHandlers) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set())
  const periods = model.periods
  const dateStyle = useDateStyle()
  const activeLocale = useLocale()
  // Memoise the labels so they are not rebuilt on every render.
  const rangeLabels = useMemo(() => {
    void activeLocale
    return periods.map((period) => formatWeekColumnRange(period.start, period.end, dateStyle))
  }, [periods, dateStyle, activeLocale])
  const totals = useMemo(
    () => (showTotals ? buildPeriodTotals(model.groups, periods.length) : undefined),
    [showTotals, model.groups, periods.length]
  )
  const toggleGroup = (key: string) =>
    setCollapsedGroups((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  return (
    <div
      data-testid="capacity-overview-table-region"
      role="region"
      aria-label={m.capacity_overview_table_region()}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        event.currentTarget.scrollBy({ left: event.key === 'ArrowRight' ? 80 : -80 })
      }}
      className="min-h-0 min-w-0 flex-1 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      style={{ containerType: 'inline-size' }}
    >
      <table
        aria-label={m.capacity_overview_title()}
        className="w-full table-fixed border-collapse text-sm"
        style={{ minWidth: `${148 + periods.length * 128}px` }}
      >
        <colgroup>
          <col className="w-[148px] sm:w-[240px]" />
          {periods.map((period) => (
            <col key={period.key} style={{ width: '128px' }} />
          ))}
        </colgroup>
        <CapacityTableHead periods={periods} rangeLabels={rangeLabels} totals={totals} />
        <CapacityTableBody
          model={model}
          rangeLabels={rangeLabels}
          collapsedGroups={collapsedGroups}
          toggleGroup={toggleGroup}
          capacityDisplayMode={capacityDisplayMode}
          personScheduleTitlesByResourceId={personScheduleTitlesByResourceId}
          onViewSchedule={onViewSchedule}
        />
      </table>
    </div>
  )
}
