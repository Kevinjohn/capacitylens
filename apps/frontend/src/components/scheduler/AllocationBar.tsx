import { memo, useMemo, useState } from 'react'
import type {
  CSSProperties,
  FocusEventHandler,
  KeyboardEventHandler,
  MouseEventHandler,
  PointerEventHandler,
} from 'react'
import { Repeat2 } from 'lucide-react'
import { resolveAccessibleBarColors } from '@/lib/barColors'
import type { DateStyle, ID } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { useCanEdit } from '@/auth/permissionContext'
import { formatDayMonthEndpoint, formatDayMonthRange } from '@/lib/dateDisplay'
import { useDateStyle } from '@/store/useDateStyle'
import type { BarLabelPreferences } from '@/lib/displayPrefs'
import { resolveAllocationStatusAnnotation } from '@/lib/metadata'
import { useStore } from '@/store/useStore'
import { hasVisibleTaskFieldInSchedule } from '@/store/selectors'
import { TooltipContent, TooltipRoot, TooltipTrigger } from '@/components/ui/tooltip'
import type { ColumnGeometry } from './columnGeometry'
import { buildAllocationBarInset, LAYOUT } from './layout'
import type { BarLayout } from './schedulerModel'
import { useAllocationGesture } from './useAllocationGesture'
import { buildVisibleSpanInsets } from './visibleSpanInsets'
import { roundToHundredths } from '@/lib/numberDisplay'

function resolveKeyboardMode(event: React.KeyboardEvent): 'move' | 'resize-start' | 'resize-end' {
  if (event.altKey) return 'resize-start'
  if (event.shiftKey) return 'resize-end'
  return 'move'
}

type ResolveBarCursorOptions = { canEdit: boolean; dragging: boolean }
function resolveBarCursor({ canEdit, dragging }: ResolveBarCursorOptions) {
  if (!canEdit) return 'default'
  return dragging ? 'grabbing' : 'grab'
}

interface AllocationBarProps {
  bar: BarLayout
  // Geometry and the lane inverse stay paired across narrowed weekend columns.
  geom: ColumnGeometry
  indexAtClientX: (clientX: number) => number
  // Absent for a Viewer; the gesture hook still runs so hook order remains stable across roles.
  onEdit?: (id: ID) => void
}

interface AriaLabelInput {
  bar: BarLayout
  canEdit: boolean
  dateStyle: DateStyle
  hideHours: boolean
  label: string
  showTaskFieldInSchedule: boolean
  viewerLabel: string
}

function buildAriaLabel({
  bar,
  canEdit,
  dateStyle,
  hideHours,
  label,
  showTaskFieldInSchedule,
  viewerLabel,
}: AriaLabelInput) {
  const statusAnnotation = resolveAllocationStatusAnnotation(bar.allocation.status)
  const shared = {
    hours: hideHours
      ? ''
      : m.scheduler_bar_aria_hours({ hours: roundToHundredths(bar.allocation.hoursPerDay) }),
    status: statusAnnotation ? m.scheduler_bar_aria_status({ status: statusAnnotation }) : '',
    start: formatDayMonthEndpoint(bar.allocation.startDate, bar.allocation.endDate, dateStyle),
    end: formatDayMonthEndpoint(bar.allocation.endDate, bar.allocation.startDate, dateStyle),
    series: bar.seriesEnd
      ? m.scheduler_bar_aria_series({
          end: formatDayMonthEndpoint(bar.seriesEnd, bar.allocation.startDate, dateStyle),
        })
      : '',
  }
  const task =
    showTaskFieldInSchedule && bar.allocation.task
      ? m.scheduler_bar_aria_task({ task: bar.allocation.task })
      : ''
  if (canEdit) {
    const note = bar.allocation.note ? m.scheduler_bar_aria_has_note() : ''
    return m.scheduler_bar_aria_editor({ ...shared, label, note, task })
  }
  const note = bar.allocation.note ? m.scheduler_bar_aria_note({ note: bar.allocation.note }) : ''
  return m.scheduler_bar_aria_viewer({ ...shared, label: viewerLabel, note, task })
}

function useBarAriaLabel(input: Omit<AriaLabelInput, 'dateStyle'>) {
  const { bar, canEdit, hideHours, label, showTaskFieldInSchedule, viewerLabel } = input
  const dateStyle = useDateStyle()
  // Memoise formatting so pointer-only updates reuse the accessible name.
  return useMemo(
    () =>
      buildAriaLabel({
        bar,
        canEdit,
        dateStyle,
        hideHours,
        label,
        showTaskFieldInSchedule,
        viewerLabel,
      }),
    [bar, canEdit, dateStyle, hideHours, label, showTaskFieldInSchedule, viewerLabel]
  )
}

function closePopoverOnEscape(
  event: React.KeyboardEvent,
  input: Parameters<typeof dispatchBarKeyboardAction>[1]
) {
  if (event.key !== 'Escape' || !input.popoverOpen || input.dragging) return false
  event.preventDefault()
  event.stopPropagation()
  input.hidePopover()
  return true
}

function activateBarFromKeyboard(
  event: React.KeyboardEvent,
  input: Parameters<typeof dispatchBarKeyboardAction>[1]
) {
  if (event.key !== 'Enter' && event.key !== ' ') return false
  event.preventDefault()
  input.onEdit?.(input.bar.allocation.id)
  return true
}

function nudgeBarFromKeyboard(
  event: React.KeyboardEvent,
  input: Parameters<typeof dispatchBarKeyboardAction>[1]
) {
  const isArrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
  if (!isArrow || event.ctrlKey || event.metaKey) return
  event.preventDefault()
  input.nudge(resolveKeyboardMode(event), event.key === 'ArrowRight' ? 1 : -1)
}

function startBarGesture(
  event: React.PointerEvent<HTMLDivElement>,
  hidePopover: () => void,
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void
) {
  hidePopover()
  onPointerDown(event)
}

function dispatchBarKeyboardAction(
  event: React.KeyboardEvent,
  input: {
    bar: BarLayout
    canEdit: boolean
    dragging: boolean
    popoverOpen: boolean
    hidePopover: () => void
    nudge: (mode: 'move' | 'resize-start' | 'resize-end', delta: number) => void
    onEdit?: (id: ID) => void
  }
) {
  if (event.repeat) return
  if (closePopoverOnEscape(event, input)) return
  if (!input.canEdit) return
  if (activateBarFromKeyboard(event, input)) return
  nudgeBarFromKeyboard(event, input)
}

function buildBarLabels(bar: BarLayout, preferences: BarLabelPreferences) {
  const label = [
    preferences.showClient ? bar.client : undefined,
    preferences.showProject ? bar.project : undefined,
    bar.label,
  ]
    .filter(Boolean)
    .join(' · ')
  const viewerLabel = [bar.label, [bar.project, bar.client].filter(Boolean).join(' · ')]
    .filter(Boolean)
    .join(', ')
  return { label, viewerLabel }
}

function useBarLabelText(bar: BarLayout) {
  return buildBarLabels(
    bar,
    useStore((state) => state.barLabelPrefs)
  )
}

/**
 * One draggable/resizable allocation bar in a resource lane.
 *
 * Gesture lifecycle: arming snapshots lane geometry and starts a scroll watcher; commit, cancel,
 * click and unmount tear those effects down. Crossing the drag threshold pins virtualisation
 * until teardown.
 * `onEdit` must remain stable so memoisation can skip untouched sibling bars during a drag.
 */
export const AllocationBar = memo(function AllocationBarComponent(props: AllocationBarProps) {
  const { bar, indexAtClientX, onEdit } = props
  const canEdit = useCanEdit()
  const gesture = useAllocationGesture({
    bar,
    geom: props.geom,
    indexAtClientX,
    ...(onEdit ? { onEdit } : {}),
  })
  const hideHours = gesture.isBlocks || bar.external
  const [popoverOpen, setPopoverOpen] = useState(false)
  const { bg: background, ink } = useMemo(() => resolveAccessibleBarColors(bar.color), [bar.color])
  const { insetLeft, insetWidth } = buildAllocationBarInset(gesture.left, gesture.width)
  const { label: labelText, viewerLabel: viewerLabelText } = useBarLabelText(bar)
  const showTaskFieldInSchedule = useStore((state) =>
    hasVisibleTaskFieldInSchedule(state.data, state.activeCompanyId)
  )
  const ariaLabel = useBarAriaLabel({
    bar,
    canEdit,
    hideHours,
    label: labelText,
    showTaskFieldInSchedule,
    viewerLabel: viewerLabelText,
  })
  const hidePopover = () => setPopoverOpen(false)
  const openPopover = () => {
    if (gesture.getPhase() !== 'idle') return
    setPopoverOpen(true)
  }
  const beginPointerGesture: PointerEventHandler<HTMLDivElement> | undefined = canEdit
    ? (event) => startBarGesture(event, hidePopover, gesture.onPointerDown)
    : undefined
  const dispatchKeyboardAction: KeyboardEventHandler<HTMLDivElement> = (event) =>
    dispatchBarKeyboardAction(event, {
      bar,
      canEdit,
      dragging: gesture.dragging,
      popoverOpen,
      hidePopover,
      nudge: gesture.nudge,
      ...(onEdit ? { onEdit } : {}),
    })
  const view: BarViewProps = {
    bar,
    ariaLabel,
    background,
    ink,
    canEdit,
    cursor: resolveBarCursor({ canEdit, dragging: gesture.dragging }),
    dragging: gesture.dragging,
    hideHours,
    insetLeft,
    insetWidth,
    labelText,
    popoverFooter: canEdit ? m.scheduler_bar_pop_footer() : m.scheduler_bar_pop_footer_viewer(),
    popoverOpen,
    showSeriesIcon: bar.seriesEnd !== undefined && insetWidth >= 48,
    showTaskFieldInSchedule,
    translateY: gesture.translateY,
    onBlur: hidePopover,
    onFocus: openPopover,
    onKeyDown: dispatchKeyboardAction,
    onMouseEnter: openPopover,
    onMouseLeave: hidePopover,
    onPointerDown: beginPointerGesture,
  }
  const showPopover = popoverOpen && !gesture.dragging
  return (
    // Fully controlled: pointerdown/click must not dismiss a viewer's popover. Escape is handled by
    // the trigger, outside the tooltip's close pipeline. The provider is shared by SchedulerGrid.
    <TooltipRoot open={showPopover}>
      <BarTrigger {...view} />
      {/* Avoid re-evaluating formatting/i18n on each pointermove; the tooltip permits conditional content. */}
      {showPopover && <BarPopover {...view} />}
    </TooltipRoot>
  )
})

// The bar's rendered state; the trigger, its contents and the popover each read their part.
interface BarViewProps {
  bar: BarLayout
  ariaLabel: string
  background: string
  ink: string
  canEdit: boolean
  cursor: CSSProperties['cursor']
  dragging: boolean
  hideHours: boolean
  insetLeft: number
  insetWidth: number
  labelText: string
  popoverFooter: string
  popoverOpen: boolean
  showSeriesIcon: boolean
  showTaskFieldInSchedule: boolean
  translateY: number
  onBlur: FocusEventHandler<HTMLDivElement>
  onFocus: FocusEventHandler<HTMLDivElement>
  onKeyDown: KeyboardEventHandler<HTMLDivElement>
  onMouseEnter: MouseEventHandler<HTMLDivElement>
  onMouseLeave: MouseEventHandler<HTMLDivElement>
  onPointerDown: PointerEventHandler<HTMLDivElement> | undefined
}

const BAR_LABEL_INSETS = buildVisibleSpanInsets('x', 'var(--bar-left)', 'var(--bar-width)')

const buildAllocationPopoverId = (bar: BarLayout) => `allocation-popover-${bar.allocation.id}`

const gripClass =
  'group/grip absolute inset-y-0 flex w-2.5 cursor-ew-resize items-center justify-center'
const gripLine = (
  <span
    aria-hidden
    className="pointer-events-none h-4 w-0.5 rounded-full bg-current opacity-0 transition-opacity group-hover:opacity-60"
  />
)

function BarContents({
  bar,
  canEdit,
  hideHours,
  labelText,
  showSeriesIcon,
}: Pick<BarViewProps, 'bar' | 'canEdit' | 'hideHours' | 'labelText' | 'showSeriesIcon'>) {
  return (
    <>
      {canEdit && (
        <span data-handle="start" data-testid="resize-start" className={`left-0 ${gripClass}`}>
          {gripLine}
        </span>
      )}
      {bar.allocation.status === 'tentative' && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'repeating-linear-gradient(45deg, color-mix(in oklab, currentColor 16%, transparent) 0 4px, transparent 4px 8px)',
          }}
        />
      )}
      {/* Centred over the bar's visible portion, not its start: a bar that began before the
          window would otherwise carry its label off-screen with it. `pointer-events-none` keeps
          the resize grips underneath hittable, and the bar itself still receives the gesture. */}
      <span
        data-testid="allocation-bar-label"
        className="pointer-events-none absolute inset-y-0 flex min-w-0 items-center justify-center gap-1 px-2.5"
        style={{ left: BAR_LABEL_INSETS.leading, right: BAR_LABEL_INSETS.trailing }}
      >
        {showSeriesIcon && (
          <Repeat2 aria-hidden data-testid="allocation-series-icon" className="size-3 shrink-0" />
        )}
        <span className="truncate">
          {bar.allocation.status === 'completed' ? '✓ ' : ''}
          {labelText}
          {hideHours
            ? ''
            : m.scheduler_bar_hours_suffix({
                hours: roundToHundredths(bar.allocation.hoursPerDay),
              })}
          {bar.allocation.note ? ' •' : ''}
        </span>
      </span>
      {canEdit && (
        <span data-handle="end" data-testid="resize-end" className={`right-0 ${gripClass}`}>
          {gripLine}
        </span>
      )}
    </>
  )
}

function BarTrigger(props: BarViewProps) {
  const { bar, background, canEdit, dragging, ink, translateY } = props
  return (
    <div
      data-testid="allocation-bar"
      data-alloc-id={bar.allocation.id}
      data-status={bar.allocation.status}
      data-pending={bar.isPending ? 'true' : undefined}
      aria-busy={bar.isPending}
      role={canEdit ? 'button' : 'img'}
      tabIndex={0}
      aria-label={props.ariaLabel}
      aria-describedby={props.popoverOpen && !dragging ? buildAllocationPopoverId(bar) : undefined}
      onPointerDown={props.onPointerDown}
      onMouseEnter={props.onMouseEnter}
      onMouseLeave={props.onMouseLeave}
      onFocus={(event) => {
        // Firefox can stop its native focus scroll just inside the sticky date header.
        const target = event.currentTarget
        const grid = target.closest('[role="grid"]')
        if (grid) {
          const headerBottom =
            grid.getBoundingClientRect().top +
            Number.parseFloat(getComputedStyle(target).scrollMarginTop)
          if (target.getBoundingClientRect().top < headerBottom) {
            target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          }
        }
        props.onFocus(event)
      }}
      onBlur={props.onBlur}
      onKeyDown={props.onKeyDown}
      className={`scheduler-bar group absolute flex select-none items-center overflow-hidden rounded-md text-xs font-medium shadow-sm ring-1 ring-black/5 transition-shadow hover:shadow-md ${dragging ? 'shadow-lg ring-black/10' : ''} ${bar.isPending ? 'pointer-events-none opacity-80' : ''}`}
      style={{
        left: props.insetLeft,
        width: props.insetWidth,

        ['--bar-left' as string]: `${props.insetLeft}px`,
        ['--bar-width' as string]: `${props.insetWidth}px`,
        top: bar.top,
        height: LAYOUT.barHeight,
        backgroundColor: background,
        color: ink,
        border: bar.allocation.status === 'tentative' ? `1px dashed ${ink}` : undefined,
        transform: translateY ? `translateY(${translateY}px)` : undefined,
        zIndex: dragging ? 'var(--z-index-drag)' : undefined,

        scrollMarginTop: 'var(--sched-sticky-top, 44px)',
        scrollMarginLeft: LAYOUT.leftColWidth,
        cursor: props.cursor,
        touchAction: canEdit ? 'none' : undefined,
      }}
    >
      <TooltipTrigger
        render={
          <span
            aria-hidden
            data-testid="allocation-popover-anchor"
            className="pointer-events-none absolute inset-y-0"
            style={{ left: BAR_LABEL_INSETS.leading, right: BAR_LABEL_INSETS.trailing }}
          />
        }
      />
      {props.popoverOpen && !dragging && (
        <span id={buildAllocationPopoverId(bar)} className="sr-only">
          {props.popoverFooter}
        </span>
      )}
      <BarContents {...props} />
    </div>
  )
}

function BarPopover({
  background,
  bar,
  hideHours,
  showTaskFieldInSchedule,
}: Pick<BarViewProps, 'background' | 'bar' | 'hideHours' | 'showTaskFieldInSchedule'>) {
  const statusAnnotation = resolveAllocationStatusAnnotation(bar.allocation.status)
  const dateStyle = useDateStyle()
  return (
    <TooltipContent
      side="bottom"
      align="center"
      sideOffset={6}
      showArrow={false}
      layer="popover"
      data-testid="allocation-popover"
      aria-hidden
      className="scheduler-alloc-popover pointer-events-none z-(--z-index-popover) w-60 rounded-lg p-3 font-normal"
    >
      <div className="mb-1 flex items-center gap-2">
        <span
          className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
          style={{ backgroundColor: background }}
        />
        <span className="font-semibold">{bar.label}</span>
      </div>
      {(Boolean(bar.project) || Boolean(bar.client)) && (
        <div className="mb-1 text-muted-foreground">
          {bar.project && bar.client
            ? m.scheduler_bar_pop_project_client({ project: bar.project, client: bar.client })
            : (bar.project ?? bar.client)}
        </div>
      )}
      <div className="text-muted-foreground">
        {formatDayMonthRange(bar.allocation.startDate, bar.allocation.endDate, dateStyle)}
        {hideHours
          ? ''
          : m.scheduler_bar_pop_hours({ hours: roundToHundredths(bar.allocation.hoursPerDay) })}
        {statusAnnotation ? m.scheduler_bar_pop_status({ status: statusAnnotation }) : ''}
      </div>
      {bar.seriesEnd && (
        <div className="mt-1 text-muted-foreground">
          <Repeat2 aria-hidden className="mr-1 inline size-3" />
          {m.scheduler_bar_pop_series({
            end: formatDayMonthEndpoint(bar.seriesEnd, bar.allocation.startDate, dateStyle),
          })}
        </div>
      )}
      {showTaskFieldInSchedule && bar.allocation.task && (
        <div className="mt-1 break-words border-t border-line pt-1 text-muted-foreground">
          {bar.allocation.task}
        </div>
      )}
      {bar.allocation.note && (
        <div className="mt-1 border-t border-line pt-1 text-muted-foreground">
          {bar.allocation.note}
        </div>
      )}
    </TooltipContent>
  )
}
