import { render as rtlRender, screen, fireEvent } from '@testing-library/react'
import type { RenderOptions } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { buildColumnGeometry } from '@/components/scheduler/columnGeometry'
import { SchedulerGridRoot } from '@/test/SchedulerGridRoot'
import { listDaysISO } from '@capacitylens/shared/lib/dateMath'
import type { AppData } from '@capacitylens/shared/types/entities'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import {
  DEFAULT_COMPANY_ID,
  makeActivity,
  makeAllocation,
  makeAppData,
  makeClient,
  makeProject,
  makeResource,
} from '@/test/fixtures'

/** Provides the tooltip ancestor required by isolated bars; the full scheduler supplies its own shared provider. */
export function renderWithTooltip(ui: ReactNode, options?: Omit<RenderOptions, 'wrapper'>) {
  function TooltipInGrid({ children }: { children: ReactNode }) {
    return (
      <SchedulerGridRoot>
        <TooltipProvider>{children}</TooltipProvider>
      </SchedulerGridRoot>
    )
  }

  return rtlRender(ui, { wrapper: TooltipInGrid, ...options })
}

/** Provides resolved Owner access and the tooltip ancestor required by ordinary isolated bars. */
export function renderWithOwnerAndTooltip(ui: ReactNode, options?: Omit<RenderOptions, 'wrapper'>) {
  function OwnerPermissionsAndTooltip({ children }: { children: ReactNode }) {
    return (
      <SchedulerGridRoot>
        <OwnerPermissions>
          <TooltipProvider>{children}</TooltipProvider>
        </OwnerPermissions>
      </SchedulerGridRoot>
    )
  }

  return rtlRender(ui, { wrapper: OwnerPermissionsAndTooltip, ...options })
}

/** Uniform June geometry with 48-pixel day columns and weekend minimisation disabled. */
export const GEOM = buildColumnGeometry(listDaysISO('2026-06-01', '2026-06-30'), 48, {
  minimiseWeekends: false,
  weekendWidth: 22,
})

/** Maps a pointer x-coordinate to the test grid column. */
export const indexAtClientX = (clientX: number): number => GEOM.indexAt(clientX)

/** Opens a Radix combobox by its accessible name/label and picks the option with the given name.
 * `label` accepts a RegExp for toolbar filters whose accessible name isn't a fixed string. */
export async function chooseOption(
  _user: ReturnType<typeof userEvent.setup>,
  label: string | RegExp,
  optionName: string
): Promise<void> {
  const trigger = screen.getByRole('combobox', { name: label })
  trigger.focus()
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  fireEvent.click(screen.getByRole('option', { name: optionName }))
}

/** Builds a minimal scoped scheduler fixture; callers may replace individual table arrays. */
export function schedulerDataset(overrides: Partial<AppData> = {}): AppData {
  const ACC = DEFAULT_COMPANY_ID
  return makeAppData({
    disciplines: [
      {
        ...NULLABLE_FIELDS.disciplines,
        id: 'd1',
        companyId: ACC,
        createdAt: 't',
        updatedAt: 't',
        name: 'Design',
        sortOrder: 0,
      },
    ],
    resources: [makeResource({ companyId: ACC, disciplineId: 'd1', name: 'Bruce', color: '#111' })],
    clients: [makeClient({ companyId: ACC })],
    projects: [makeProject({ companyId: ACC })],
    phases: [],
    activities: [makeActivity({ companyId: ACC })],
    allocations: [makeAllocation({ companyId: ACC })],
    timeOff: [],
    ...overrides,
  })
}
