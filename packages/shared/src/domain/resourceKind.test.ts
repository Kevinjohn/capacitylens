import { describe, expect, it } from 'vitest'
import { NEUTRAL_COLOR } from '../lib/color.js'
import type { ResourceKindRule } from './resourceKind.js'
import {
  getResourceKindRule,
  holdsFixedValue,
  isResourceKind,
  listFixedFields,
} from './resourceKind.js'

describe('getResourceKindRule', () => {
  it('lets a person choose their capacity and keeps them off projects', () => {
    expect(getResourceKindRule('person')).toEqual({
      requiresName: true,
      fixed: {},
      unused: ['projectId'],
    })
  })

  it('fixes a placeholder to the default week at the studio, with no name required', () => {
    expect(getResourceKindRule('placeholder')).toEqual({
      requiresName: false,
      fixed: { workingDays: [1, 2, 3, 4, 5], halfDays: [], engagement: 'studio' },
      unused: ['firstAvailableDate', 'lastAvailableDate', 'avatarUrl', 'isFavourite'],
    })
  })

  it('fixes every capacity field of an external resource and leaves its links empty', () => {
    const rule = getResourceKindRule('external') as ResourceKindRule
    expect(rule).toEqual({
      requiresName: true,
      fixed: {
        workingDays: [1, 2, 3, 4, 5],
        halfDays: [],
        employmentType: 'permanent',
        engagement: 'studio',
        workingHoursPerDay: 8,
        color: NEUTRAL_COLOR,
      },
      unused: ['disciplineId', 'projectId', 'firstAvailableDate', 'lastAvailableDate', 'avatarUrl'],
    })
    expect(listFixedFields(rule)).toEqual([
      'workingDays',
      'halfDays',
      'employmentType',
      'engagement',
      'workingHoursPerDay',
      'color',
    ])
  })

  it('has no rule for a value that is not a resource kind', () => {
    expect(getResourceKindRule('robot')).toBeUndefined()
    expect(isResourceKind('robot')).toBe(false)
    expect(isResourceKind('external')).toBe(true)
  })

  it('gives every caller its own weekday arrays', () => {
    const first = getResourceKindRule('placeholder') as ResourceKindRule
    first.fixed.workingDays?.push(6)
    expect((getResourceKindRule('placeholder') as ResourceKindRule).fixed.workingDays).toEqual([
      1, 2, 3, 4, 5,
    ])
  })
})

describe('holdsFixedValue', () => {
  const external = getResourceKindRule('external') as ResourceKindRule
  const person = getResourceKindRule('person') as ResourceKindRule

  it('compares weekday lists in order and other values exactly', () => {
    expect(holdsFixedValue(external, 'workingDays', [1, 2, 3, 4, 5])).toBe(true)
    expect(holdsFixedValue(external, 'workingDays', [5, 4, 3, 2, 1])).toBe(false)
    expect(holdsFixedValue(external, 'workingHoursPerDay', 8)).toBe(true)
    expect(holdsFixedValue(external, 'workingHoursPerDay', '8')).toBe(false)
    expect(holdsFixedValue(external, 'color', NEUTRAL_COLOR)).toBe(true)
  })

  it('accepts any value in a field the kind does not fix', () => {
    expect(holdsFixedValue(person, 'workingDays', [])).toBe(true)
    expect(holdsFixedValue(person, 'color', 'anything')).toBe(true)
  })
})
