import { describe, expect, it } from 'vitest'
import { createEmptyAppData, buildExternalCapacityDefaults } from '../types/entities.js'
import type { Resource } from '../types/entities.js'
import { NULLABLE_FIELDS } from '../types/nullableFields.js'
import { NEUTRAL_COLOR } from '../lib/color.js'
import { DomainError } from './errors.js'
import { assertDateRange, assertResourceExists, getOwned } from './mutations.js'

const TS = '2026-05-01T00:00:00.000Z'

function makeResource(overrides: Partial<Resource> = {}): Resource {
  return {
    ...NULLABLE_FIELDS.resources,
    id: 'r1',
    companyId: 'a1',
    kind: 'person',
    name: 'Bruce Wayne',
    jobTitle: 'Designer',
    employmentType: 'permanent',
    engagement: 'studio',
    workingHoursPerDay: 8,
    workingDays: [1, 2, 3, 4, 5],
    halfDays: [],
    color: '#2d75da',
    isFavourite: false,
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  }
}

describe('shared mutation guards', () => {
  it('returns the owned row, null when missing, and throws for cross-company rows', () => {
    const data = createEmptyAppData()
    const own = makeResource({ id: 'r1', companyId: 'a1' })
    const other = makeResource({ id: 'r2', companyId: 'a2' })
    data.resources = [own, other]

    expect(getOwned({ data, companyId: 'a1', key: 'resources', id: 'r1' })).toBe(own)
    expect(getOwned({ data, companyId: 'a1', key: 'resources', id: 'missing' })).toBeNull()
    expect(() => getOwned({ data, companyId: 'a1', key: 'resources', id: 'r2' })).toThrow(
      DomainError
    )
  })

  it('validates date ranges and rejects reversed or malformed dates', () => {
    expect(() => assertDateRange('2026-06-01', '2026-06-05')).not.toThrow()
    expect(() => assertDateRange('2026-06-05', '2026-06-01')).toThrow(DomainError)
    expect(() => assertDateRange('2026-02-30', '2026-03-01')).toThrow(DomainError)
  })

  it('requires an active, capacity-tracked resource in the active company for time off', () => {
    const data = createEmptyAppData()
    data.resources = [
      makeResource({ id: 'r-active', companyId: 'a1' }),
      makeResource({ id: 'r-archived', companyId: 'a1', archivedAt: TS }),
      makeResource({
        id: 'r-ext',
        companyId: 'a1',
        kind: 'external',
        color: NEUTRAL_COLOR,
        ...buildExternalCapacityDefaults(),
      }),
    ]

    expect(() =>
      assertResourceExists({ data, companyId: 'a1', resourceId: 'r-active' })
    ).not.toThrow()
    expect(() =>
      assertResourceExists({
        data,
        companyId: 'a1',
        resourceId: 'r-archived',
        existing: { resourceId: 'r-archived' },
      })
    ).not.toThrow()
    expect(() => assertResourceExists({ data, companyId: 'a1', resourceId: 'r-archived' })).toThrow(
      DomainError
    )
    expect(() => assertResourceExists({ data, companyId: 'a1', resourceId: 'r-ext' })).toThrow(
      DomainError
    )
    expect(() => assertResourceExists({ data, companyId: 'a1', resourceId: 'missing' })).toThrow(
      DomainError
    )
  })
})
