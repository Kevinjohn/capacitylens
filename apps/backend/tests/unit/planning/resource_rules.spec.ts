import { test } from '@japa/runner'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import { parseResourceAvatarUrl } from '#services/planning/rules/resource_avatar_url'
import {
  getResourceKindRule,
  holdsFixedValue,
  isResourceKind,
  listFixedFields,
  type ResourceKindRule,
} from '#services/planning/rules/resource_kind'
import {
  areHalfDaysWithinWorkingDays,
  isSameWeekdays,
} from '#services/planning/rules/resource_working_pattern'

test.group('parseResourceAvatarUrl', () => {
  test('normalises a valid absolute HTTPS URL', ({ assert }) => {
    assert.equal(
      parseResourceAvatarUrl('  https://images.example/avatar.png  '),
      'https://images.example/avatar.png'
    )
  })

  for (const value of [
    'http://images.example/avatar.png',
    'https://user:secret@images.example/avatar.png',
    'not a url',
  ]) {
    test(`rejects ${value}`, ({ assert }) => {
      assert.isNull(parseResourceAvatarUrl(value))
    })
  }

  test('treats whitespace as absent and enforces the serialised length limit', ({ assert }) => {
    assert.isUndefined(parseResourceAvatarUrl('   '))
    assert.isUndefined(parseResourceAvatarUrl(null))
    assert.isNull(parseResourceAvatarUrl(42))
    assert.isNull(parseResourceAvatarUrl(`https://example.com/${'a'.repeat(2048)}`))
  })
})

test.group('getResourceKindRule', () => {
  test('lets a person choose their capacity and keeps them off projects', ({ assert }) => {
    assert.deepEqual(getResourceKindRule('person'), {
      requiresName: true,
      fixed: {},
      unused: ['projectId'],
    })
  })

  test('fixes a placeholder to the default week at the studio, with no name required', ({
    assert,
  }) => {
    assert.deepEqual(getResourceKindRule('placeholder'), {
      requiresName: false,
      fixed: { workingDays: [1, 2, 3, 4, 5], halfDays: [], engagement: 'studio' },
      unused: ['firstAvailableDate', 'lastAvailableDate', 'avatarUrl', 'isFavourite'],
    })
  })

  test('fixes every capacity field of an external resource and leaves its links empty', ({
    assert,
  }) => {
    const rule = getResourceKindRule('external') as ResourceKindRule
    assert.deepEqual(rule, {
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
    assert.deepEqual(listFixedFields(rule), [
      'workingDays',
      'halfDays',
      'employmentType',
      'engagement',
      'workingHoursPerDay',
      'color',
    ])
  })

  test('has no rule for a value that is not a resource kind', ({ assert }) => {
    assert.isUndefined(getResourceKindRule('robot'))
    assert.isFalse(isResourceKind('robot'))
    assert.isTrue(isResourceKind('external'))
  })

  test('gives every caller its own weekday arrays', ({ assert }) => {
    const first = getResourceKindRule('placeholder') as ResourceKindRule
    first.fixed.workingDays?.push(6)
    assert.deepEqual(
      (getResourceKindRule('placeholder') as ResourceKindRule).fixed.workingDays,
      [1, 2, 3, 4, 5]
    )
  })
})

test.group('holdsFixedValue', () => {
  const external = getResourceKindRule('external') as ResourceKindRule
  const person = getResourceKindRule('person') as ResourceKindRule

  test('compares weekday lists in order and other values exactly', ({ assert }) => {
    assert.isTrue(holdsFixedValue(external, 'workingDays', [1, 2, 3, 4, 5]))
    assert.isFalse(holdsFixedValue(external, 'workingDays', [5, 4, 3, 2, 1]))
    assert.isTrue(holdsFixedValue(external, 'workingHoursPerDay', 8))
    assert.isFalse(holdsFixedValue(external, 'workingHoursPerDay', '8'))
    assert.isTrue(holdsFixedValue(external, 'color', NEUTRAL_COLOR))
  })

  test('accepts any value in a field the kind does not fix', ({ assert }) => {
    assert.isTrue(holdsFixedValue(person, 'workingDays', []))
    assert.isTrue(holdsFixedValue(person, 'color', 'anything'))
  })
})

test.group('resource working pattern', () => {
  test('accepts half days that are working days, including none', ({ assert }) => {
    assert.isTrue(areHalfDaysWithinWorkingDays([1, 2, 3], [2]))
    assert.isTrue(areHalfDaysWithinWorkingDays([1, 2, 3], []))
  })

  test('refuses a half day outside the working week', ({ assert }) => {
    assert.isFalse(areHalfDaysWithinWorkingDays([1, 2, 3], [5]))
  })

  test('compares weekday lists in order', ({ assert }) => {
    assert.isTrue(isSameWeekdays([1, 2], [1, 2]))
    assert.isFalse(isSameWeekdays([2, 1], [1, 2]))
    assert.isFalse(isSameWeekdays([1], [1, 2]))
    assert.isFalse(isSameWeekdays('1,2', [1, 2]))
  })
})
