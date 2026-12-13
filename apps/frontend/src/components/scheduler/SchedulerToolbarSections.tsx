import { useId, useState } from 'react'
import { ListFilter, Redo2, Trash2, Undo2 } from 'lucide-react'
import { m } from '@/i18n'
import type { StoreState } from '@/store/useStore'
import { hasLensFilter } from '@/store/useStore'
import { buildRedoShortcut, buildUndoShortcut } from '@/lib/keyboardShortcuts'
import { SegmentedControl, TogglePill } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { FilterSelect } from './FilterSelect'
import { CHROME_SPACING } from './layout'
import type { buildFilterOptions } from './toolbarFilterOptions'
import { ToolbarActivityFilter } from './ToolbarActivityFilter'
import { ToolbarDateNavigation } from './ToolbarDateNavigation'
import { MAX_LOCAL_QUERY_CODE_UNITS, rejectOverlongQueryPaste } from '@/lib/localQueryInput'

type Options = ReturnType<typeof buildFilterOptions>
interface ChromeProps {
  zoom: StoreState['ui']['zoom']
  setZoom: StoreState['setZoom']
  panDays: StoreState['panDays']
  goToToday: StoreState['goToToday']
  canEdit: boolean
  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void
  filtersOpen: boolean
  setFiltersOpen: (value: boolean | ((open: boolean) => boolean)) => void
  activeFilterLabel: string
  additionalFilterCount: number
  activeFilterTitle: string
  onClearFilters: () => void
}
/** Filter values, options, and callbacks used by toolbar controls. */
export interface FiltersProps extends Options {
  disciplinesEnabled: boolean
  filters: StoreState['ui']['filters']
  filtersActive: boolean
  canEdit: boolean
  drawMode: StoreState['ui']['drawMode']
  setDrawMode: StoreState['setDrawMode']
  searchInput: string
  onSearchChange: (value: string) => void
  onClear: () => void
  setToolbarFilters: StoreState['setFilters']
}

/** Lays out the visible schedule controls at the current width. */
export function SchedulerToolbarChrome(props: ChromeProps) {
  return (
    <div
      data-chrome-band="toolbar"
      className="flex flex-wrap items-center gap-x-4 border-b border-chrome-toolbar-border bg-chrome-toolbar px-4"
      style={{ paddingBlock: CHROME_SPACING.toolbarPadY, rowGap: CHROME_SPACING.toolbarGapY }}
    >
      <h1 className="mr-auto min-w-0 text-lg font-semibold @max-[680px]:basis-full">
        {m.scheduler_title()}
      </h1>
      <div className="flex min-w-0 flex-wrap items-center gap-2 @max-[680px]:w-full @max-[680px]:justify-between">
        <ToolbarDateNavigation
          zoom={props.zoom}
          onZoomChange={props.setZoom}
          onPanDays={props.panDays}
          onToday={props.goToToday}
        />
        <div
          data-testid="scheduler-toolbar-actions"
          className="flex min-w-0 flex-wrap items-center gap-2"
        >
          <Separator orientation="vertical" className="data-[orientation=vertical]:h-6" />
          {!props.filtersOpen && props.activeFilterLabel.length > 0 && (
            <>
              <div
                className="flex min-w-0 items-center gap-1"
                data-testid="active-filter-summary"
                title={props.activeFilterTitle}
              >
                <span className="max-w-[min(13rem,45vw)] truncate text-xs text-muted-foreground">
                  {props.activeFilterLabel}
                </span>
                {props.additionalFilterCount > 0 && (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {' '}
                    {m.scheduler_active_filter_remainder({ count: props.additionalFilterCount })}
                  </span>
                )}
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="whitespace-nowrap"
                onClick={props.onClearFilters}
              >
                {m.scheduler_clear()}
              </Button>
            </>
          )}
          {props.canEdit && (
            <>
              <div className="flex items-center gap-1">
                <Button
                  size="icon-sm"
                  variant="outline"
                  onClick={props.undo}
                  disabled={!props.canUndo}
                  aria-label={m.scheduler_undo()}
                  title={m.scheduler_undo_title({ shortcut: buildUndoShortcut() })}
                  data-testid="undo-button"
                >
                  <Undo2 />
                </Button>
                <Button
                  size="icon-sm"
                  variant="outline"
                  onClick={props.redo}
                  disabled={!props.canRedo}
                  aria-label={m.scheduler_redo()}
                  title={m.scheduler_redo_title({ shortcut: buildRedoShortcut() })}
                  data-testid="redo-button"
                >
                  <Redo2 />
                </Button>
              </div>
              <Separator orientation="vertical" className="data-[orientation=vertical]:h-6" />
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            className="whitespace-nowrap"
            onClick={() => props.setFiltersOpen((open) => !open)}
            aria-expanded={props.filtersOpen}
            aria-controls="scheduler-filters"
          >
            <ListFilter data-icon="inline-start" />
            {props.filtersOpen ? m.scheduler_hide_filters() : m.scheduler_show_filters()}
          </Button>
        </div>
      </div>
    </div>
  )
}

function EntityFilters(props: FiltersProps) {
  return (
    <>
      {props.disciplinesEnabled && props.disciplineOptions.length > 0 && (
        <FilterSelect
          value={props.filters.disciplineId}
          onValueChange={(disciplineId) => props.setToolbarFilters({ disciplineId })}
          ariaLabel={m.scheduler_filter_discipline_aria}
          allLabel={m.scheduler_filter_all_disciplines}
          options={props.disciplineOptions}
        />
      )}
      <FilterSelect
        value={props.filters.clientId}
        onValueChange={(clientId) => props.setToolbarFilters({ clientId })}
        ariaLabel={m.scheduler_filter_client_aria}
        allLabel={m.scheduler_filter_all_clients}
        options={props.clientOptions}
      />
      <FilterSelect
        value={props.filters.projectId}
        onValueChange={(projectId) => props.setToolbarFilters({ projectId })}
        ariaLabel={m.scheduler_filter_project_aria}
        allLabel={m.scheduler_filter_all_projects}
        options={props.projectOptions}
      />
      {(props.internalActivities.length > 0 ||
        props.allProjectsActivities.length > 0 ||
        Boolean(props.filters.activityId ?? props.filters.activityKind)) && (
        <ToolbarActivityFilter
          activityId={props.filters.activityId ?? null}
          activityKind={props.filters.activityKind ?? null}
          internalActivities={props.internalActivities}
          allProjectsActivities={props.allProjectsActivities}
          onChange={props.setToolbarFilters}
        />
      )}
    </>
  )
}

function ViewFilters(props: FiltersProps) {
  return (
    <>
      {/* Pressed means tentative work is shown, so the stored filter is its inverse. */}
      <TogglePill
        pressed={!props.filters.hideTentative}
        onPressedChange={(pressed) => props.setToolbarFilters({ hideTentative: !pressed })}
      >
        {m.scheduler_tentative()}
      </TogglePill>
      {props.canEdit && (
        <SegmentedControl
          variant="recessed"
          ariaLabel={m.scheduler_draw_mode_aria()}
          geometry="gapped"
          size="sm"
          value={props.drawMode}
          onChange={props.setDrawMode}
          options={[
            { value: 'work', label: m.scheduler_draw_work(), title: m.scheduler_draw_work_title() },
            {
              value: 'timeOff',
              label: m.scheduler_draw_time_off(),
              title: m.scheduler_draw_time_off_title(),
            },
          ]}
        />
      )}
      {hasLensFilter(props.filters) && (
        <Field
          orientation="horizontal"
          className="w-auto gap-1.5"
          title={m.scheduler_show_unallocated_title()}
        >
          <Checkbox
            id="show-unmatched"
            checked={props.filters.showUnmatched}
            onCheckedChange={(checked) => props.setToolbarFilters({ showUnmatched: checked })}
          />
          <FieldLabel htmlFor="show-unmatched">{m.scheduler_show_unallocated()}</FieldLabel>
        </Field>
      )}
      <Button
        size="sm"
        variant={props.filtersActive ? 'danger-soft' : 'outline'}
        onClick={props.onClear}
        disabled={!props.filtersActive}
      >
        {props.filtersActive && <Trash2 aria-hidden="true" />}
        {m.scheduler_clear()}
      </Button>
    </>
  )
}

/** Edits schedule filters while preserving their dependent selections. */
export function SchedulerToolbarFilters(props: FiltersProps) {
  const [searchTooLong, setSearchTooLong] = useState(false)
  const searchErrorId = useId()
  return (
    <div
      id="scheduler-filters"
      data-chrome-band="filterbar"
      className="flex flex-wrap items-center gap-x-2 gap-y-3 border-b border-chrome-filterbar-border bg-chrome-filterbar px-4 py-3 text-sm text-chrome-filterbar-ink"
    >
      <div className="flex w-44 flex-col @max-[680px]:w-full">
        <Input
          maxLength={MAX_LOCAL_QUERY_CODE_UNITS}
          value={props.searchInput}
          onChange={(event) => {
            props.onSearchChange(event.target.value)
            if (event.target.value.length <= MAX_LOCAL_QUERY_CODE_UNITS) setSearchTooLong(false)
          }}
          onPaste={(event) => {
            setSearchTooLong(rejectOverlongQueryPaste(event))
          }}
          placeholder={m.scheduler_search_people_placeholder()}
          aria-label={m.scheduler_search_people_aria()}
          aria-invalid={searchTooLong || undefined}
          aria-describedby={searchTooLong ? searchErrorId : undefined}
          className="h-8 w-full"
        />
        {searchTooLong && (
          <FieldError id={searchErrorId}>{m.validation_text_too_long()}</FieldError>
        )}
      </div>
      <div
        data-testid="scheduler-filter-controls"
        className="ml-auto flex flex-wrap items-center justify-end gap-2"
      >
        <EntityFilters {...props} />
        <ViewFilters {...props} />
      </div>
    </div>
  )
}
