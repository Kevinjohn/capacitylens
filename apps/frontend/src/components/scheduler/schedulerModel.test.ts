import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { describe, it, expect, vi } from 'vitest'
import { buildSchedulerModel } from './schedulerModel'
import { buildEmptyFilters } from '@/store/useStore'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { AppData, Weekday } from '@capacitylens/shared/types/entities'
import { hasRenderableDateRange } from '@/lib/renderableDateRanges'
import {
  makeAllocation,
  makeClosure,
  makeResource,
  makeTimeOff,
  requireValue,
} from '@/test/fixtures'
import {
  listAllBars,
  listBarIds,
  build,
  makeDataset,
  days,
  end,
  geom,
  makeDatasetWithExternal,
  makeDisciplines,
  start,
} from '@/test/schedulerModelTestKit'

const dataset = () => makeDataset(makeDisciplines())

function buildCompanyWorkingWeekRow(data: AppData, companyWorkingDays: Weekday[]) {
  return requireValue(
    buildSchedulerModel({
      data,
      geom,
      days,
      visibleWindow: { start, end },
      capacity: null,
      filters: buildEmptyFilters(),
      preferences: {
        disciplinesEnabled: true,
        placeholdersEnabled: true,
        externalEnabled: true,
        companyWorkingDays,
      },
    })
      .flatMap((group) => group.rows)
      .find((candidate) => candidate.resource.id === 'r1'),
    'r1 scheduler row'
  )
}

describe('#257 characterization: company-off tint/capacity agreement', () => {
  it('tints a company-closed Friday unavailable', () => {
    const row = buildCompanyWorkingWeekRow(dataset(), [1, 2, 3, 4])

    expect(row.dayStates[4]).toMatchObject({ unavailable: true, creationBlocked: true })
  })

  it('marks every visible day creation-blocked for a resource with no effective working week', () => {
    const data = dataset()
    const row = buildCompanyWorkingWeekRow(data, [0])

    expect(row.dayStates).toHaveLength(days.length)
    expect(row.dayStates.every(({ creationBlocked }) => creationBlocked)).toBe(true)
  })

  it('suppresses a saved Friday half-day tint when Friday is company-closed', () => {
    const data = dataset()
    data.resources = data.resources.map((resource) =>
      resource.id === 'r1' ? { ...resource, halfDays: [5] } : resource
    )
    const row = buildCompanyWorkingWeekRow(data, [1, 2, 3, 4])

    expect(row.dayStates[4]).toMatchObject({ unavailable: true, partialCapacity: false })
  })
})

describe('buildSchedulerModel', () => {
  // External rows exclude capacity cues even for zero-availability dates and stray time-off records.
  it('groups by discipline and positions bars (no filters)', () => {
    const model = build()
    expect(model.map((g) => g.title)).toEqual(['Design', 'Development'])
    expect(listBarIds(model)).toEqual(['a1', 'a2', 'a3'])
    const a1 = requireValue(
      listAllBars(model).find((b) => b.allocation.id === 'a1'),
      'a1 bar'
    )
    expect(a1.x).toBe(0)

    expect(a1.width).toBe(96)
  })

  it('surfaces the last surviving linked-series end without inferring legacy repeats', () => {
    const data = dataset()
    data.allocations = [
      {
        ...requireValue(data.allocations[0], 'a1 allocation'),
        seriesId: 'series-1',
        endDate: '2026-06-02',
      },
      {
        ...requireValue(data.allocations[0], 'a1 allocation'),
        id: 'series-later',
        seriesId: 'series-1',
        startDate: '2026-08-10',
        endDate: '2026-08-12',
      },
      { ...requireValue(data.allocations[1], 'a2 allocation'), id: 'legacy-repeat' },
    ]
    const model = buildSchedulerModel({
      data,
      geom,
      days,
      visibleWindow: { start, end },
      capacity: null,
      filters: buildEmptyFilters(),
      preferences: { disciplinesEnabled: true, placeholdersEnabled: true, externalEnabled: true },
    })

    expect(listAllBars(model).find((bar) => bar.allocation.id === 'a1')?.seriesEnd).toBe(
      '2026-08-12'
    )
    const legacyRepeat = listAllBars(model).find((bar) => bar.allocation.id === 'legacy-repeat')
    expect(legacyRepeat).toBeDefined()
    expect(legacyRepeat).not.toHaveProperty('seriesEnd')
  })

  it('reports and omits corrupt schedule ranges instead of rendering focusable slivers', () => {
    const d = dataset()
    const firstAllocation = d.allocations[0]
    const firstResource = d.resources[0]
    expect(firstAllocation).toBeDefined()
    expect(firstResource).toBeDefined()
    if (!firstAllocation || !firstResource) {
      throw new Error('Expected the base scheduler fixture rows.')
    }
    const corrupt = { ...firstAllocation, startDate: '2026-6-1' }
    d.allocations[0] = corrupt
    const corruptTimeOff = {
      ...NULLABLE_FIELDS.timeOff,
      id: 'corrupt-time-off',
      companyId: 'acct-test',
      createdAt: 't',
      updatedAt: 't',
      resourceId: firstResource.id,
      startDate: '2026-06-03',
      endDate: 'not-a-date',
      type: 'holiday' as const,
    }
    d.timeOff.push(corruptTimeOff)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(hasRenderableDateRange(corrupt)).toBe(false)
      expect(error).not.toHaveBeenCalled()
      const buildCorrupt = () =>
        buildSchedulerModel({
          data: d,
          geom,
          days,
          visibleWindow: { start, end },
          capacity: null,
          filters: buildEmptyFilters(),
          preferences: {
            disciplinesEnabled: true,
            placeholdersEnabled: true,
            externalEnabled: true,
          },
        })

      const first = buildCorrupt()
      buildCorrupt()

      expect(
        first
          .flatMap((group) => group.rows)
          .flatMap((row) => row.bars.map((bar) => bar.allocation.id))
      ).not.toContain(corrupt.id)
      expect(
        first.flatMap((group) => group.rows).flatMap((row) => row.timeOff.map((block) => block.id))
      ).not.toContain(corruptTimeOff.id)
      expect(error).toHaveBeenCalledTimes(2)
      expect(error).toHaveBeenCalledWith(`Scheduler omitted ${corrupt.id}: invalid date range.`)
      expect(error).toHaveBeenCalledWith(
        `Scheduler omitted ${corruptTimeOff.id}: invalid date range.`
      )
    } finally {
      error.mockRestore()
    }
  })

  it('leaves day states untouched by a closure it omits for an invalid range', () => {
    const d = dataset()
    const buildRows = (data: AppData) =>
      buildSchedulerModel({
        data,
        geom,
        days,
        visibleWindow: { start, end },
        capacity: null,
        filters: buildEmptyFilters(),
        preferences: { disciplinesEnabled: true, placeholdersEnabled: true, externalEnabled: true },
      })
        .flatMap((group) => group.rows)
        .map(({ resource, dayStates, utilisation }) => ({
          id: resource.id,
          dayStates,
          utilisation,
        }))
    const clean = buildRows(d)
    expect(clean.some((row) => row.dayStates.some((state) => !state.creationBlocked))).toBe(true)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const corruptClosure = {
      id: 'corrupt-closure',
      companyId: 'acct-test',
      createdAt: 't',
      updatedAt: 't',
      name: 'Company shutdown',
      startDate: '2026-02-30',
      endDate: end,
    }

    expect(buildRows({ ...d, closures: [corruptClosure] })).toEqual(clean)
    expect(error).toHaveBeenCalledWith(
      `Scheduler omitted ${corruptClosure.id}: invalid date range.`
    )
    error.mockRestore()
  })

  it('draws personal time off as blocks and a company closure as time off without a block', () => {
    const d = makeDatasetWithExternal()
    d.timeOff.push(
      makeTimeOff({
        id: 'to-monday',
        companyId: 'acct-test',
        startDate: '2026-06-01',
        endDate: '2026-06-01',
        note: 'Gotham gala',
      }),
      makeTimeOff({
        id: 'to-tuesday',
        companyId: 'acct-test',
        startDate: '2026-06-02',
        endDate: '2026-06-02',
        type: 'sick',
      })
    )
    d.closures.push(
      makeClosure({ companyId: 'acct-test', startDate: '2026-06-03', endDate: '2026-06-03' })
    )
    const rows = buildSchedulerModel({
      data: d,
      geom,
      days,
      visibleWindow: { start, end },
      capacity: null,
      filters: buildEmptyFilters(),
      preferences: { disciplinesEnabled: true, placeholdersEnabled: true, externalEnabled: true },
    }).flatMap((group) => group.rows)
    const rowOf = (id: string) =>
      requireValue(
        rows.find((row) => row.resource.id === id),
        `${id} scheduler row`
      )
    const r1 = rowOf('r1')

    expect(r1.timeOff).toEqual([
      expect.objectContaining({
        id: 'to-monday',
        x: geom.getDateX('2026-06-01'),
        width: geom.getDatesWidth('2026-06-01', '2026-06-01'),
        note: 'Gotham gala',
      }),
      expect.objectContaining({ id: 'to-tuesday', x: geom.getDateX('2026-06-02') }),
    ])
    expect(r1.dayStates.map((state) => state.hasTimeOff)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ])
    expect(r1.dayStates.map((state) => state.unavailable)).toEqual([
      true,
      true,
      true,
      false,
      false,
      true,
      true,
    ])
    expect(rowOf('r2').dayStates[2]).toMatchObject({ hasTimeOff: true, unavailable: true })
    expect(rowOf('ext1').timeOff).toEqual([])
    expect(rowOf('ext1').dayStates[2]).toMatchObject({
      hasTimeOff: false,
      unavailable: false,
      creationBlocked: false,
    })
  })

  it('tints a saved half day as partial capacity unless the day is unavailable', () => {
    const data = dataset()
    data.resources = data.resources.map((resource) =>
      resource.id === 'r1' ? { ...resource, halfDays: [1, 2] } : resource
    )
    data.timeOff.push(
      makeTimeOff({ companyId: 'acct-test', startDate: '2026-06-01', endDate: '2026-06-01' })
    )
    const row = buildCompanyWorkingWeekRow(data, [1, 2, 3, 4, 5])

    expect(row.dayStates.map((state) => state.partialCapacity)).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ])
  })
})

function buildNonActiveResourceData(): AppData {
  const d = dataset()
  d.disciplines.push({
    id: 'd-ops',
    color: null,
    companyId: 'acct-test',
    createdAt: 't',
    updatedAt: 't',
    name: 'Ops',
    sortOrder: 2,
  })
  d.resources.push(
    makeResource({
      id: 'r-arch',
      companyId: 'acct-test',
      archivedAt: '2026-05-01T00:00:00.000Z',
      name: 'Archived Ann',
      jobTitle: 'Ops',
      disciplineId: 'd-ops',
      color: '#6',
    })
  )

  d.allocations.push(makeAllocation({ id: 'a-arch', companyId: 'acct-test', resourceId: 'r-arch' }))
  return d
}

describe('buildSchedulerModel(buildActiveData(data), …) — non-active resources vanish (P2.4)', () => {
  const buildActive = (d: AppData) =>
    buildSchedulerModel({
      data: buildActiveData(d),
      geom,
      days,
      visibleWindow: { start, end },
      capacity: null,
      filters: buildEmptyFilters(),
      preferences: {
        disciplinesEnabled: true,
        placeholdersEnabled: true,
        externalEnabled: true,
      },
    })

  // Exercise the shared active-only projection before modeling so retained inactive rows cannot create normal schedule lanes.
  const withNonActive: () => AppData = buildNonActiveResourceData
  it('RAW data renders the archived lane; the active-only projection does NOT', () => {
    const d = withNonActive()

    const raw = buildSchedulerModel({
      data: d,
      geom,
      days,
      visibleWindow: { start, end },
      capacity: null,
      filters: buildEmptyFilters(),
      preferences: {
        disciplinesEnabled: true,
        placeholdersEnabled: true,
        externalEnabled: true,
      },
    })
    const rawResourceIds = raw.flatMap((g) => g.rows).map((r) => r.resource.id)
    expect(rawResourceIds).toEqual(expect.arrayContaining(['r1', 'r2', 'r-arch']))

    const model = buildActive(d)
    const resourceIds = model.flatMap((g) => g.rows).map((r) => r.resource.id)

    expect(resourceIds).toEqual(['r1', 'r2'])
    expect(resourceIds).not.toContain('r-arch')

    const barIdsAll = listBarIds(model)
    expect(barIdsAll).not.toContain('a-arch')

    expect(model.map((g) => g.title)).not.toContain('Ops')
  })

  it('hides scheduled work beneath an archived client', () => {
    const d = dataset()
    d.clients.push({
      ...NULLABLE_FIELDS.clients,
      id: 'c-arch',
      companyId: 'acct-test',
      createdAt: 't',
      updatedAt: 't',
      name: 'Gone Co',
      color: '#8',
      archivedAt: '2026-05-01T00:00:00.000Z',
    })
    d.projects.push({
      ...NULLABLE_FIELDS.projects,
      id: 'p-orphan',
      companyId: 'acct-test',
      createdAt: 't',
      updatedAt: 't',
      name: 'Orphan P',
      clientId: 'c-arch',
      color: '#9',
    })
    d.activities.push({
      ...NULLABLE_FIELDS.activities,
      id: 't-orphan',
      companyId: 'acct-test',
      createdAt: 't',
      updatedAt: 't',
      name: 'Orphan T',
      kind: 'project',
      projectId: 'p-orphan',
    })
    d.allocations.push({
      ...NULLABLE_FIELDS.allocations,
      id: 'a-orphan',
      companyId: 'acct-test',
      createdAt: 't',
      updatedAt: 't',
      resourceId: 'r1',
      activityId: 't-orphan',
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      hoursPerDay: 8,
      status: 'confirmed',
    })
    const model = buildActive(d)
    const barIdsAll = listBarIds(model)
    expect(barIdsAll).not.toContain('a-orphan')
  })
})
