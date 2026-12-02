import { useMemo } from 'react'
import { useCanEdit } from '@/auth/permissionContext'
import { isPlanningHistoryReady } from '@/data/planning/planningReadiness'
import { runHistoryStepWithNotice } from '@/store/planningHistoryNotice'
import { hasActiveFilters, useStore } from '@/store/useStore'
import { hasDisciplinesEnabled } from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { SchedulerToolbarChrome, SchedulerToolbarFilters } from './SchedulerToolbarSections'
import { buildFilterOptions } from './toolbarFilterOptions'
import { useToolbarSearch } from './useToolbarSearch'

function useToolbarHistory() {
  const undoPlanning = useStore((state) => state.undoPlanning)
  const redoPlanning = useStore((state) => state.redoPlanning)
  const canUndo = useStore((state) => isPlanningHistoryReady(state.planning, 'undo'))
  const canRedo = useStore((state) => isPlanningHistoryReady(state.planning, 'redo'))
  const undo = () => runHistoryStepWithNotice('undo', undoPlanning)
  const redo = () => runHistoryStepWithNotice('redo', redoPlanning)
  return { undo, redo, canUndo, canRedo }
}

/** Exposes date navigation, search, filters, and drawing controls. */
export function SchedulerToolbar() {
  const canEdit = useCanEdit()
  const zoom = useStore((state) => state.ui.zoom)
  const setZoom = useStore((state) => state.setZoom)
  const panDays = useStore((state) => state.panDays)
  const goToToday = useStore((state) => state.goToToday)
  const drawMode = useStore((state) => state.ui.drawMode)
  const setDrawMode = useStore((state) => state.setDrawMode)
  const history = useToolbarHistory()
  const filters = useStore((state) => state.ui.filters)
  const setFilters = useStore((state) => state.setFilters)
  const clearFilters = useStore((state) => state.clearFilters)
  const filtersActive = hasActiveFilters(filters)
  const data = useActiveScopedData()
  const options = useMemo(
    () => buildFilterOptions(data, filters.clientId, filters.projectId),
    [data, filters.clientId, filters.projectId]
  )
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const disciplinesEnabled = useStore((state) =>
    hasDisciplinesEnabled(state.data, state.activeCompanyId)
  )
  const search = useToolbarSearch({ filters, activeCompanyId, setFilters, clearFilters })
  const chromeProps = {
    zoom,
    setZoom,
    panDays,
    goToToday,
    canEdit,
    ...history,
    filtersOpen: search.filtersOpen,
    setFiltersOpen: search.setFiltersOpen,
  }
  const filterProps = {
    ...options,
    disciplinesEnabled,
    filters,
    filtersActive,
    canEdit,
    drawMode,
    setDrawMode,
    searchInput: search.searchInput,
    onSearchChange: search.onSearchChange,
    onClear: search.onClear,
    setToolbarFilters: search.setToolbarFilters,
  }
  return (
    <div data-testid="scheduler-toolbar" className="@container">
      <SchedulerToolbarChrome {...chromeProps} />
      {search.filtersOpen && <SchedulerToolbarFilters {...filterProps} />}
    </div>
  )
}
