import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { PRESET_COLORS } from '@capacitylens/shared/lib/color'
import type { AppData } from '@capacitylens/shared/types/entities'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  newAllocation,
  resetPlanningFixture,
  loginAsMember,
} from '#tests/helpers/planning/functional_helpers'
import { mutate, replyBody } from '#tests/helpers/planning/mutations'
import { signedInAs } from '#tests/helpers/authenticated_data_fixture'

test.group('planning request rule boundaries', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  const presetColor = PRESET_COLORS[0]!

  // Valid changes committed before a refusal, so it has rows, audits and a revision to leave alone.
  const renameActivity = () => [
    {
      operation: 'catalogue.update',
      entity: { entity: 'activities', id: 't-wires', changes: { name: 'Survey work' } },
    },
  ]
  const createPrivateClient = () => [
    {
      operation: 'catalogue.create',
      entity: {
        entity: 'clients',
        id: randomUUID(),
        fields: {
          name: 'Private client',
          color: presetColor,
          isPrivate: true,
          codeName: 'Nightwing',
        },
      },
    },
  ]
  const createAllocation = (data: AppData) => [
    { operation: 'allocation.create', allocation: newAllocation(data) },
  ]
  /** The row `createAllocation` made: the seed books nothing on that day. */
  const findCreatedAllocationId = (data: AppData) =>
    data.allocations.find((row) => row.startDate === '2026-11-02')!.id
  const buildTimeOff = (resourceId: string) => ({
    id: randomUUID(),
    resourceId,
    startDate: '2026-11-09',
    endDate: '2026-11-09',
    type: 'holiday',
  })
  const createTimeOff = () => [{ operation: 'timeOff.create', timeOff: buildTimeOff('r-alex') }]
  const createPersonWithTimeOff = () => {
    const id = randomUUID()
    return [
      {
        operation: 'resource.create',
        id,
        fields: {
          kind: 'person',
          name: 'Test resource',
          avatarUrl: null,
          jobTitle: 'Designer',
          disciplineId: null,
          employmentType: 'permanent',
          engagement: 'studio',
          workingHoursPerDay: 8,
          workingDays: [1, 2, 3, 4, 5],
          halfDays: [],
          projectId: null,
          color: presetColor,
          isFavourite: null,
          firstAvailableDate: null,
          lastAvailableDate: null,
        },
      },
      { operation: 'timeOff.create', timeOff: buildTimeOff(id) },
    ]
  }
  const createClosure = () => [
    {
      operation: 'closure.create',
      id: randomUUID(),
      fields: { name: 'Winter break', startDate: '2026-12-24', endDate: '2026-12-25' },
    },
  ]

  interface Refusal {
    /** What is refused, as the test report names it. */
    name: string
    /** The valid changes committed first; an activity is renamed when the rule needs none. */
    given?: (data: AppData) => object[]
    /** The refused change, built from the stored rows. */
    intent: (data: AppData) => object
    status: number
    code: 'E_VALIDATION_ERROR' | 'E_VALIDATION_REFUSAL'
    /** The message of each reported error, in order. */
    messages: string[]
  }

  const refusals: Refusal[] = [
    {
      name: 'a private client without a usable code name',
      intent: () => ({
        operation: 'catalogue.create',
        entity: {
          entity: 'clients',
          id: randomUUID(),
          fields: {
            name: 'Invalid private client',
            color: presetColor,
            isPrivate: true,
            codeName: '""',
          },
        },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['A private client or project requires a code name.'],
    },
    {
      name: 'a private project without a usable code name',
      given: createPrivateClient,
      intent: (data) => ({
        operation: 'catalogue.create',
        entity: {
          entity: 'projects',
          id: randomUUID(),
          fields: {
            name: 'Invalid private project',
            color: presetColor,
            clientId: data.clients.find((row) => row.codeName === 'Nightwing')!.id,
            isPrivate: true,
            codeName: '""',
          },
        },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['A private client or project requires a code name.'],
    },
    {
      name: 'a client colour outside the presets',
      intent: () => ({
        operation: 'catalogue.create',
        entity: {
          entity: 'clients',
          id: randomUUID(),
          fields: {
            name: 'Invalid colour',
            color: '#7cd9e4',
          },
        },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The color must be a preset color.'],
    },
    {
      name: "an activity moved away from its phase's project",
      intent: () => ({
        operation: 'catalogue.update',
        entity: { entity: 'activities', id: 't-wires', changes: { projectId: 'p-brand' } },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['Activity phase must belong to the activity’s project.'],
    },
    {
      name: 'a project activity without a project',
      intent: () => ({
        operation: 'catalogue.update',
        entity: { entity: 'activities', id: 't-wires', changes: { projectId: null } },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['A project-specific activity must be assigned to a project.'],
    },
    {
      name: 'an internal activity with a project',
      intent: () => ({
        operation: 'catalogue.create',
        entity: {
          entity: 'activities',
          id: randomUUID(),
          fields: {
            name: 'Internal project activity',
            kind: 'internal',
            projectId: 'p-brand',
            phaseId: null,
          },
        },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['An internal or all-projects activity cannot belong to a project.'],
    },
    {
      name: 'a person without working days',
      intent: () => ({ operation: 'resource.update', id: 'r-alex', changes: { workingDays: [] } }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The workingDays field must have at least 1 items'],
    },
    {
      name: 'a half day outside the working days',
      intent: () => ({
        operation: 'resource.update',
        id: 'r-alex',
        changes: { workingDays: [1, 2], halfDays: [3] },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['Half days must be included in working days.'],
    },
    {
      name: 'a repeated half day',
      intent: () => ({ operation: 'resource.update', id: 'r-alex', changes: { halfDays: [1, 1] } }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['Weekdays must be distinct values from 0 to 6.'],
    },
    {
      name: 'zero working hours',
      intent: () => ({
        operation: 'resource.update',
        id: 'r-alex',
        changes: { workingHoursPerDay: 0 },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['Working hours must be greater than zero.'],
    },
    {
      name: 'a supplementary placeholder',
      intent: () => ({
        operation: 'resource.update',
        id: 'r-ph-designer',
        changes: { engagement: 'supplementary' },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['engagement must be studio for a placeholder.'],
    },
    {
      name: 'a placeholder with its own working days',
      intent: () => ({
        operation: 'resource.update',
        id: 'r-ph-designer',
        changes: { workingDays: [0, 6], halfDays: [6] },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ["workingDays must match this resource kind's defaults."],
    },
    {
      name: 'a change of resource kind to placeholder',
      intent: () => ({
        operation: 'resource.update',
        id: 'r-alex',
        changes: { kind: 'placeholder' },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['At least one writable field is required.'],
    },
    {
      name: 'a change of resource kind to external with a loaded allocation',
      intent: (data) => ({
        operation: 'resource.update',
        id: data.resources.find(
          (resource) =>
            resource.kind === 'person' &&
            data.allocations.some(
              (row) => row.resourceId === resource.id && row.hoursPerDay !== 0
            ) &&
            !data.timeOff.some((row) => row.resourceId === resource.id)
        )!.id,
        changes: { kind: 'external' },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['At least one writable field is required.'],
    },
    {
      name: 'a change of resource kind to external with time off',
      given: createPersonWithTimeOff,
      intent: (data) => ({
        operation: 'resource.update',
        id: data.resources.find(
          (resource) =>
            resource.kind === 'person' &&
            data.timeOff.some((row) => row.resourceId === resource.id) &&
            !data.allocations.some((row) => row.resourceId === resource.id)
        )!.id,
        changes: { kind: 'external' },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['At least one writable field is required.'],
    },
    {
      name: 'a new allocation over 24 hours a day',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), hoursPerDay: 25 },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The hoursPerDay field must not be greater than 24'],
    },
    {
      name: 'a new allocation that ends before it starts',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), startDate: '2026-11-06', endDate: '2026-11-02' },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The end date must be on or after the start date.'],
    },
    {
      name: 'a new allocation with blank dates',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), startDate: '', endDate: '' },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: [
        'The startDate field must be a datetime value',
        'The endDate field must be a datetime value',
      ],
    },
    {
      name: 'a new allocation under a taken id',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), id: findCreatedAllocationId(data) },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['The record already exists.'],
    },
    {
      name: 'a loaded allocation for an external party',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), resourceId: 'r-ext-northstar' },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['An external party’s allocation can’t carry hours.'],
    },
    {
      name: 'a new allocation for an unknown resource',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), resourceId: randomUUID() },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['Allocation must reference an existing resource and activity in this company.'],
    },
    {
      name: 'a new allocation for an unknown activity',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), activityId: randomUUID() },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['Allocation must reference an existing resource and activity in this company.'],
    },
    {
      name: 'a placeholder allocated outside its own project',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.create',
        allocation: { ...newAllocation(data), resourceId: 'r-ph-designer', activityId: 't-brand' },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['A placeholder can only be assigned to activities from its bound project.'],
    },
    {
      name: 'an allocation edit over 24 hours a day',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.update',
        id: findCreatedAllocationId(data),
        changes: { hoursPerDay: 99 },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The hoursPerDay field must not be greater than 24'],
    },
    {
      name: 'an allocation edit that ends before it starts',
      given: createAllocation,
      intent: (data) => ({
        operation: 'allocation.update',
        id: findCreatedAllocationId(data),
        changes: { endDate: '2026-11-01' },
      }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['End date cannot be before the start date.'],
    },
    {
      name: 'time off that ends before it starts',
      given: createTimeOff,
      intent: () => ({
        operation: 'timeOff.create',
        timeOff: { ...buildTimeOff('r-alex'), startDate: '2026-11-06', endDate: '2026-11-02' },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The end date must be on or after the start date.'],
    },
    {
      name: 'time off for an external party',
      given: createTimeOff,
      intent: () => ({ operation: 'timeOff.create', timeOff: buildTimeOff('r-ext-northstar') }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['Time off can’t be recorded for an external party.'],
    },
    {
      name: 'time off for an unknown resource',
      given: createTimeOff,
      intent: () => ({ operation: 'timeOff.create', timeOff: buildTimeOff('missing-resource') }),
      status: 422,
      code: 'E_VALIDATION_REFUSAL',
      messages: ['Time off must reference an existing resource in this company.'],
    },
    {
      name: 'a company week without working days',
      intent: () => ({ operation: 'settings.update', changes: { workingDays: [] } }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['Working days must contain a working day.'],
    },
    {
      name: 'a company week with an unknown weekday',
      intent: () => ({ operation: 'settings.update', changes: { workingDays: [1, 9] } }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['Weekdays must be distinct values from 0 to 6.'],
    },
    {
      name: 'a company colour outside the presets',
      intent: () => ({ operation: 'settings.update', changes: { color: '#7cd9e4' } }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['The color must be a preset color.'],
    },
    {
      name: 'a blank closure name',
      given: createClosure,
      intent: (data) => ({
        operation: 'closure.update',
        id: data.closures[0]!.id,
        changes: {
          name: '  ',
        },
      }),
      status: 422,
      code: 'E_VALIDATION_ERROR',
      messages: ['Text is required.'],
    },
  ]

  for (const { name, given = renameActivity, intent, status, code, messages } of refusals) {
    test(`refuses ${name}`, async ({ client, assert, cleanup }) => {
      configureAuth(cleanup)
      const { cookie } = await loginAsMember()
      const changes = given(await readState(companyId, true))
      for (const [index, change] of changes.entries()) {
        const committed = await mutate(client, cookie, change)
        committed.assertStatus(200)
        assert.equal(replyBody(committed).revision, index + 1)
      }
      const before = await readState(companyId, true)
      const auditsBefore = await db.from('audit_entries').where('company_id', companyId)
      const mutationsBefore = await db.from('planning_mutations').where('company_id', companyId)

      const refused = await mutate(client, cookie, intent(before))

      refused.assertStatus(status)
      assert.deepEqual(
        refused.body().errors.map((error: { code: string; message: string }) => ({
          code: error.code,
          message: error.message,
        })),
        messages.map((message) => ({ code, message }))
      )
      assert.deepEqual(await readState(companyId, true), before)
      assert.deepEqual(await db.from('audit_entries').where('company_id', companyId), auditsBefore)
      assert.deepEqual(
        await db.from('planning_mutations').where('company_id', companyId),
        mutationsBefore
      )
      const snapshot = await signedInAs(
        client.visit('api.planning.show', { companyId }),
        cookie
      ).send()
      assert.equal(replyBody(snapshot).revision, changes.length)
    })
  }

  test('accepts private clients and projects with a code name and trims a padded preset colour', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const clientId = randomUUID()
    const requests = [
      {
        entity: 'clients',
        id: clientId,
        fields: {
          name: 'Private client',
          color: presetColor,
          isPrivate: true,
          codeName: 'Nightwing',
        },
      },
      {
        entity: 'projects',
        id: randomUUID(),
        fields: {
          name: 'Private project',
          color: presetColor,
          clientId,
          isPrivate: true,
          codeName: 'Bluebird',
        },
      },
      {
        entity: 'clients',
        id: randomUUID(),
        fields: { name: 'Padded preset', color: '  #E02727  ' },
      },
    ]
    for (const [index, entity] of requests.entries()) {
      const created = await mutate(client, cookie, { operation: 'catalogue.create', entity })
      created.assertStatus(200)
      assert.equal(replyBody(created).revision, index + 1)
    }
    const after = await readState(companyId, true)
    assert.equal(after.clients.find((row) => row.name === 'Padded preset')?.color, '#E02727')
  })

  test('a resource edit advances its stored timestamp', async ({ client, assert, cleanup }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const priorUpdatedAt = '2098-01-01T00:00:00.000Z'
    await db
      .from('resources')
      .where({ id: 'r-alex', company_id: companyId })
      .update({ updated_at: priorUpdatedAt })
    const updated = await mutate(client, cookie, {
      operation: 'resource.update',
      id: 'r-alex',
      changes: { jobTitle: 'Lead' },
    })
    updated.assertStatus(200)
    assert.equal(replyBody(updated).revision, 1)
    const after = await readState(companyId, true)
    const person = after.resources.find((row) => row.id === 'r-alex')!
    assert.isAbove(Date.parse(person.updatedAt), Date.parse(priorUpdatedAt))
  })

  test('ignores a display name sent on a write', async ({ client, assert, cleanup }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const initial = await readState(companyId, true)
    const color = initial.clients.find((row) => row.companyId === companyId)!.color
    const id = randomUUID()
    const created = await mutate(client, cookie, {
      operation: 'catalogue.create',
      entity: {
        entity: 'clients',
        id,
        fields: { name: 'Daily Planet', color, displayName: 'Injected' },
      },
    })
    created.assertStatus(200)
    const read = await signedInAs(client.visit('api.planning.show', { companyId }), cookie).send()
    read.assertStatus(200)
    const row = (
      read.body().data as { data: { clients: Array<{ id: string; displayName?: string }> } }
    ).data.clients.find((candidate) => candidate.id === id)
    assert.equal(row?.displayName, 'Daily Planet')
    assert.notInclude(read.text(), 'Injected')
    const after = await readState(companyId, true)
    const stored = after.clients.find((candidate) => candidate.id === id)
    assert.notProperty(stored!, 'displayName')
  })
})
