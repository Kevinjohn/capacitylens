import { useMemo } from 'react'
import { useCanEdit } from '@/auth/permissionContext'
import { isPlanningReadyForChange } from '@/data/planning/planningReadiness'
import { isShownByPlanningState } from '@/data/planning/planningNotices'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { hasActiveFilters, useStore } from '@/store/useStore'
import { hasDisciplinesEnabled } from '@/store/selectors'
import { useActiveScopedData } from '@/store/useScopedData'
import { SchedulerToolbarChrome, SchedulerToolbarFilters } from './SchedulerToolbarSections'
import { buildFilterOptions } from './toolbarFilterOptions'
import { useToolbarSearch } from './useToolbarSearch'
import { m } from '@/i18n'

function useToolbarHistory() {
  const undoSchedule = useStore((state) => state.undoSchedule)
  const redoSchedule = useStore((state) => state.redoSchedule)
  const ready = useStore((state) => isPlanningReadyForChange(state.planning))
  const canUndo = useStore((state) => state.scheduleHistory.canUndo) && ready
  const canRedo = useStore((state) => state.scheduleHistory.canRedo) && ready
  const run = (direction: 'undo' | 'redo', step: () => Promise<boolean>) => {
    void step().then(
      (applied) => {
        if (!applied) return
        useStore
          .getState()
          .setNotice(direction === 'undo' ? m.scheduler_undo_done() : m.scheduler_redo_done())
      },
      (error: unknown) => {
        if (isShownByPlanningState(error)) return
        useStore.getState().setNotice(resolveErrorMessage(error), 'error')
      }
    )
  }
  return {
    undo: () => run('undo', undoSchedule),
    redo: () => run('redo', redoSchedule),
    canUndo,
    canRedo,
  }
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
  const activeFilterSummary = buildActiveFilterSummary(filters, options)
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
    activeFilterLabel: activeFilterSummary.label,
    additionalFilterCount: activeFilterSummary.additionalCount,
    activeFilterTitle: activeFilterSummary.title,
    onClearFilters: search.onClear,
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

function buildActiveFilterSummary(
  filters: ReturnType<typeof useStore.getState>['ui']['filters'],
  options: ReturnType<typeof buildFilterOptions>
): { label: string; additionalCount: number; title: string } {
  const parts: string[] = []
  let projectTitle = ''
  if (filters.lens === 'clientProject') {
    if (filters.projectId) {
      const project = options.projectOptions.find((option) => option.id === filters.projectId)
      const projectName =
        project?.primaryLabel ?? project?.label ?? m.scheduler_summary_unavailable()
      parts.push(projectName)
      projectTitle = `${m.scheduler_summary_project()} · ${projectName}`
    } else {
      const client = options.clientOptions.find((option) => option.id === filters.clientId)
      parts.push(
        `${m.scheduler_summary_client()} · ${client?.label ?? m.scheduler_summary_unavailable()}`
      )
    }
  } else if (filters.lens === 'activity') {
    const activity = [...options.internalActivities, ...options.allProjectsActivities].find(
      (option) => option.id === filters.activityId
    )
    parts.push(
      `${m.scheduler_summary_activity()} · ${activity?.name ?? m.scheduler_filter_activity_unavailable()}`
    )
  } else if (filters.lens === 'activityKind') {
    parts.push(
      `${m.scheduler_summary_activity()} · ${filters.activityKind === 'internal' ? m.scheduler_filter_internal_all() : m.scheduler_filter_all_projects_all()}`
    )
  }
  if (filters.disciplineId) {
    const discipline = options.disciplineOptions.find(
      (option) => option.id === filters.disciplineId
    )
    parts.push(
      `${m.scheduler_summary_discipline()} · ${discipline?.label ?? m.scheduler_summary_unavailable()}`
    )
  }
  if (filters.search.trim()) {
    parts.push(`${m.scheduler_summary_search()} · ${filters.search.trim()}`)
  }
  if (filters.hideTentative) {
    parts.push(m.scheduler_summary_hide_tentative())
  }
  const [label, ...rest] = parts
  return {
    label: label ?? '',
    additionalCount: rest.length,
    title: `${projectTitle || label}${rest.length ? ` ${m.scheduler_active_filter_remainder({ count: rest.length })}` : ''}`,
  }
}
