import type { AppData } from '@capacitylens/shared/types/entities'
import { useRef } from 'react'
import { m } from '@/i18n'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { PersonScheduleSheet } from '@/components/person-schedule/PersonScheduleSheet'
import { usePersonScheduleDrawer } from '@/components/person-schedule/usePersonScheduleDrawer'
import { CapacityTable } from './CapacityOverviewTableGrid'
import { OverviewLegend } from './OverviewLegend'
import { OverviewToolbar } from './OverviewToolbar'
import type { OverviewToolbarProps } from './OverviewToolbar'
import type { PersonScheduleTriggerHandlers } from './CapacityOverviewTableGrid'
import type { CapacityOverviewModel } from './capacityOverviewModel'

/** The prepared capacity model and schedule actions consumed by the table. */
export interface CapacityOverviewTableProps extends OverviewToolbarProps {
  model: CapacityOverviewModel
}

interface CapacityOverviewTableWithScheduleProps extends CapacityOverviewTableProps {
  /** Scoped company data used to resolve person schedule titles. */
  data: AppData
}

/** Presents period capacity alongside person schedule entry points. */
export function CapacityOverviewTable(props: CapacityOverviewTableWithScheduleProps) {
  // Restores focus to a stable element when the drawer's opener has been removed from the DOM.
  const fallbackRef = useRef<HTMLDivElement>(null)
  const personScheduleDrawer = usePersonScheduleDrawer({ data: props.data, fallbackRef })
  const triggerHandlers: PersonScheduleTriggerHandlers = {
    personScheduleTitlesByResourceId: personScheduleDrawer.titlesByResourceId,
    onViewSchedule: personScheduleDrawer.viewSchedule,
  }
  return (
    <div ref={fallbackRef} tabIndex={-1} className="flex h-full min-h-0 flex-col">
      <OverviewToolbar
        horizon={props.horizon}
        includeTentative={props.includeTentative}
        hasAvailability={props.hasAvailability}
        showTotals={props.showTotals}
        capacityDisplayMode={props.capacityDisplayMode}
        onHorizonChange={props.onHorizonChange}
        onIncludeTentativeChange={props.onIncludeTentativeChange}
        onHasAvailabilityChange={props.onHasAvailabilityChange}
        onShowTotalsChange={props.onShowTotalsChange}
        onCapacityDisplayModeChange={props.onCapacityDisplayModeChange}
      />
      <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
        {!props.model.measured ? (
          <div className="px-[26px] pt-[22px]">
            <Alert>
              <AlertTitle>
                <h2>{m.capacity_overview_blocks_heading()}</h2>
              </AlertTitle>
              <AlertDescription>{m.capacity_overview_blocks_body()}</AlertDescription>
            </Alert>
          </div>
        ) : (
          <section className="overflow-hidden border border-t-0 border-line bg-surface">
            <CapacityTable
              model={props.model}
              showTotals={props.showTotals}
              capacityDisplayMode={props.capacityDisplayMode}
              {...triggerHandlers}
            />
            <OverviewLegend
              showTotals={props.showTotals}
              includeTentative={props.includeTentative}
            />
          </section>
        )}
      </div>
      <PersonScheduleSheet
        open={personScheduleDrawer.open}
        schedule={personScheduleDrawer.schedule}
        onOpenChange={personScheduleDrawer.setOpen}
        onRestoreFocus={personScheduleDrawer.restoreFocus}
      />
    </div>
  )
}
