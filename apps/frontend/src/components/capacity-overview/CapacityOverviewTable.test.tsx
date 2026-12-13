import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData, Resource } from '@capacitylens/shared/types/entities'
import type { CapacityDisplayMode } from './capacityOverviewBar'
import { buildCapacityOverviewModel } from './capacityOverviewModel'
import type { CapacityOverviewModel, CapacityOverviewPeriodResult } from './capacityOverviewModel'
import { CapacityOverviewTable } from './CapacityOverviewTable'
import { loadPlanningData, resetStoreWithCompany, makeCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'

const resource = (id: string, kind: Resource['kind'] = 'person'): Resource => ({
  ...NULLABLE_FIELDS.resources,
  id,
  companyId: 'company',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  kind,
  name: kind === 'placeholder' ? '' : id,
  jobTitle: 'Designer',
  employmentType: 'permanent',
  engagement: 'studio',
  workingHoursPerDay: 8,
  workingDays: [1, 2, 3, 4, 5],
  halfDays: [],
  color: '#2563eb',
  isFavourite: false,
})

const periods = [
  { index: 0, key: 'this-week', start: '2026-09-10', end: '2026-09-13', partial: true },
  { index: 1, key: 'next-week', start: '2026-09-14', end: '2026-09-20', partial: false },
  { index: 2, key: 'week-3', start: '2026-09-21', end: '2026-09-27', partial: false },
  { index: 3, key: 'week-4', start: '2026-09-28', end: '2026-10-04', partial: false },
] as const

function period(
  index: number,
  values: Partial<CapacityOverviewPeriodResult>
): CapacityOverviewPeriodResult {
  const overviewPeriod = periods[index]
  if (!overviewPeriod) throw new Error(`Missing test period ${index}`)
  return {
    period: overviewPeriod,
    availableHours: 40,
    freeHours: 40,
    overHours: 0,
    tentativeHours: 0,
    freeDays: 5,
    overDays: 0,
    tentativeDays: 0,
    unassignedDemandHours: 0,
    unassignedDemandDays: 0,
    state: 'available',
    ...values,
  }
}

const clarkKent = { ...resource('Clark Kent'), avatarUrl: 'https://images.example/clark.png' }
const placeholderSlot = resource('slot', 'placeholder')

// Real (if minimal) AppData, matched by id to the model's rows above, so the person schedule
// trigger resolves the real per-resource title instead of the fallback an empty dataset produces.
const data: AppData = { ...createEmptyAppData(), resources: [clarkKent, placeholderSlot] }

const model: CapacityOverviewModel = {
  measured: true,
  periods: [...periods],
  groups: [
    {
      key: 'design',
      title: 'Design',
      rows: [
        {
          resource: clarkKent,
          periods: [
            period(0, {
              freeHours: 12,
              freeDays: 1.5,
              tentativeHours: 8,
              tentativeDays: 1,
              overHours: 2,
              overDays: 0.25,
            }),
            period(1, { state: 'fully-booked', freeHours: 0, freeDays: 0 }),
            period(2, { state: 'unavailable', availableHours: 0, freeHours: 0, freeDays: 0 }),
            period(3, { availableHours: 32, freeHours: 32, freeDays: 4 }),
          ],
        },
        {
          resource: placeholderSlot,
          periods: [
            period(0, { state: 'unassigned', freeDays: 0, unassignedDemandDays: 2 }),
            period(1, { state: 'unassigned', freeDays: 0 }),
            period(2, { state: 'unassigned', freeDays: 0 }),
            period(3, { state: 'unassigned', freeDays: 0 }),
          ],
        },
      ],
    },
  ],
}

function renderTable(
  overrides: Partial<{
    model: CapacityOverviewModel
    showTotals: boolean
    capacityDisplayMode: CapacityDisplayMode
    includeTentative: boolean
    onIncludeTentativeChange: (checked: boolean) => void
    onHasAvailabilityChange: (checked: boolean) => void
    onShowTotalsChange: (checked: boolean) => void
    onCapacityDisplayModeChange: (mode: CapacityDisplayMode) => void
  }> = {}
) {
  const props = {
    model,
    horizon: '4-weeks' as const,
    data,
    includeTentative: true,
    hasAvailability: false,
    showTotals: false,
    capacityDisplayMode: 'ledger' as const,
    onHorizonChange: vi.fn(),
    onIncludeTentativeChange: vi.fn(),
    onHasAvailabilityChange: vi.fn(),
    onShowTotalsChange: vi.fn(),
    onCapacityDisplayModeChange: vi.fn(),
    ...overrides,
  }
  const view = render(<CapacityOverviewTable {...props} />)
  return {
    ...view,
    rerender: (next: typeof overrides) =>
      view.rerender(<CapacityOverviewTable {...props} {...next} />),
  }
}

describe('CapacityOverviewTable date style', () => {
  // Unmount first: outside `CompanyDateRoute`, a mounted table cannot outlive its company's date.
  afterEach(() => {
    cleanup()
    return resetStoreWithCompany()
  })

  it('re-reads column headers when the date style changes with a stable model', async () => {
    await resetStoreWithCompany('company')
    loadPlanningData({
      ...data,
      companies: [makeCompany({ id: 'company', dateStyle: 'day-month' })],
    })
    await useStore.getState().refreshPlanning()
    renderTable()
    expect(screen.getByRole('columnheader', { name: /10 – 13 Sep/ })).toBeInTheDocument()

    await act(async () => {
      await useStore.getState().updateCompany('company', { dateStyle: 'month-day' })
    })

    expect(screen.getByRole('columnheader', { name: /Sep 10 – 13/ })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /10 – 13 Sep/ })).not.toBeInTheDocument()
  })
})

describe('CapacityOverviewTable content', () => {
  it("uses a person's stored image and none without one", () => {
    class LoadedImage {
      complete = true
      naturalWidth = 1
      src = ''
      addEventListener() {}
      removeEventListener() {}
    }
    vi.stubGlobal('Image', LoadedImage)
    try {
      const { rerender } = renderTable()
      const avatar = () =>
        within(screen.getByRole('row', { name: /Clark Kent/ }))
          .getByTestId('person-schedule-trigger')
          .querySelector('img')
      expect(avatar()).toHaveAttribute('src', 'https://images.example/clark.png')
      const withoutStoredImage: Resource = { ...clarkKent }
      withoutStoredImage.avatarUrl = null
      rerender({
        model: {
          ...model,
          groups: model.groups.map((group) => ({
            ...group,
            rows: group.rows.map((row) =>
              row.resource.id === clarkKent.id ? { ...row, resource: withoutStoredImage } : row
            ),
          })),
        },
      })
      expect(avatar()).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('renders twelve aligned week columns and a keyboard scroll region', () => {
    const twelveWeekModel = buildCapacityOverviewModel({
      data,
      today: '2026-06-03',
      horizon: '12-weeks',
      capacity: null,
      disciplinesEnabled: false,
    })

    renderTable({ model: twelveWeekModel })

    const table = screen.getByRole('table', { name: 'Overview' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(13)
    expect(table).toHaveStyle({ minWidth: '1684px' })
    expect(screen.getByTestId('capacity-overview-table-region')).toHaveClass('overflow-auto')
    expect(within(table).getByRole('columnheader', { name: '3 – 7 Jun' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: '17 – 23 Aug' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: '3 – 7 Jun' })).toHaveClass(
      'sticky',
      'top-0'
    )
    expect(screen.getByTestId('capacity-overview-table-region')).toHaveStyle({
      containerType: 'inline-size',
    })
    expect(screen.getByRole('region', { name: 'Overview table' })).toHaveAttribute('tabindex', '0')
  })

  it('derives an empty table span from the displayed week count', () => {
    const twelveWeekModel = buildCapacityOverviewModel({
      data: { ...createEmptyAppData(), resources: [] },
      today: '2026-06-03',
      horizon: '12-weeks',
      capacity: null,
    })
    renderTable({ model: twelveWeekModel })

    const emptyState = screen.getByText('No people match this view.')
    expect(emptyState.parentElement).toHaveAttribute('colspan', '13')
    expect(emptyState).toHaveClass('sticky', 'left-0', 'w-[100cqi]', 'text-center')
  })

  it('renders the ledger: free days out of capacity, overbooking, dashes and unassigned demand', () => {
    class LoadedImage {
      complete = true
      naturalWidth = 1
      crossOrigin: string | null = null
      referrerPolicy = ''
      src = ''
      addEventListener() {}
      removeEventListener() {}
    }
    vi.stubGlobal('Image', LoadedImage)
    try {
      renderTable()

      expect(screen.getByRole('columnheader', { name: '10 – 13 Sep' })).not.toHaveTextContent(
        '2026'
      )
      expect(screen.getByRole('columnheader', { name: '28 Sep – 4 Oct' })).toBeInTheDocument()
      const person = screen.getByRole('row', { name: /Clark Kent/ })
      const avatar = () =>
        within(screen.getByRole('row', { name: /Clark Kent/ }))
          .getByTestId('person-schedule-trigger')
          .querySelector('img')
      expect(avatar()).toHaveAttribute('src', 'https://images.example/clark.png')
      expect(avatar()).toHaveAttribute('referrerpolicy', 'no-referrer')
      const cells = within(person).getAllByRole('cell')
      expect(within(cells[0] as HTMLElement).getByText('1.5d')).toHaveClass('text-ink')

      expect(within(cells[0] as HTMLElement).queryByText('/ 5d')).not.toBeInTheDocument()
      expect(within(cells[0] as HTMLElement).getByText('+0.25d')).toHaveClass('text-danger')
      const overbookedBar = within(cells[0] as HTMLElement).getByTestId('capacity-ledger-bar')
      expect(overbookedBar.children).toHaveLength(2)
      expect(within(cells[3] as HTMLElement).getByText('/ 4d')).toHaveClass('text-faint')
      expect(
        within(cells[0] as HTMLElement).getByText(
          '10 – 13 Sep · 1.5d free of 5d · 1d tentative · 0.25d overbooked'
        )
      ).toHaveClass('sr-only')
      expect(cells[0]).toHaveAttribute(
        'title',
        '10 – 13 Sep · 1.5d free of 5d · 1d tentative · 0.25d overbooked'
      )
      expect(within(cells[2] as HTMLElement).getByText('21 – 27 Sep · No capacity')).toHaveClass(
        'sr-only'
      )
      const emptyCapacity = within(person).getAllByText('—')
      expect(emptyCapacity).toHaveLength(1)
      expect(emptyCapacity.every((value) => value.classList.contains('text-faint'))).toBe(true)
      expect(within(cells[2] as HTMLElement).getByText('No capacity')).toBeInTheDocument()
      expect(within(cells[3] as HTMLElement).getByText('/ 4d')).toBeInTheDocument()
      const placeholder = screen.getByRole('row', { name: /Placeholder.*Designer/ })
      expect(within(placeholder).getByText('2d unassigned')).toBeInTheDocument()
      expect(within(placeholder).queryByTestId('capacity-ledger-bar')).not.toBeInTheDocument()
      expect(
        within(screen.getByTestId('capacity-overview-group')).getByText('1 person')
      ).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('colours the ledger bar by the share of capacity still free and hatches tentative time', () => {
    renderTable()

    const cells = within(screen.getByRole('row', { name: /Clark Kent/ })).getAllByRole('cell')
    const firstFree = within(cells[0] as HTMLElement).getByTestId('capacity-bar-free')
    expect(firstFree).toHaveAttribute('data-tone', 'danger')
    expect(firstFree).toHaveStyle({ width: '30%' })
    const firstTentative = within(cells[0] as HTMLElement).getByTestId('capacity-bar-tentative')
    expect(firstTentative).toHaveStyle({ width: '20%' })
    expect(firstTentative.style.background).toContain('repeating-linear-gradient')
    expect(firstTentative.style.background).toContain('var(--color-faint)')
    expect(within(cells[1] as HTMLElement).getByTestId('capacity-bar-free')).toHaveStyle({
      width: '0%',
    })
    const fourthFree = within(cells[3] as HTMLElement).getByTestId('capacity-bar-free')
    expect(fourthFree).toHaveAttribute('data-tone', 'ok')
    expect(fourthFree).toHaveStyle({ width: '100%' })
  })

  it("names a placeholder's trigger from its job title, not the generic placeholder fallback", () => {
    renderTable()

    // The schedule trigger must receive real scoped resource data so it can resolve its role-specific accessible title.
    const trigger = screen.getByRole('button', {
      name: "View Placeholder — Designer's schedule ?",
    })
    expect(trigger).toHaveAttribute('data-testid', 'person-schedule-trigger')
  })
})

describe('CapacityOverviewTable interactions', () => {
  it('toggles the tentative and availability pills', async () => {
    const user = userEvent.setup()
    const onIncludeTentativeChange = vi.fn()
    const onHasAvailabilityChange = vi.fn()
    renderTable({ onIncludeTentativeChange, onHasAvailabilityChange })

    const tentative = screen.getByRole('button', { name: 'Tentative' })
    expect(tentative).toHaveAttribute('aria-pressed', 'true')
    await user.click(tentative)
    expect(onIncludeTentativeChange).toHaveBeenCalledWith(false)
    const availability = screen.getByRole('button', { name: 'Has availability' })
    expect(availability).toHaveAttribute('aria-pressed', 'false')
    await user.click(availability)
    expect(onHasAvailabilityChange).toHaveBeenCalledWith(true)
  })

  it('switches between Ledger and Load curve', async () => {
    const user = userEvent.setup()
    const onCapacityDisplayModeChange = vi.fn()
    renderTable({ onCapacityDisplayModeChange })

    expect(screen.getByRole('radio', { name: 'Ledger' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('radio', { name: 'Load curve' }))
    expect(onCapacityDisplayModeChange).toHaveBeenCalledWith('load-curve')
  })

  it('hides the totals tier by default and shows visible-people totals when toggled on', async () => {
    const user = userEvent.setup()
    const onShowTotalsChange = vi.fn()
    const { rerender } = renderTable({ onShowTotalsChange })

    const legend = screen.getByTestId('capacity-overview-legend')
    expect(legend).not.toHaveTextContent('Committed')
    expect(legend).toHaveTextContent('Tentative')
    expect(screen.getByTestId('capacity-overview-toolbar')).toContainElement(legend)
    const totals = screen.getByRole('button', { name: 'Totals' })
    expect(totals).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByTestId('capacity-overview-totals')).not.toBeInTheDocument()
    expect(within(screen.getByRole('table')).getAllByRole('columnheader')).toHaveLength(5)

    await user.click(totals)
    expect(onShowTotalsChange).toHaveBeenCalledWith(true)

    rerender({ showTotals: true })
    expect(legend).toHaveTextContent('Committed')
    const totalsRow = screen.getByTestId('capacity-overview-totals')
    const totalsCells = within(totalsRow).getAllByTestId('capacity-overview-totals-cell')
    expect(totalsCells).toHaveLength(4)
    expect(totalsCells[0]).toHaveClass('sticky', 'top-10')
    expect(
      within(screen.getByRole('table')).getByRole('columnheader', { name: '10 – 13 Sep' })
    ).toHaveClass('h-10')

    expect(within(totalsCells[0] as HTMLElement).getByText('50%')).toHaveClass(
      'text-muted-foreground'
    )
    expect(within(totalsCells[0] as HTMLElement).queryByText('1.5d')).not.toBeInTheDocument()
    expect(within(totalsCells[0] as HTMLElement).getByText('+0.25d')).toHaveClass('text-danger')
    expect(within(totalsCells[3] as HTMLElement).getByText('4d')).toBeInTheDocument()
    expect(totalsCells[0]).toHaveAttribute(
      'title',
      '10 – 13 Sep · 2.5d committed of 5d · 1d tentative · 0.25d overbooked'
    )
    expect(
      within(totalsCells[0] as HTMLElement).getByTestId('capacity-totals-committed')
    ).toHaveStyle({
      width: '50%',
    })
    expect(
      within(totalsCells[0] as HTMLElement).getByTestId('capacity-totals-tentative')
    ).toHaveStyle({
      width: '20%',
    })

    expect(within(totalsCells[1] as HTMLElement).getByText('100%')).toHaveClass('text-danger')
    expect(totalsCells[2]).toHaveTextContent('No capacity')
    expect(totalsCells[2]).not.toHaveTextContent('0%')
    expect(totalsCells[2]).toHaveAttribute('title', '21 – 27 Sep · No capacity')

    expect(within(screen.getByRole('table')).getAllByRole('columnheader')).toHaveLength(5)
    expect(totalsRow.firstElementChild).toBeEmptyDOMElement()
    expect(
      within(screen.getByTestId('capacity-overview-group')).queryByText(/committed/)
    ).not.toBeInTheDocument()
  })

  it('renders Load curve with shape only, keeping the figures for assistive technology', () => {
    renderTable({ capacityDisplayMode: 'load-curve' })

    const person = screen.getByRole('row', { name: /Clark Kent/ })
    expect(within(person).queryByText('1.5d')).not.toBeInTheDocument()
    expect(within(person).queryByText('/ 5d')).not.toBeInTheDocument()
    const accessibleValue = within(person).getByText(
      '10 – 13 Sep · 1.5d free of 5d · 1d tentative · 0.25d overbooked'
    )
    expect(accessibleValue).toHaveClass('sr-only')
    expect(within(person).queryByTestId('capacity-ledger-bar')).not.toBeInTheDocument()
    const firstWeekCell = accessibleValue.closest('td') as HTMLElement
    const curve = within(firstWeekCell).getByTestId('capacity-load-curve')

    expect(curve.children).toHaveLength(2)
    expect(within(curve).getByTestId('capacity-bar-free')).toHaveStyle({ height: '30%' })
    expect(within(curve).getByTestId('capacity-bar-tentative')).toHaveStyle({ height: '20%' })

    const cells = within(person).getAllByRole('cell')
    const fourthCurve = within(cells[3] as HTMLElement).getByTestId('capacity-load-curve')
    expect(within(fourthCurve).getByTestId('capacity-bar-free')).toHaveStyle({ height: '100%' })
    expect(within(fourthCurve).getByTestId('capacity-bar-free')).toHaveAttribute('data-tone', 'ok')
    expect(within(fourthCurve).getByTestId('capacity-bar-free').style.background).toBe(
      'var(--color-ok)'
    )
  })

  it('drops the tentative band when tentative work is excluded', () => {
    const withoutTentative: CapacityOverviewModel = {
      ...model,
      groups: model.groups.map((group) => ({
        ...group,
        rows: group.rows.map((row) => ({
          ...row,
          periods: row.periods.map((result) => ({
            ...result,
            tentativeHours: 0,
            tentativeDays: 0,
          })),
        })),
      })),
    }
    renderTable({ model: withoutTentative, includeTentative: false, showTotals: true })
    expect(screen.getByTestId('capacity-overview-legend')).not.toHaveTextContent('Tentative')

    const cells = within(screen.getByRole('row', { name: /Clark Kent/ })).getAllByRole('cell')
    expect(within(cells[0] as HTMLElement).getByTestId('capacity-bar-tentative')).toHaveStyle({
      width: '0%',
    })
    expect(cells[0]).toHaveAttribute('title', '10 – 13 Sep · 1.5d free of 5d · 0.25d overbooked')
    const totalsCell = screen.getAllByTestId('capacity-overview-totals-cell')[0] as HTMLElement
    expect(totalsCell).toHaveAttribute(
      'title',
      '10 – 13 Sep · 3.5d committed of 5d · 0.25d overbooked'
    )
    expect(screen.getByRole('button', { name: 'Tentative' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('never renders a bar for unassigned-demand rows in either mode', () => {
    const { rerender } = renderTable({ capacityDisplayMode: 'load-curve' })

    const placeholder = screen.getByRole('row', { name: /Placeholder.*Designer/ })
    expect(within(placeholder).getByText('2d unassigned')).toBeInTheDocument()
    expect(within(placeholder).queryByTestId('capacity-load-curve')).not.toBeInTheDocument()
    rerender({ capacityDisplayMode: 'ledger' })
    expect(within(placeholder).queryByTestId('capacity-ledger-bar')).not.toBeInTheDocument()
  })

  it('collapses and expands discipline rows', async () => {
    const user = userEvent.setup()
    renderTable()

    const groupToggle = screen.getByRole('button', { name: /^Design/ })
    expect(groupToggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(groupToggle)
    expect(groupToggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('row', { name: /Clark Kent/ })).not.toBeInTheDocument()
    await user.click(groupToggle)
    expect(screen.getByRole('row', { name: /Clark Kent/ })).toBeInTheDocument()
  })

  it('shows an explanation instead of figures in Blocks mode', () => {
    renderTable({ model: { ...model, measured: false, reason: 'blocks-mode', groups: [] } })

    expect(
      screen.getByRole('heading', { name: 'Overview needs measured capacity' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByTestId('capacity-overview-legend')).not.toBeInTheDocument()
  })
})
