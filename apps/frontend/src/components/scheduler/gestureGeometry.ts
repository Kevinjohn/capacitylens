import type { DateRange, DragMode } from '@/lib/gestureMath'
import type { BarLayout } from './schedulerModel'
import type { ColumnGeometry } from './columnGeometry'

/** Projects a bar gesture into visible column positions. */
export function buildGesturePreviewGeometry(
  bar: BarLayout,
  geometry: ColumnGeometry,
  preview: { mode: DragMode; deltaDays: number; deltaY: number; dates: DateRange | null } | null
) {
  let left = bar.x
  let width = bar.width
  let translateY = 0
  if (preview) {
    if (preview.mode === 'move') translateY = preview.deltaY
    // Measure the settled preview range through the shared geometry, including zero-column reassignments whose destination calendar changes the span.
    if (preview.dates) {
      left = geometry.getDateX(preview.dates.startDate)
      width = geometry.getDatesWidth(preview.dates.startDate, preview.dates.endDate)
    }
  }

  return { left, width, translateY }
}
