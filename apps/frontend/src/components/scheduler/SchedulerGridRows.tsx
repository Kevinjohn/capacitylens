import type { Closure } from '@capacitylens/shared/types/entities'
import type { GroupModel, RowModel } from './schedulerModel'
import { LAYOUT } from './layout'
import { ClosureBand } from './ClosureBand'
import { SchedulerGridRow } from './SchedulerGridRow'
import type { SchedulerGridRowProps } from './SchedulerGridRow'
import { SchedulerGridGroupHeader } from './SchedulerGridGroupHeader'
import type { SchedulerUI, StoreState } from '@/store/useStore'

export type SchedulerGridItem =
  { kind: 'group'; group: GroupModel } | { kind: 'row'; group: GroupModel; row: RowModel }

type Props = Omit<SchedulerGridRowProps, 'group' | 'row' | 'rowIndex'> & {
  items: readonly SchedulerGridItem[]
  timelineStart: string | undefined
  timelineEnd: string | undefined
  visibleClosures: readonly Closure[]
  trackedGridHeight: number
  ui: SchedulerUI
  utilisationPrefs: StoreState['utilisationPrefs']
  toggleGroup: (key: string) => void
}

/** Renders visible resource groups, rows, and company closure bands directly. */
export function SchedulerGridRows(props: Props) {
  const {
    items,
    timelineStart,
    timelineEnd,
    visibleClosures,
    trackedGridHeight,
    ui,
    toggleGroup,
    geom,
    utilisationPrefs,
  } = props
  if (items.length === 0) return null
  return (
    <div role="rowgroup" className="relative min-w-max shrink-0">
      {items.map((item, itemIndex) => {
        const rowIndex = itemIndex + 2
        return item.kind === 'group' ? (
          <SchedulerGridGroupHeader
            key={`g-${item.group.key}`}
            group={item.group}
            rowIndex={rowIndex}
            ui={ui}
            toggleGroup={toggleGroup}
            geom={geom}
            utilisationPrefs={utilisationPrefs}
          />
        ) : (
          <SchedulerGridRow
            {...props}
            key={`r-${item.row.resource.id}`}
            group={item.group}
            row={item.row}
            rowIndex={rowIndex}
          />
        )
      })}
      {timelineStart &&
        timelineEnd &&
        visibleClosures.map((closure) => (
          <ClosureBand
            key={closure.id}
            closure={closure}
            visibleStart={timelineStart}
            visibleEnd={timelineEnd}
            geom={geom}
            leftOffset={LAYOUT.leftColWidth}
            height={trackedGridHeight}
          />
        ))}
    </div>
  )
}
