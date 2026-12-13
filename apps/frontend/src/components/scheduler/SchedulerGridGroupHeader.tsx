import { ChevronDown, ChevronRight } from 'lucide-react'
import { m } from '@/i18n'
import { Button } from '@/components/ui/button'
import { LAYOUT } from './layout'
import type { GroupModel } from './schedulerModel'
import type { SchedulerUI, StoreState } from '@/store/useStore'
import type { ColumnGeometry } from './columnGeometry'
import { buildAverageUtilisationLabel } from './schedulerGridDialog'

interface SchedulerGridGroupHeaderProps {
  group: GroupModel
  rowIndex: number
  ui: Pick<SchedulerUI, 'collapsedGroups'>
  toggleGroup: (key: string) => void
  geom: ColumnGeometry
  utilisationPrefs: StoreState['utilisationPrefs']
}

type ResolveGroupSummaryOptions = {
  group: GroupModel
  collapsed: boolean
  showDisciplineUtilisation: boolean
}
function resolveGroupSummary({
  group,
  collapsed,
  showDisciplineUtilisation,
}: ResolveGroupSummaryOptions) {
  if (collapsed) {
    return {
      label: m.scheduler_group_hidden({ count: group.rows.length }),
      compact: String(group.rows.length),
    }
  }
  if (group.external || !showDisciplineUtilisation) return null
  // A group with no capacity-tracked row shows no average rather than 0%.
  const percent = buildAverageUtilisationLabel(group.rows)
  return percent === null
    ? null
    : {
        label: m.scheduler_group_avg_utilisation({ percent }),
        compact: m.capacity_overview_percent({ pct: percent }),
      }
}

/** Labels one grouped section of schedule rows. */
export function SchedulerGridGroupHeader({
  group,
  rowIndex,
  ui,
  toggleGroup,
  geom: geometry,
  utilisationPrefs: utilisationPreferences,
}: SchedulerGridGroupHeaderProps) {
  const collapsed = ui.collapsedGroups.includes(group.key)
  const summary = resolveGroupSummary({
    group,
    collapsed,
    showDisciplineUtilisation: utilisationPreferences.showDiscipline,
  })
  return (
    <div
      role="row"
      aria-rowindex={rowIndex}
      data-testid="discipline-group"
      className="relative z-10 flex border-y border-line-soft bg-scheduler-group text-faint"
      style={{ height: LAYOUT.groupHeaderHeight }}
    >
      <div
        role="rowheader"
        aria-colindex={1}
        className="sticky left-0 z-10 shrink-0 bg-scheduler-group"
        style={{ width: LAYOUT.leftColWidth }}
      >
        <Button
          variant="ghost"
          onClick={() => toggleGroup(group.key)}
          aria-expanded={!collapsed}
          className="h-full w-full justify-start rounded-none px-3 text-xs font-semibold uppercase tracking-wide"
        >
          {collapsed ? (
            <ChevronRight data-icon="inline-start" />
          ) : (
            <ChevronDown data-icon="inline-start" />
          )}
          <span
            className="inline-block size-2.5 rounded-full ring-1 ring-inset ring-black/10"
            style={{ backgroundColor: group.color ?? 'var(--color-faint)' }}
          />
          <span className="truncate text-ink">{group.title}</span>
        </Button>
      </div>
      <div
        role="gridcell"
        aria-colindex={2}
        className="flex shrink-0 items-center text-xs"
        style={{ width: geometry.totalWidth }}
      >
        {summary && (
          <span
            className="sticky @container text-muted-foreground"
            style={{ left: LAYOUT.leftColWidth, width: 'var(--sched-visible-width)' }}
            title={summary.label}
          >
            <span className="sr-only @min-[11rem]:not-sr-only @min-[11rem]:px-3">
              {summary.label}
            </span>
            <span aria-hidden="true" className="px-1 @min-[11rem]:hidden">
              {summary.compact}
            </span>
          </span>
        )}
      </div>
    </div>
  )
}
