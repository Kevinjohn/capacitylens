import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react'
import { hasActiveFilters, useStore } from '@/store/useStore'
import { buildPlanningCapacity } from '@/store/planningCapacity'
import { useActiveScopedData } from '@/store/useScopedData'
import { LAYOUT } from './layout'
import { buildSchedulerModel, applyVisibleUtilisation } from './schedulerModel'
import { applyPendingVisualOverlay } from './pendingVisualOverlay'
import { useCompanyToday } from '@/hooks/useCompanyToday'
import { buildVisibleSpanLabels, resolveVisibleWindow } from './visibleSpan'
import { buildAverageUtilisationLabel } from './schedulerGridDialog'
import type { useSchedulerViewport } from './useSchedulerViewport'
import {
  hasDisciplinesEnabled,
  hasExternalResourcesEnabled,
  hasPlaceholdersEnabled,
  resolveWeekStart,
} from '@/store/selectors'
import {
  buildDefaultCompanyWorkingDays,
  normalizeCompanyWorkingDays,
} from '@capacitylens/shared/lib/companyWorkingDays'

type GridPreferences = ReturnType<typeof useSchedulerGridPreferences>
type GridViewport = Pick<
  ReturnType<typeof useSchedulerViewport>,
  'days' | 'leftEdgeIdx' | 'start' | 'end' | 'geom' | 'scrollRef' | 'timelineWidth'
>

interface SchedulerModelProjectionInput {
  preferences: GridPreferences
  viewport: GridViewport
  visibleStart: string
  visibleEnd: string
  partiallyExposesNextColumn: boolean
}

/** Checks whether the viewport reveals a partial next date column. */
export function isNextColumnPartiallyExposed({
  geometry,
  days,
  scrollLeft,
  timelineWidth,
  zoom,
}: {
  geometry: GridViewport['geom']
  days: GridViewport['days']
  scrollLeft: number
  timelineWidth: number
  zoom: number
}) {
  const viewportWidth = timelineWidth - LAYOUT.leftColWidth
  const leftEdgeIndex = geometry.indexAtScroll(scrollLeft)
  const endIndex = Math.min(leftEdgeIndex + zoom * 7 - 1, days.length - 1)
  return (
    viewportWidth > 0 &&
    endIndex < days.length - 1 &&
    scrollLeft + viewportWidth > geometry.x(endIndex + 1)
  )
}

/** Tracks partial-column visibility as the grid viewport moves. */
export function usePartiallyExposedNextColumn(viewport: GridViewport, zoom: number) {
  const { scrollRef, geom: geometry, days, timelineWidth } = viewport
  // Freeze partial-column visibility with the horizontal gesture window so scrolling during drag cannot repack lanes under the pointer.
  const dragging = useStore((state) => state.draggingAllocationId !== null)
  const exposedRef = useRef(false)
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const element = scrollRef.current
      if (!element) return () => undefined
      element.addEventListener('scroll', onStoreChange)
      return () => element.removeEventListener('scroll', onStoreChange)
    },
    [scrollRef]
  )
  const getSnapshot = useCallback(() => {
    if (dragging) return exposedRef.current
    exposedRef.current = isNextColumnPartiallyExposed({
      geometry,
      days,
      scrollLeft: scrollRef.current?.scrollLeft ?? 0,
      timelineWidth,
      zoom,
    })
    return exposedRef.current
  }, [dragging, days, geometry, scrollRef, timelineWidth, zoom])
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}

function buildModelPreferences(
  companyPrefs: GridPreferences['companyPrefs'],
  companyWorkingDays: GridPreferences['companyWorkingDays']
) {
  return {
    disciplinesEnabled: companyPrefs.disciplinesEnabled,
    placeholdersEnabled: companyPrefs.placeholdersEnabled,
    externalEnabled: companyPrefs.externalEnabled,
    companyWorkingDays,
  }
}

function useSchedulerModelProjection({
  preferences: { data, companyPrefs, companyWorkingDays, ui },
  viewport: { days, geom },
  visibleStart,
  visibleEnd,
  partiallyExposesNextColumn: exposesNextColumn,
}: SchedulerModelProjectionInput) {
  const modelPreferences = useMemo(
    () => buildModelPreferences(companyPrefs, companyWorkingDays),
    [companyPrefs, companyWorkingDays]
  )
  const capacity = useStore(buildPlanningCapacity)
  const phase = useStore((state) => state.planning.phase)
  // Bars show the write in flight; capacity above stays built from the confirmed rows only.
  const drawnData = useMemo(() => {
    const allocations = applyPendingVisualOverlay(
      data.allocations,
      phase,
      data.companies[0]?.id ?? ''
    )
    return allocations === data.allocations ? data : { ...data, allocations }
  }, [data, phase])
  // The static model spans the timeline so scrolling does not rebuild it. It sums no utilisation,
  // because the visible projection below sets the visible window's.
  const staticModel = useMemo(
    () =>
      buildSchedulerModel({
        data: drawnData,
        geom,
        days,
        capacity,
        filters: ui.filters,
        preferences: modelPreferences,
      }),
    [drawnData, geom, days, capacity, ui.filters, modelPreferences]
  )
  return useMemo(
    () =>
      applyVisibleUtilisation({
        model: staticModel,
        capacity,
        start: visibleStart,
        end: visibleEnd,
        partiallyExposesNextColumn: exposesNextColumn,
      }),
    [staticModel, capacity, visibleStart, visibleEnd, exposesNextColumn]
  )
}

/** Resolve preferences before the single viewport owner computes its geometry. */
export function useSchedulerGridPreferences() {
  const data = useActiveScopedData()
  const activeCompany = useStore((state) =>
    state.data.companies.find((company) => company.id === state.activeCompanyId)
  )
  // Each company setting is its own primitive subscription, keeping each selector's absent-field default.
  const placeholdersEnabled = useStore((state) =>
    hasPlaceholdersEnabled(state.data, state.activeCompanyId)
  )
  const externalEnabled = useStore((state) =>
    hasExternalResourcesEnabled(state.data, state.activeCompanyId)
  )
  const disciplinesEnabled = useStore((state) =>
    hasDisciplinesEnabled(state.data, state.activeCompanyId)
  )
  const calendarWeekStartsOn = useStore((state) =>
    resolveWeekStart(state.data, state.activeCompanyId)
  )
  const companyPreferences = useMemo(
    () => ({ placeholdersEnabled, externalEnabled, disciplinesEnabled, calendarWeekStartsOn }),
    [placeholdersEnabled, externalEnabled, disciplinesEnabled, calendarWeekStartsOn]
  )
  const companyWorkingDays = useMemo(() => {
    const weekStartsOn = activeCompany?.weekStartsOn ?? 1
    return activeCompany?.workingDays == null
      ? buildDefaultCompanyWorkingDays(weekStartsOn)
      : normalizeCompanyWorkingDays(activeCompany.workingDays, weekStartsOn)
  }, [activeCompany])
  const ui = useStore((state) => state.ui)

  const utilisationPreferences = useStore((state) => state.utilisationPrefs)

  const minimiseWeekends = useStore((state) => state.minimiseWeekends)
  // Free-scroll snapping is normally enabled and has only a test override. Programmatic navigation anchors independently.
  const weekSnapEnabled = useStore((state) => state.weekSnapEnabled)
  return {
    data,
    companyPrefs: companyPreferences,
    companyWorkingDays,
    ui,
    utilisationPrefs: utilisationPreferences,
    minimiseWeekends,
    weekSnapEnabled,
  }
}

/** Combines visible geometry, scoped data, and preferences for the week grid. */
export function useSchedulerGridModel(preferences: GridPreferences, viewport: GridViewport) {
  const { ui } = preferences
  const { days, leftEdgeIdx: leftEdgeIndex, start, end, geom: geometry } = viewport
  const partiallyExposesNextColumnState = usePartiallyExposedNextColumn(viewport, ui.zoom)
  const today = useCompanyToday()

  // Visible utilisation uses an inclusive zoom window, clamped to materialized dates and updated only when its left-edge date changes.
  const { start: visibleStart, end: visibleEnd } = useMemo(
    () => resolveVisibleWindow({ days, leftEdgeIndex, zoom: ui.zoom, focusDate: ui.focusDate }),
    [days, leftEdgeIndex, ui.zoom, ui.focusDate]
  )

  // Cache span labels with the window so every row reuses the same description without rebuilding it on unrelated renders.
  const { long: visibleWeeksLabel, compact: visibleSpanCompact } = useMemo(
    () => buildVisibleSpanLabels(visibleStart, visibleEnd),
    [visibleStart, visibleEnd]
  )

  const model = useSchedulerModelProjection({
    preferences,
    viewport,
    visibleStart,
    visibleEnd,
    partiallyExposesNextColumn: partiallyExposesNextColumnState,
  })

  const todayX = today >= start && today <= end ? geometry.getDateX(today) : null

  const filtersActive = hasActiveFilters(ui.filters)

  const overallUtil = useMemo(
    // External-party rows are excluded inside the shared average; with none tracked, read 0%.
    () => buildAverageUtilisationLabel(model.flatMap((group) => group.rows)) ?? '0',
    [model]
  )

  return {
    model,
    today,
    todayX,
    visibleWeeksLabel,
    visibleSpanCompact,
    overallUtil,
    filtersActive,
  }
}
