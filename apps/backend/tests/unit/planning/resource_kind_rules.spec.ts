import { test } from '@japa/runner'
import { errors } from '@vinejs/vine'
import {
  buildExternalCapacityDefaults,
  buildPlaceholderCapacityDefaults,
  type Resource,
} from '@capacitylens/shared/types/entities'
import { NEUTRAL_COLOR, PRESET_COLORS } from '@capacitylens/shared/lib/color'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState, resetState } from '#tests/helpers/state_fixture'
import { executeInStudio, validateMutation } from '#tests/helpers/unit/planning_operations'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'

// Each sentence a resource kind's rule reports, pinned per entry point: the planning request and
// the merged-row write word the same rule differently. The company import's sentences are pinned in
// the shared `companyExportFailures.test.ts`.

const swatch = PRESET_COLORS[0]!
const person = {
  kind: 'person',
  name: 'Diana Prince',
  jobTitle: 'Designer',
  avatarUrl: null,
  disciplineId: null,
  employmentType: 'permanent',
  engagement: 'studio',
  workingHoursPerDay: 8,
  workingDays: [1, 2, 3, 4, 5],
  halfDays: [],
  projectId: null,
  color: swatch,
  isFavourite: null,
  firstAvailableDate: null,
  lastAvailableDate: null,
}
const placeholder = {
  ...person,
  kind: 'placeholder',
  name: null,
  ...buildPlaceholderCapacityDefaults(),
}
const external = {
  ...person,
  kind: 'external',
  name: 'Wayne Partners',
  ...buildExternalCapacityDefaults(),
  color: NEUTRAL_COLOR,
}

const requestCases: Array<[string, Record<string, unknown>, string[]]> = [
  ['a valid person', person, []],
  ['a valid placeholder', placeholder, []],
  ['a valid external resource', external, []],
  [
    'a person without a working day',
    { ...person, workingDays: [] },
    ['A person must have at least one working day.'],
  ],
  [
    'a nameless person',
    { ...person, name: null },
    ['A person or external resource name is required.'],
  ],
  [
    'a nameless external resource',
    { ...external, name: '   ' },
    ['A person or external resource name is required.'],
  ],
  [
    'a reversed availability pair',
    { ...person, firstAvailableDate: '2026-10-09', lastAvailableDate: '2026-10-01' },
    ['First available date cannot follow last available date.'],
  ],
  [
    'an external resource with a colour',
    { ...external, color: swatch },
    ['External resources must use the neutral color.'],
  ],
  [
    'a placeholder with its own working days',
    { ...placeholder, workingDays: [1, 2] },
    ['workingDays must match the resource kind defaults.'],
  ],
  [
    'an external resource with half days',
    { ...external, halfDays: [1] },
    ['halfDays must match the resource kind defaults.'],
  ],
  [
    'an external resource with its own capacity',
    { ...external, employmentType: 'contractor', workingHoursPerDay: 4 },
    ['External capacity fields must match defaults.'],
  ],
  [
    'a supplementary placeholder',
    { ...placeholder, engagement: 'supplementary' },
    ['Placeholder engagement must match defaults.'],
  ],
  [
    'a half day outside the working week',
    { ...person, workingDays: [1, 2], halfDays: [3] },
    ['Half days must be included in working days.'],
  ],
  [
    'an external resource breaking every fixed value',
    {
      ...external,
      name: null,
      color: swatch,
      workingDays: [1],
      halfDays: [2],
      engagement: 'supplementary',
    },
    [
      'A person or external resource name is required.',
      'External resources must use the neutral color.',
      'workingDays must match the resource kind defaults.',
      'halfDays must match the resource kind defaults.',
      'External capacity fields must match defaults.',
      'Half days must be included in working days.',
    ],
  ],
]

test.group('resource kind rules in the planning request', () => {
  for (const [name, fields, expected] of requestCases) {
    const outcome = expected.length === 0 ? 'accepts' : 'refuses'
    test(`the request ${outcome} ${name}`, async ({ assert }) => {
      let messages: string[] = []
      try {
        await validateMutation({
          mutationId: '782b6098-3560-4d96-a2b6-5c8b271c57b3',
          baseRevision: 0,
          intent: {
            operation: 'resource.create',
            id: '86ca2a77-a2e8-4a13-bfa5-7c01f13fd4f5',
            fields,
          },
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

const writeCases: Array<[string, Resource['kind'], Record<string, unknown>, string]> = [
  ['a nameless person', 'person', { name: null }, 'A person or external company name is required.'],
  [
    'a nameless external resource',
    'external',
    { name: null },
    'A person or external company name is required.',
  ],
  [
    'a person bound to a project',
    'person',
    { projectId: 'a-project' },
    'projectId is only used by placeholders.',
  ],
  [
    'a half day outside a person’s working week',
    'person',
    { workingDays: [1, 2], halfDays: [3] },
    'halfDays must be included in workingDays.',
  ],
  [
    'a placeholder with its own working days',
    'placeholder',
    { workingDays: [1, 2] },
    "workingDays must match this resource kind's defaults.",
  ],
  [
    'an external resource with half days',
    'external',
    { halfDays: [1] },
    "halfDays must match this resource kind's defaults.",
  ],
  [
    'a supplementary placeholder',
    'placeholder',
    { engagement: 'supplementary' },
    'engagement must be studio for a placeholder.',
  ],
  [
    'a contracted external resource',
    'external',
    { employmentType: 'contractor' },
    "employmentType must match an external resource's defaults.",
  ],
  [
    'a supplementary external resource',
    'external',
    { engagement: 'supplementary' },
    "engagement must match an external resource's defaults.",
  ],
  [
    'external working hours',
    'external',
    { workingHoursPerDay: 4 },
    "workingHoursPerDay must match an external resource's defaults.",
  ],
  [
    'an external resource with a colour',
    'external',
    { color: swatch },
    'color must be the external resource colour.',
  ],
  [
    'an external discipline',
    'external',
    { disciplineId: 'a-discipline' },
    'disciplineId is not used by external resources.',
  ],
  [
    'an external resource bound to a project',
    'external',
    { projectId: 'a-project' },
    'projectId is not used by external resources.',
  ],
  [
    'placeholder availability',
    'placeholder',
    { firstAvailableDate: '2026-10-09' },
    'firstAvailableDate is only used by people.',
  ],
  [
    'external availability',
    'external',
    { lastAvailableDate: '2026-10-09' },
    'lastAvailableDate is only used by people.',
  ],
  [
    'a placeholder favourite',
    'placeholder',
    { isFavourite: true },
    'isFavourite is not used by placeholders.',
  ],
  [
    'a placeholder avatar',
    'placeholder',
    { avatarUrl: 'https://example.com/avatar.png' },
    'Only a person can have an avatar URL.',
  ],
  [
    'an external resource breaking several rules, naming the first',
    'external',
    { halfDays: [1], color: swatch, avatarUrl: 'https://example.com/avatar.png' },
    "halfDays must match this resource kind's defaults.",
  ],
]

test.group('resource kind rules in the merged-row write', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => resetState('single'))

  for (const [name, kind, changes, expected] of writeCases) {
    test(`the merged-row write refuses ${name}`, async ({ assert }) => {
      const before = await readState('a-studio', true)
      const resource = before.resources.find((row) => row.kind === kind && !row.archivedAt)!
      let refusal: unknown
      try {
        await executeInStudio({ operation: 'resource.update', id: resource.id, changes } as never)
      } catch (error) {
        refusal = error
      }
      assert.instanceOf(refusal, ValidationRefusalException)
      assert.equal((refusal as ValidationRefusalException).message, expected)
    })
  }
})
