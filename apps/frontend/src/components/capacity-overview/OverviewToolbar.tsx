import { m } from '@/i18n'
import { SegmentedControl, TogglePill } from '@/components/common/ui'
import type { CapacityDisplayMode } from './capacityOverviewBar'
import { resolveHorizonWeekCount } from './capacityOverviewDates'
import type { CapacityOverviewHorizon } from './capacityOverviewDates'
import { OverviewLegend, TentativeSwatch } from './OverviewLegend'

/** Horizon and tentative-allocation state controlled by the toolbar. */
export interface OverviewToolbarProps {
  horizon: CapacityOverviewHorizon
  includeTentative: boolean
  hasAvailability: boolean
  showTotals: boolean
  capacityDisplayMode: CapacityDisplayMode
  showLegend: boolean
  onHorizonChange: (horizon: CapacityOverviewHorizon) => void
  onIncludeTentativeChange: (checked: boolean) => void
  onHasAvailabilityChange: (checked: boolean) => void
  onShowTotalsChange: (checked: boolean) => void
  onCapacityDisplayModeChange: (mode: CapacityDisplayMode) => void
}

/** Lets users choose the visible horizon and tentative-allocation inclusion. */
export function OverviewToolbar(props: OverviewToolbarProps) {
  return (
    <div
      data-testid="capacity-overview-toolbar"
      className="flex flex-col gap-2 border-b border-line bg-canvas px-5 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <div className="min-w-[180px]">
          <h1 className="text-[19px] font-semibold tracking-[-0.02em] text-ink">
            {m.capacity_overview_title()}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {m.capacity_overview_subtitle({
              weeks: String(resolveHorizonWeekCount(props.horizon)),
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
            <span className="text-[11.5px] font-medium text-muted-foreground">
              {m.capacity_overview_display_mode_filter()}
            </span>
            <SegmentedControl
              variant="recessed"
              size="sm"
              ariaLabel={m.capacity_overview_display_mode_filter()}
              value={props.capacityDisplayMode}
              onChange={props.onCapacityDisplayModeChange}
              options={[
                { value: 'ledger', label: m.capacity_overview_display_mode_ledger() },
                { value: 'load-curve', label: m.capacity_overview_display_mode_load_curve() },
              ]}
            />
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
            <span className="text-[11.5px] font-medium text-muted-foreground">
              {m.capacity_overview_horizon_filter()}
            </span>
            <SegmentedControl
              variant="recessed"
              size="sm"
              ariaLabel={m.capacity_overview_horizon_filter()}
              value={props.horizon}
              onChange={props.onHorizonChange}
              options={[
                { value: '4-weeks', label: m.capacity_overview_horizon_four_weeks() },
                { value: '8-weeks', label: m.capacity_overview_horizon_eight_weeks() },
                { value: '12-weeks', label: m.capacity_overview_horizon_twelve_weeks() },
              ]}
            />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-line-soft pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <TogglePill
            className="rounded-md px-2.5 py-1.5 text-xs"
            pressed={props.includeTentative}
            onPressedChange={props.onIncludeTentativeChange}
            swatch={<TentativeSwatch size={9} />}
          >
            {m.capacity_overview_tentative()}
          </TogglePill>
          <TogglePill
            className="rounded-md px-2.5 py-1.5 text-xs"
            pressed={props.hasAvailability}
            onPressedChange={props.onHasAvailabilityChange}
          >
            {m.capacity_overview_has_availability()}
          </TogglePill>
          <TogglePill
            className="rounded-md px-2.5 py-1.5 text-xs"
            pressed={props.showTotals}
            onPressedChange={props.onShowTotalsChange}
          >
            {m.capacity_overview_totals()}
          </TogglePill>
        </div>
        {props.showLegend && (
          <OverviewLegend showTotals={props.showTotals} includeTentative={props.includeTentative} />
        )}
      </div>
    </div>
  )
}
