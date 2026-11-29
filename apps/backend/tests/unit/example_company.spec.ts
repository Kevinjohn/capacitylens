import { test } from '@japa/runner'
import { isPresetColor } from '@capacitylens/shared/lib/color'
import { calculateDayIndex, getWeekday } from '@capacitylens/shared/lib/dateMath'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData } from '@capacitylens/shared/types/entities'
import {
  buildCompanyExport,
  parseCompanyExport,
  prepareCompanyImport,
  serializeCompanyExport,
} from '@capacitylens/shared/data/companyExport'
import { countExampleRows } from '#services/example_company'
import {
  EXAMPLE_COMPANY_ID,
  buildExample,
  buildExampleCompanyData,
} from '#tests/helpers/unit/example_company'

test.group('buildExampleCompany', () => {
  test('builds exactly the documented small company, every row in the company', ({ assert }) => {
    const data = buildExample()
    assert.deepEqual(
      data.resources.map((row) => [row.name, row.jobTitle]),
      [
        ['Dick Grayson', 'Designer'],
        ['Barbara Gordon', 'Developer'],
      ]
    )
    assert.lengthOf(data.disciplines, 2)
    assert.lengthOf(data.clients, 1)
    assert.lengthOf(data.projects, 1)
    assert.lengthOf(data.phases, 1)
    assert.deepEqual(data.activities.map((row) => row.kind).sort(), [
      'internal',
      'project',
      'project',
    ])
    assert.lengthOf(data.timeOff, 1)
    assert.strictEqual(countExampleRows(data), 15)
    for (const rows of Object.values(data) as { companyId: string }[][]) {
      for (const row of rows) assert.strictEqual(row.companyId, EXAMPLE_COMPANY_ID)
    }
  })

  test('mints fresh unique ids on every call', ({ assert }) => {
    const ids = (data: AppData) =>
      (Object.values(data) as { id: string }[][]).flatMap((rows) => rows.map((row) => row.id))
    const first = ids({ ...createEmptyAppData(), ...buildExample() })
    const second = ids({ ...createEmptyAppData(), ...buildExample() })
    assert.strictEqual(new Set([...first, ...second]).size, first.length + second.length)
  })

  test('opens on the reference week and spans this week and the next on working days', ({
    assert,
  }) => {
    const { allocations, timeOff } = buildExample()
    const starts = allocations.map((row) => calculateDayIndex(row.startDate, '2031-09-15'))
    assert.strictEqual(Math.min(...starts), 0)
    assert.isAbove(
      Math.max(...allocations.map((row) => calculateDayIndex(row.endDate, '2031-09-15'))),
      6
    )
    for (const row of [...allocations, ...timeOff]) {
      assert.notStrictEqual(getWeekday(row.startDate), 0)
      assert.notStrictEqual(getWeekday(row.startDate), 6)
      assert.notStrictEqual(getWeekday(row.endDate), 0)
      assert.notStrictEqual(getWeekday(row.endDate), 6)
    }
  })

  test("lands on the company's own week when weeks start on Sunday", ({ assert }) => {
    const sunday = '2031-09-14'
    const { allocations } = buildExample({ referenceDate: sunday, weekStartsOn: 0 })
    assert.strictEqual(allocations.map((row) => row.startDate).sort()[0], '2031-09-15')
  })
})

test.group('buildExampleCompany rules', () => {
  test('follows the activity, project and colour rules', ({ assert }) => {
    const data = buildExample()
    const colourOf = new Map(data.disciplines.map((row) => [row.id, row.color]))
    for (const person of data.resources) {
      assert.strictEqual(person.color, colourOf.get(person.disciplineId ?? ''))
    }
    for (const row of [...data.disciplines, ...data.resources, ...data.clients, ...data.projects]) {
      assert.strictEqual(isPresetColor(row.color), true)
    }
    for (const activity of data.activities) {
      assert.strictEqual(activity.projectId === null, activity.kind !== 'project')
      assert.strictEqual(activity.phaseId === null || activity.kind === 'project', true)
    }
  })
})

test.group('buildExampleCompany transfer', () => {
  test('round-trips the example company byte for byte', ({ assert }) => {
    const file = serializeCompanyExport(
      buildCompanyExport(buildExampleCompanyData(), {
        companyId: EXAMPLE_COMPANY_ID,
        completeness: 'full',
      })
    )
    const prepared = prepareCompanyImport(parseCompanyExport(file), {
      companyId: EXAMPLE_COMPANY_ID,
      memberResourceLinks: [],
    })
    assert.strictEqual(
      serializeCompanyExport(
        buildCompanyExport(prepared.data, { companyId: EXAMPLE_COMPANY_ID, completeness: 'full' })
      ),
      file
    )
  })
})
