import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react'
import { listDaysISO } from '@capacitylens/shared/lib/dateMath'
import type { ISODate } from '@capacitylens/shared/types/entities'
import {
  FALLBACK_TIMELINE_WIDTH,
  WEEK_SNAP_IDLE_MS,
  WEEKEND_COLUMN_REM,
  resolveColumnFit,
} from '@/lib/schedulerConfig'
import { readStoredWeekSnapOverride } from '@/lib/displayPrefs'
import { buildVisibleRange } from '@/store/selectors'
import { useStore } from '@/store/useStore'
import type { SchedulerUI } from '@/store/useStore'
import { buildColumnGeometry, resolveLeftEdgeDate } from './columnGeometry'
import { LAYOUT } from './layout'
import { resolveAnchoredScrollLeft, resolveWeekStartSnapTarget } from './resolveWeekStartSnapTarget'

interface SchedulerViewportOptions {
  ui: SchedulerUI
  minimiseWeekends: boolean
  /** Free-scroll week-snap toggle; defaults to the test-only storage override. */
  weekSnapEnabled?: boolean
  calendarWeekStartsOn: 0 | 1
}

// Publish scroll offsets once so visible-span overlays do not each need a scroll subscription.
const publishScrollOffsets = (element: HTMLElement) => {
  element.style.setProperty('--sched-scroll-left', `${element.scrollLeft}px`)
  element.style.setProperty('--sched-scroll-top', `${element.scrollTop}px`)
}

const setScrollLeft = (
  element: HTMLElement,
  value: number,
  stableScrollLeftRef: MutableRefObject<number | null>
) => {
  element.scrollLeft = value
  stableScrollLeftRef.current = value
  publishScrollOffsets(element)
}

type TimelineMeasurements = { width: number; height: number; rootFontSize: number }

const INITIAL_TIMELINE_MEASUREMENTS: TimelineMeasurements = {
  width: 0,
  height: 0,
  rootFontSize: 16,
}

const readTimelineMeasurements = (element: HTMLElement): TimelineMeasurements => ({
  width: element.clientWidth,
  height: element.clientHeight,
  rootFontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
})

const isSameTimelineMeasurement = (left: TimelineMeasurements, right: TimelineMeasurements) =>
  left.width === right.width &&
  left.height === right.height &&
  left.rootFontSize === right.rootFontSize

const readStickyHeaderHeight = (element: HTMLElement) => element.offsetHeight || LAYOUT.headerHeight

/**
 * Measures an element before paint and again, one task later, after a resize that changes the
 * measurement. `read` and `isSame` must be stable module functions.
 */
function useObservedMeasurement<T>(
  ref: RefObject<HTMLDivElement | null>,
  initial: T,
  read: (element: HTMLElement) => T,
  isSame: (left: T, right: T) => boolean
): T {
  const [value, setValue] = useState(initial)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    let measured: { value: T } | null = null
    const hasMeasured = (next: T) => measured !== null && isSame(measured.value, next)
    const measure = () => {
      const next = read(element)
      if (hasMeasured(next)) return
      measured = { value: next }
      setValue((current) => (isSame(current, next) ? current : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    let resizeTimer = 0
    const observer = new ResizeObserver(() => {
      if (hasMeasured(read(element))) return
      clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(measure, 0)
    })
    observer.observe(element)
    return () => {
      clearTimeout(resizeTimer)
      observer.disconnect()
    }
  }, [ref, read, isSame])
  return value
}

function useViewportGeometry({
  ui,
  minimiseWeekends,
  timelineWidth,
  rootFontSizePx,
}: Pick<SchedulerViewportOptions, 'ui' | 'minimiseWeekends'> & {
  timelineWidth: number
  rootFontSizePx: number
}) {
  const availableWidth = (timelineWidth || FALLBACK_TIMELINE_WIDTH) - LAYOUT.leftColWidth
  const weekendWidth = Math.round(WEEKEND_COLUMN_REM * rootFontSizePx)
  const uniformFit = resolveColumnFit(availableWidth, ui.zoom)
  const fit =
    minimiseWeekends && uniformFit.dayWidth > weekendWidth
      ? resolveColumnFit(availableWidth, ui.zoom, weekendWidth)
      : uniformFit
  const { start, end } = buildVisibleRange(ui)
  const days = useMemo(() => listDaysISO(start, end), [start, end])
  const geometry = useMemo(
    () =>
      buildColumnGeometry(days, fit.dayWidth, {
        minimiseWeekends,
        weekendWidth,
        targetWeekWidth: fit.weekWidth,
      }),
    [days, fit.dayWidth, minimiseWeekends, weekendWidth, fit.weekWidth]
  )
  return { start, end, days, dayWidth: fit.dayWidth, geometry }
}

interface ViewportAlignmentInput {
  scrollRef: RefObject<HTMLDivElement | null>
  didScrollRef: MutableRefObject<boolean>
  stableScrollLeftRef: MutableRefObject<number | null>
  scrollRafRef: MutableRefObject<number>
  snapTimerRef: MutableRefObject<number>
  geometry: ReturnType<typeof buildColumnGeometry>
  days: ISODate[]
  ui: SchedulerUI
  calendarWeekStartsOn: 0 | 1
  timelineWidth: number
}

// The layout the viewport last aligned to; `null` before the first layout.
type AlignedLayout = {
  geometry: ReturnType<typeof buildColumnGeometry>
  days: ISODate[]
  zoom: SchedulerUI['zoom']
  recenterToken: number
  calendarWeekStartsOn: 0 | 1
  focusX: number
}

function useViewportAlignment(input: ViewportAlignmentInput) {
  const { scrollRef, didScrollRef, scrollRafRef, snapTimerRef } = input
  const { geometry, days, ui } = input
  const { calendarWeekStartsOn, timelineWidth } = input
  const { zoom, recenterToken } = ui
  const focusX = geometry.getDateX(ui.focusDate)
  const prevLayoutRef = useRef<AlignedLayout | null>(null)
  useLayoutEffect(() => {
    const previous = prevLayoutRef.current
    prevLayoutRef.current = { geometry, days, zoom, recenterToken, calendarWeekStartsOn, focusX }
    const layoutChanged =
      previous === null ||
      previous.geometry !== geometry ||
      previous.days !== days ||
      previous.zoom !== zoom ||
      previous.recenterToken !== recenterToken ||
      previous.calendarWeekStartsOn !== calendarWeekStartsOn
    if (!layoutChanged) return
    if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current)
    scrollRafRef.current = 0
    clearTimeout(snapTimerRef.current)
    snapTimerRef.current = 0
    const element = scrollRef.current
    if (!element) return
    // A recenter scrolls to the focus date instead of keeping the left edge in place.
    if (previous === null || recenterToken !== previous.recenterToken) {
      if (recenterToken !== 0) setScrollLeft(element, focusX, input.stableScrollLeftRef)
      return
    }
    if (!didScrollRef.current || previous.geometry === geometry) return
    if (previous.geometry.totalWidth <= 0) return
    const target = resolveAnchoredScrollLeft({
      previousGeom: previous.geometry,
      geom: geometry,
      days,
      // The browser may clamp scrollLeft as soon as a narrower layout reduces the scroll range.
      // Keep the last offset observed under the previous geometry so that clamp cannot change
      // which date is used as the resize anchor.
      scrollLeft: input.stableScrollLeftRef.current ?? element.scrollLeft,
      weekStartsOn: calendarWeekStartsOn,
      toWeekStart: zoom !== previous.zoom || days !== previous.days,
    })
    if (target !== undefined) setScrollLeft(element, target, input.stableScrollLeftRef)
  }, [
    geometry,
    days,
    zoom,
    recenterToken,
    focusX,
    calendarWeekStartsOn,
    input.stableScrollLeftRef,
    didScrollRef,
    scrollRafRef,
    scrollRef,
    snapTimerRef,
  ])
  useEffect(() => {
    const layout = prevLayoutRef.current
    if (didScrollRef.current || !scrollRef.current || timelineWidth === 0 || !layout) return
    setScrollLeft(scrollRef.current, layout.focusX, input.stableScrollLeftRef)
    didScrollRef.current = true
  }, [timelineWidth, didScrollRef, input.stableScrollLeftRef, scrollRef])
}

interface ViewportScrollingInput {
  scrollRef: RefObject<HTMLDivElement | null>
  stableScrollLeftRef: MutableRefObject<number | null>
  timelineWidth: number
  scrollRafRef: MutableRefObject<number>
  snapTimerRef: MutableRefObject<number>
  geometry: ReturnType<typeof buildColumnGeometry>
  days: ISODate[]
  ui: SchedulerUI
  weekSnapEnabled: boolean
  calendarWeekStartsOn: 0 | 1
  setScrollTop: Dispatch<SetStateAction<number>>
  setLeftEdgeIndex: Dispatch<SetStateAction<number>>
}

function useSettledScrollState(input: ViewportScrollingInput) {
  const {
    scrollRef,
    scrollRafRef,
    snapTimerRef,
    geometry,
    days,
    weekSnapEnabled,
    calendarWeekStartsOn,
    setScrollTop,
    setLeftEdgeIndex,
  } = input
  useEffect(
    () => () => {
      if (scrollRafRef.current) {
        cancelAnimationFrame(scrollRafRef.current)
        scrollRafRef.current = 0
      }
      clearTimeout(snapTimerRef.current)
      snapTimerRef.current = 0
    },
    [calendarWeekStartsOn, days, geometry, scrollRafRef, snapTimerRef, weekSnapEnabled]
  )
  const dragging = useStore((state) => state.draggingAllocationId !== null)
  useEffect(() => {
    if (!dragging && scrollRef.current) {
      setScrollTop(scrollRef.current.scrollTop)
      setLeftEdgeIndex(geometry.indexAtScroll(scrollRef.current.scrollLeft))
    }
  }, [dragging, geometry, scrollRef, setLeftEdgeIndex, setScrollTop])
}

function useVisibleStartDate(input: ViewportScrollingInput) {
  const { scrollRef, geometry, days, ui } = input
  return useCallback((): ISODate => {
    const element = scrollRef.current
    return (
      (element ? resolveLeftEdgeDate(geometry, days, element.scrollLeft) : days[0]) ?? ui.originDate
    )
  }, [geometry, days, ui.originDate, scrollRef])
}

function useViewportScrolling(input: ViewportScrollingInput) {
  const previousScrollLeftRef = useRef<number | null>(null)
  const {
    scrollRef,
    stableScrollLeftRef,
    timelineWidth,
    scrollRafRef,
    snapTimerRef,
    geometry,
    days,
    weekSnapEnabled,
    calendarWeekStartsOn,
    setScrollTop,
    setLeftEdgeIndex,
  } = input
  const onScroll = useCallback(() => {
    const current = scrollRef.current
    if (current) publishScrollOffsets(current)
    if (scrollRafRef.current) return
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0
      const element = scrollRef.current
      if (!element) return
      const geometryWidthIsCurrent = element.clientWidth === timelineWidth
      if (!geometryWidthIsCurrent) {
        setScrollTop(element.scrollTop)
        return
      }
      stableScrollLeftRef.current = element.scrollLeft
      setScrollTop(element.scrollTop)
      const horizontalChanged = previousScrollLeftRef.current !== element.scrollLeft
      previousScrollLeftRef.current = element.scrollLeft
      if (useStore.getState().draggingAllocationId !== null || !horizontalChanged) return
      setLeftEdgeIndex(geometry.indexAtScroll(element.scrollLeft))
      if (!weekSnapEnabled) return
      clearTimeout(snapTimerRef.current)
      snapTimerRef.current = window.setTimeout(() => {
        const node = scrollRef.current
        if (!node || useStore.getState().draggingAllocationId !== null) return
        // A resize can clamp scrollLeft before the new column widths are measured.
        if (node.clientWidth !== timelineWidth) return
        const target = resolveWeekStartSnapTarget({
          geom: geometry,
          days,
          scrollLeft: node.scrollLeft,
          weekStartsOn: calendarWeekStartsOn,
        })
        if (target !== null) setScrollLeft(node, target, stableScrollLeftRef)
      }, WEEK_SNAP_IDLE_MS)
    })
  }, [
    geometry,
    days,
    stableScrollLeftRef,
    timelineWidth,
    weekSnapEnabled,
    calendarWeekStartsOn,
    previousScrollLeftRef,
    scrollRafRef,
    scrollRef,
    setLeftEdgeIndex,
    setScrollTop,
    snapTimerRef,
  ])
  useSettledScrollState(input)
  const readVisibleStartDate = useVisibleStartDate(input)
  return { onScroll, readVisibleStartDate }
}

interface ViewportProtocolInput extends ViewportAlignmentInput {
  weekSnapEnabled: boolean
  setScrollTop: Dispatch<SetStateAction<number>>
  setLeftEdgeIndex: Dispatch<SetStateAction<number>>
}

function useViewportProtocol(input: ViewportProtocolInput) {
  useViewportAlignment(input)
  return useViewportScrolling(input)
}

/**
 * Owns the scheduler's DOM viewport protocol: measurement, column geometry,
 * horizontal date anchoring, vertical scroll state and idle week snapping.
 * SchedulerGrid consumes the resulting view state without knowing how it is kept
 * aligned with the mutable scroll container.
 */
export function useSchedulerViewport({
  ui,
  minimiseWeekends,
  weekSnapEnabled = readStoredWeekSnapOverride(),
  calendarWeekStartsOn,
}: SchedulerViewportOptions) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const didScrollRef = useRef(false)
  const stableScrollLeftRef = useRef<number | null>(null)
  const scrollRafRef = useRef(0)
  const snapTimerRef = useRef(0)
  const stickyHeaderHeight = useObservedMeasurement(
    headerRef,
    LAYOUT.headerHeight,
    readStickyHeaderHeight,
    Object.is
  )
  const timeline = useObservedMeasurement(
    scrollRef,
    INITIAL_TIMELINE_MEASUREMENTS,
    readTimelineMeasurements,
    isSameTimelineMeasurement
  )
  const { width: timelineWidth, height: timelineHeight, rootFontSize: rootFontSizePx } = timeline
  const [scrollTop, setScrollTop] = useState(0)
  const [leftEdgeIndex, setLeftEdgeIndex] = useState(-1)

  const { start, end, days, dayWidth, geometry } = useViewportGeometry({
    ui,
    minimiseWeekends,
    timelineWidth,
    rootFontSizePx,
  })

  const { onScroll, readVisibleStartDate } = useViewportProtocol({
    scrollRef,
    didScrollRef,
    stableScrollLeftRef,
    scrollRafRef,
    snapTimerRef,
    geometry,
    days,
    ui,
    weekSnapEnabled,
    calendarWeekStartsOn,
    setScrollTop,
    setLeftEdgeIndex,
    timelineWidth,
  })

  return {
    scrollRef,
    headerRef,
    stickyHeaderHeight,
    timelineWidth,
    timelineHeight,
    scrollTop,
    leftEdgeIdx: leftEdgeIndex,
    start,
    end,
    days,
    dayWidth,
    geom: geometry,
    onScroll,
    visibleStartDate: readVisibleStartDate,
  }
}
