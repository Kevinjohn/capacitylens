import { test } from '@japa/runner'
import { errors } from '@vinejs/vine'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import { MAX_NAME_LENGTH } from '@capacitylens/shared/lib/strings'
import { validateMutation } from '#tests/helpers/unit/planning_operations'

// Each sentence a planning request reports for one entity field's value. The request schemas take
// every field from the shared field table; these are the request's own words for its rules, which
// differ from the merged-row check's sentences pinned in `planning_row_rules.spec.ts`.

const id = '86ca2a77-a2e8-4a13-bfa5-7c01f13fd4f5'

test.group('planning request field rules', () => {
  const catalogue = (entity: string, changes: object) => ({
    operation: 'catalogue.update',
    entity: { entity, id, changes },
  })

  const cases: Array<[string, object, string[]]> = [
    [
      'a name with a control character',
      catalogue('clients', { name: 'Wayne\u0007' }),
      ['Text contains unsupported characters.'],
    ],
    ['a blank name', catalogue('clients', { name: '   ' }), ['Text is required.']],
    [
      'a name over the length limit',
      catalogue('projects', { name: 'a'.repeat(MAX_NAME_LENGTH + 1) }),
      ['Text is too long.'],
    ],
    [
      'a blank closure name',
      { operation: 'closure.update', id, changes: { name: '' } },
      ['Text is required.'],
    ],
    [
      'a colour that is not a preset',
      catalogue('clients', { color: '#123456' }),
      ['The color must be a preset color.'],
    ],
    [
      'the neutral colour outside a resource',
      catalogue('projects', { color: NEUTRAL_COLOR }),
      ['The color must be a preset color.'],
    ],
    ['a cleared discipline colour', catalogue('disciplines', { color: null }), []],
    [
      'a fractional sort order',
      catalogue('disciplines', { sortOrder: 1.5 }),
      ['Sort order must be a safe integer.'],
    ],
    [
      'a private flag that is not a boolean',
      catalogue('clients', { isPrivate: 'yes' }),
      ['The value must be a boolean'],
    ],
    [
      'an unknown activity kind',
      catalogue('activities', { kind: 'side-quest' }),
      ['The selected kind is invalid'],
    ],
    [
      'a project id with a slash',
      catalogue('activities', { projectId: 'a/b' }),
      ['The projectId field format is invalid'],
    ],
    ['a cleared activity project', catalogue('activities', { projectId: null }), []],
    [
      'an impossible calendar date',
      { operation: 'allocation.update', id, changes: { startDate: '2026-02-30' } },
      ['The startDate field must be a datetime value'],
    ],
    [
      'hours over a full day',
      { operation: 'allocation.update', id, changes: { hoursPerDay: 25 } },
      ['The hoursPerDay field must not be greater than 24'],
    ],
    [
      'negative hours',
      { operation: 'allocation.update', id, changes: { hoursPerDay: -1 } },
      ['The hoursPerDay field must be at least 0'],
    ],
    [
      'hours as text',
      { operation: 'allocation.update', id, changes: { hoursPerDay: '8' } },
      ['The hoursPerDay field must be a number'],
    ],
    [
      'a multiline task',
      { operation: 'allocation.update', id, changes: { task: 'one\ntwo' } },
      ['Text contains unsupported characters.'],
    ],
    ['a multiline note', { operation: 'allocation.update', id, changes: { note: 'one\ntwo' } }, []],
    [
      'an unknown time-off type',
      { operation: 'timeOff.update', id, changes: { type: 'sabbatical' } },
      ['The selected type is invalid'],
    ],
    [
      'no working hours',
      { operation: 'resource.update', id, changes: { workingHoursPerDay: 0 } },
      ['Working hours must be greater than zero.'],
    ],
    [
      'working hours over a full day',
      { operation: 'resource.update', id, changes: { workingHoursPerDay: 25 } },
      ['The workingHoursPerDay field must not be greater than 24'],
    ],
    [
      'an avatar that is not HTTPS',
      { operation: 'resource.update', id, changes: { avatarUrl: 'http://example.com/a.png' } },
      ['Avatar URL must be HTTPS without embedded credentials.'],
    ],
    [
      'repeated half days',
      { operation: 'resource.update', id, changes: { halfDays: [1, 1] } },
      ['Weekdays must be distinct values from 0 to 6.'],
    ],
    [
      'an emptied resource week',
      { operation: 'resource.update', id, changes: { workingDays: [] } },
      ['The workingDays field must have at least 1 items'],
    ],
    [
      'the neutral colour on a resource',
      { operation: 'resource.update', id, changes: { color: NEUTRAL_COLOR } },
      [],
    ],
    ['a cleared resource name', { operation: 'resource.update', id, changes: { name: null } }, []],
    ['a blank resource name', { operation: 'resource.update', id, changes: { name: ' ' } }, []],
    [
      'an unknown employment type',
      { operation: 'resource.update', id, changes: { employmentType: 'volunteer' } },
      ['The selected employmentType is invalid'],
    ],
    [
      'an availability date that is not a date',
      { operation: 'resource.update', id, changes: { firstAvailableDate: 'soon' } },
      ['The firstAvailableDate field must be a datetime value'],
    ],
    [
      'an unsupported time zone',
      { operation: 'settings.update', changes: { timezone: 'Mars/Olympus_Mons' } },
      ['The timezone must be supported.'],
    ],
    ['a cleared time zone', { operation: 'settings.update', changes: { timezone: null } }, []],
    [
      'a week starting on Tuesday',
      { operation: 'settings.update', changes: { weekStartsOn: 2 } },
      ['The selected weekStartsOn is invalid'],
    ],
    [
      'a company week without a working day',
      { operation: 'settings.update', changes: { workingDays: [] } },
      ['Working days must contain a working day.'],
    ],
    [
      'an unknown date style',
      { operation: 'settings.update', changes: { dateStyle: 'roman' } },
      ['The selected dateStyle is invalid'],
    ],
    [
      'a supported company name',
      { operation: 'settings.update', changes: { name: 'Wayne Group' } },
      [],
    ],
    [
      'a blank company name',
      { operation: 'settings.update', changes: { name: '   ' } },
      ['Text is required.'],
    ],
    [
      'a company name with a control character',
      { operation: 'settings.update', changes: { name: 'Wayne\u0007' } },
      ['Text contains unsupported characters.'],
    ],
    [
      'a company name over the length limit',
      { operation: 'settings.update', changes: { name: 'a'.repeat(MAX_NAME_LENGTH + 1) } },
      ['Text is too long.'],
    ],
  ]

  for (const [name, intent, expected] of cases) {
    const outcome = expected.length === 0 ? 'accepts' : 'refuses'
    test(`the request ${outcome} ${name}`, async ({ assert }) => {
      let messages: string[] = []
      try {
        await validateMutation({
          mutationId: '782b6098-3560-4d96-a2b6-5c8b271c57b3',
          baseRevision: 0,
          intent,
        })
      } catch (error) {
        assert.instanceOf(error, errors.E_VALIDATION_ERROR)
        messages = (error as { messages: Array<{ message: string }> }).messages.map(
          (entry) => entry.message
        )
      }
      assert.deepEqual(messages, expected)
    })
  }
})
