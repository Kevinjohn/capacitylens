import { describe, expect, it, vi } from 'vitest'
import { MAX_NAME_LENGTH, MAX_NOTE_LENGTH } from '@capacitylens/shared/lib/strings'
import type { Allocation } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { resolveDomainErrorMessage } from '@/lib/errorMessage'
import {
  makeActivity,
  makeAllocation,
  makeClosure,
  makeResource,
  makeTimeOff,
} from '@/test/fixtures'
import { createAllocationIntents } from './allocationSubmit'

type IntentInput = Parameters<typeof createAllocationIntents>[0]
type IntentContext = IntentInput['context']
type FlatIntentInput = IntentInput['target'] & IntentInput['schedule'] & IntentContext

function created<T>(value: T) {
  return { kind: 'created' as const, value }
}

// A Monday-to-Tuesday hourly creation for a person working Monday to Friday. Every test changes
// only the fields it needs from this valid baseline and asserts which store action ran.
function validInput(overrides: Partial<FlatIntentInput> = {}): IntentInput {
  const input: FlatIntentInput = {
    data: { closures: [], timeOff: [] },
    create: { resourceId: 'r1', startDate: '2027-01-04', endDate: '2027-01-05' },
    editing: undefined,
    mode: 'hourly',
    resourceId: 'r1',
    activityId: 't1',
    selectedResource: makeResource(),
    selectedActivity: makeActivity(),
    selectedEffectiveProjectId: 'p1',
    attributedProjectId: undefined,
    selectedEffectiveWeek: { kind: 'days', days: [1, 2, 3, 4, 5] },
    startDate: '2027-01-04',
    endDate: '2027-01-05',
    effEndDate: '2027-01-05',
    hoursPerDay: 4,
    effHoursPerDay: 4,
    daysOver: 2,
    initialDaysOver: 2,
    daysOfWork: 2,
    ignoreWorkingDays: false,
    status: 'confirmed',
    note: '',
    noteEdited: false,
    task: '',
    repeat: 'none',
    repeatUntil: '',
    repeatToday: '2027-01-01',
    repeatUntilMaximum: '2027-12-31',
    isBlocks: false,
    dateStyle: 'day-month',
    isDays: false,
    isExternal: false,
    usesTypedDateRange: true,
    typedDateSpanTooLong: false,
    validDaysOver: true,
    spanFitsDateDomain: true,
    spanLimitedByDateDomain: false,
    maximumDaysOver: 30,
    addAllocation: vi.fn<IntentContext['addAllocation']>(() =>
      Promise.resolve(created(makeAllocation()))
    ),
    addRepeatedAllocation: vi.fn<IntentContext['addRepeatedAllocation']>(() =>
      Promise.resolve(created([makeAllocation()]))
    ),
    duplicateAllocation: vi.fn<IntentContext['duplicateAllocation']>(() =>
      Promise.resolve(created(makeAllocation()))
    ),
    updateAllocation: vi.fn<IntentContext['updateAllocation']>(() => Promise.resolve({})),
    deleteAllocation: vi.fn<IntentContext['deleteAllocation']>(() => Promise.resolve()),
    deleteAllocationSeriesFrom: vi.fn<IntentContext['deleteAllocationSeriesFrom']>(() =>
      Promise.resolve()
    ),
    setNotice: vi.fn(),
    fail: vi.fn(),
    canEdit: true,
    isCurrentDraft: () => true,
    onClose: vi.fn(),
    setConfirmDelete: vi.fn(),
    today: '2027-01-01',
    setConfirmPastEndDate: vi.fn(),
    writing: { current: false },
    setPending: vi.fn(),
    ...overrides,
  }
  // The flat baseline carries every target, schedule and context field the intents read.
  return { target: input, schedule: input, context: input }
}

// An edit of the stored row the baseline describes.
function editInput(overrides: Partial<FlatIntentInput> = {}): IntentInput {
  const editing: Allocation = makeAllocation({
    id: 'a9',
    resourceId: 'r1',
    activityId: 't1',
    startDate: '2027-01-04',
    endDate: '2027-01-05',
    hoursPerDay: 4,
  })
  return validInput({ create: undefined, editing, ...overrides })
}

// Intents are fire-and-forget; let every awaited write settle before asserting.
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

async function submit(input: IntentInput) {
  createAllocationIntents(input).submit()
  await settle()
}

// Submits a creation and returns the draft it wrote, or null when nothing was written.
async function submitDraft(input: IntentInput) {
  await submit(input)
  return vi.mocked(input.context.addAllocation).mock.calls[0]?.[0] ?? null
}

function expectFailed(input: IntentInput, field: string | null, message: string) {
  expect(input.context.fail).toHaveBeenCalledExactlyOnceWith(field, message)
}

function expectNothingWritten(input: IntentInput) {
  expect(input.context.addAllocation).not.toHaveBeenCalled()
  expect(input.context.addRepeatedAllocation).not.toHaveBeenCalled()
  expect(input.context.updateAllocation).not.toHaveBeenCalled()
  expect(input.context.duplicateAllocation).not.toHaveBeenCalled()
  expect(input.context.onClose).not.toHaveBeenCalled()
}

const blocks = { isBlocks: true, usesTypedDateRange: false } as const
const placeholder = makeResource({ kind: 'placeholder', projectId: 'p2' })

describe('createAllocationIntents submit', () => {
  it('creates the validated draft and closes the dialog', async () => {
    const input = validInput()
    await submit(input)
    expect(input.context.addAllocation).toHaveBeenCalledExactlyOnceWith({
      resourceId: 'r1',
      activityId: 't1',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      hoursPerDay: 4,
      status: 'confirmed',
      task: null,
      ignoreWorkingDays: false,
    })
    expect(input.context.onClose).toHaveBeenCalledOnce()
    expect(input.context.fail).not.toHaveBeenCalled()
    expect(input.context.writing.current).toBe(false)
  })

  it('keeps the dialog open when the create is blocked', async () => {
    const input = validInput({
      addAllocation: vi.fn<IntentContext['addAllocation']>(() =>
        Promise.resolve({ kind: 'blocked' })
      ),
    })
    await submit(input)
    expect(input.context.addAllocation).toHaveBeenCalledOnce()
    expect(input.context.onClose).not.toHaveBeenCalled()
  })

  it('does nothing when the viewer cannot edit', async () => {
    const input = validInput({ canEdit: false, resourceId: '' })
    await submit(input)
    expect(input.context.fail).not.toHaveBeenCalled()
    expectNothingWritten(input)
  })

  it('ignores a second intent while a write is in flight', async () => {
    const input = validInput({ writing: { current: true } })
    await submit(input)
    expectNothingWritten(input)
    expect(input.context.writing.current).toBe(true)
  })

  it('reports draft validation problems without writing', async () => {
    const input = validInput({ resourceId: '' })
    await submit(input)
    expectFailed(input, 'resource', m.form_allocation_err_choose_resource())
    expectNothingWritten(input)
  })

  it('refuses a stale edit only when the draft says it is no longer current', async () => {
    const stale = editInput({ isCurrentDraft: () => false })
    await submit(stale)
    expectFailed(stale, null, m.form_allocation_err_changed())
    expectNothingWritten(stale)

    const current = editInput({ isCurrentDraft: () => true })
    await submit(current)
    expect(current.context.updateAllocation).toHaveBeenCalledOnce()

    // A creation has no stored row to go stale against.
    const creation = validInput({ isCurrentDraft: () => false })
    await submit(creation)
    expect(creation.context.addAllocation).toHaveBeenCalledOnce()
  })

  it('updates an edit with its hours, attribution and closes', async () => {
    const input = editInput({ attributedProjectId: 'p1' })
    await submit(input)
    expect(input.context.updateAllocation).toHaveBeenCalledExactlyOnceWith('a9', {
      resourceId: 'r1',
      activityId: 't1',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      status: 'confirmed',
      task: null,
      projectId: 'p1',
      ignoreWorkingDays: false,
      hoursPerDay: 4,
    })
    expect(input.context.onClose).toHaveBeenCalledOnce()
  })

  it('clears a stored attribution when an edit chooses none', async () => {
    const input = editInput()
    await submit(input)
    const patch = vi.mocked(input.context.updateAllocation).mock.calls[0]?.[1]
    expect(patch).toBeDefined()
    expect(Object.keys(patch ?? {})).toContain('projectId')
    expect(patch?.projectId).toBeUndefined()
  })

  it('leaves stored hours alone when editing blocks, except for an external resource', async () => {
    const internal = editInput({ ...blocks, effEndDate: '2027-01-05' })
    await submit(internal)
    expect(vi.mocked(internal.context.updateAllocation).mock.calls[0]?.[1]).not.toHaveProperty(
      'hoursPerDay'
    )

    const external = editInput({ ...blocks, isExternal: true })
    await submit(external)
    expect(vi.mocked(external.context.updateAllocation).mock.calls[0]?.[1]).toHaveProperty(
      'hoursPerDay',
      4
    )
  })
})

describe('createAllocationIntents text fields', () => {
  it('trims the task, keeps a cleared task as null and omits an empty note', async () => {
    expect(await submitDraft(validInput({ task: '  Review  ' }))).toEqual(
      expect.objectContaining({ task: 'Review' })
    )
    const draft = await submitDraft(validInput())
    expect(draft).toHaveProperty('task', null)
    expect(draft).not.toHaveProperty('note')
  })

  it('attributes the project only when one is chosen', async () => {
    expect(await submitDraft(validInput())).not.toHaveProperty('projectId')
    expect(await submitDraft(validInput({ attributedProjectId: 'p1' }))).toHaveProperty(
      'projectId',
      'p1'
    )
  })

  it('always ignores weekends for an external resource', async () => {
    const external = validInput({ isExternal: true, hoursPerDay: 0, effHoursPerDay: 0 })
    expect(await submitDraft(external)).toHaveProperty('ignoreWorkingDays', true)
  })

  it('parses the task as a single-line name', async () => {
    const multiline = validInput({ task: 'Review\nagain' })
    await submit(multiline)
    expectFailed(multiline, 'task', m.validation_text_invalid())
    expectNothingWritten(multiline)

    const tooLong = validInput({ task: 'x'.repeat(MAX_NAME_LENGTH + 1) })
    await submit(tooLong)
    expectFailed(tooLong, 'task', m.validation_text_too_long())
    expectNothingWritten(tooLong)

    const longest = validInput({ task: 'x'.repeat(MAX_NAME_LENGTH) })
    expect(await submitDraft(longest)).not.toBeNull()
  })

  it('accepts a multiline note until the user edits it', async () => {
    expect(await submitDraft(validInput({ note: 'Bring\nthe deck' }))).toEqual(
      expect.objectContaining({ note: 'Bring\nthe deck' })
    )

    const edited = validInput({ note: 'Bring\nthe deck', noteEdited: true })
    await submit(edited)
    expectFailed(edited, 'note', m.validation_text_invalid())
    expectNothingWritten(edited)
  })

  it('limits the note to the note length, not the name length', async () => {
    const longNote = validInput({ note: 'x'.repeat(MAX_NAME_LENGTH + 1) })
    expect(await submitDraft(longNote)).not.toBeNull()

    const tooLong = validInput({ note: 'x'.repeat(MAX_NOTE_LENGTH + 1) })
    await submit(tooLong)
    expectFailed(tooLong, 'note', m.validation_text_too_long())
    expectNothingWritten(tooLong)
  })
})

describe('createAllocationIntents assignment', () => {
  it('reports a placeholder bound to another project on the activity', async () => {
    const input = validInput({ selectedResource: placeholder })
    await submit(input)
    expectFailed(input, 'activity', resolveDomainErrorMessage('E_PLACEHOLDER_PROJECT_MISMATCH'))
    expectNothingWritten(input)
  })

  it('skips the assignment rule until both resource and activity are resolved', async () => {
    const noActivity = validInput({ selectedResource: placeholder, selectedActivity: undefined })
    expect(await submitDraft(noActivity)).not.toBeNull()
    expect(noActivity.context.fail).not.toHaveBeenCalled()
  })

  it('accepts a placeholder bound to the selected project', async () => {
    const input = validInput({
      selectedResource: makeResource({ kind: 'placeholder', projectId: 'p1' }),
    })
    expect(await submitDraft(input)).not.toBeNull()
  })
})

describe('createAllocationIntents new placement', () => {
  it('rejects a new placement on a resource with no effective working days', async () => {
    const input = validInput({ selectedEffectiveWeek: { kind: 'none' } })
    await submit(input)
    expectFailed(input, 'resource', m.form_allocation_err_no_effective_working_days())
    expectNothingWritten(input)
  })

  it('skips the placement check when the resource or its week is unresolved', async () => {
    const noResource = validInput({
      selectedResource: undefined,
      selectedEffectiveWeek: { kind: 'none' },
    })
    await submit(noResource)
    expect(noResource.context.addAllocation).toHaveBeenCalledOnce()

    // A Saturday start would be refused if the check ran.
    const noWeek = validInput({
      selectedEffectiveWeek: undefined,
      startDate: '2027-01-09',
      endDate: '2027-01-09',
    })
    await submit(noWeek)
    expect(noWeek.context.addAllocation).toHaveBeenCalledOnce()
  })

  it('rejects a start on a non-working day', async () => {
    const input = validInput({ startDate: '2027-01-09', endDate: '2027-01-09' })
    await submit(input)
    expectFailed(input, 'startDate', m.form_allocation_err_start_non_working())
    expectNothingWritten(input)
  })

  it('rejects a start on time off or a closure', async () => {
    const timeOff = validInput({
      data: {
        closures: [],
        timeOff: [makeTimeOff({ startDate: '2027-01-04', endDate: '2027-01-04' })],
      },
    })
    await submit(timeOff)
    expectFailed(timeOff, 'startDate', m.form_allocation_err_start_time_off())
    expectNothingWritten(timeOff)

    const closure = validInput({
      data: {
        closures: [makeClosure({ startDate: '2027-01-04', endDate: '2027-01-04' })],
        timeOff: [],
      },
    })
    await submit(closure)
    expectFailed(closure, 'startDate', m.form_allocation_err_start_time_off())
  })

  it('checks an edit only when it moves the allocation to another resource', async () => {
    const sameResource = editInput({ selectedEffectiveWeek: { kind: 'none' } })
    await submit(sameResource)
    expect(sameResource.context.updateAllocation).toHaveBeenCalledOnce()

    const moved = editInput({
      resourceId: 'r2',
      selectedResource: makeResource({ id: 'r2' }),
      selectedEffectiveWeek: { kind: 'none' },
    })
    await submit(moved)
    expectFailed(moved, 'resource', m.form_allocation_err_no_effective_working_days())
    expectNothingWritten(moved)
  })
})

describe('createAllocationIntents repeats', () => {
  const weekly = { repeat: 'weekly', repeatUntil: '2027-01-25' } as const

  it('sends the first occurrence and the pattern in one group write and closes', async () => {
    const input = validInput(weekly)
    await submit(input)
    expect(input.context.addAllocation).not.toHaveBeenCalled()
    expect(input.context.addRepeatedAllocation).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ startDate: '2027-01-04' }),
      { pattern: { kind: 'weeks', interval: 1 }, until: '2027-01-25' }
    )
    expect(input.context.onClose).toHaveBeenCalledOnce()
  })

  it('keeps the dialog open when the group write is blocked', async () => {
    const input = validInput({
      ...weekly,
      addRepeatedAllocation: vi.fn<IntentContext['addRepeatedAllocation']>(() =>
        Promise.resolve({ kind: 'blocked' })
      ),
    })
    await submit(input)
    expect(input.context.addRepeatedAllocation).toHaveBeenCalledOnce()
    expect(input.context.onClose).not.toHaveBeenCalled()
  })

  it('reports a repeat range failure on the repeat cutoff', async () => {
    const input = validInput({
      ...weekly,
      addRepeatedAllocation: vi.fn<IntentContext['addRepeatedAllocation']>(() =>
        Promise.reject(new RangeError('Beyond the calendar.'))
      ),
    })
    await submit(input)
    expectFailed(input, 'repeatUntil', m.form_allocation_err_repeat_date_domain())
    expect(input.context.onClose).not.toHaveBeenCalled()
  })

  it('reports a range failure without a repeat at form level with its own message', async () => {
    const input = validInput({
      addAllocation: vi.fn<IntentContext['addAllocation']>(() =>
        Promise.reject(new RangeError('Beyond the calendar.'))
      ),
    })
    await submit(input)
    expectFailed(input, null, 'Beyond the calendar.')
  })

  it('reports a non-Error rejection with the generic save message', async () => {
    const input = validInput({
      addAllocation: vi.fn<IntentContext['addAllocation']>(() => Promise.reject('nope' as never)),
    })
    await submit(input)
    expectFailed(input, null, m.form_allocation_err_save_failed())
  })
})

describe('createAllocationIntents duplicate', () => {
  it('requires an allocation being edited', async () => {
    const input = validInput()
    createAllocationIntents(input).onDuplicate()
    await settle()
    expect(input.context.duplicateAllocation).not.toHaveBeenCalled()
    expect(input.context.fail).not.toHaveBeenCalled()
  })

  it('duplicates the validated draft and closes only after it is created', async () => {
    const input = editInput()
    createAllocationIntents(input).onDuplicate()
    await settle()
    expect(input.context.duplicateAllocation).toHaveBeenCalledExactlyOnceWith(
      'a9',
      expect.objectContaining({ resourceId: 'r1', startDate: '2027-01-04' })
    )
    expect(input.context.onClose).toHaveBeenCalledOnce()

    const blocked = editInput({
      duplicateAllocation: vi.fn<IntentContext['duplicateAllocation']>(() =>
        Promise.resolve({ kind: 'blocked' })
      ),
    })
    createAllocationIntents(blocked).onDuplicate()
    await settle()
    expect(blocked.context.onClose).not.toHaveBeenCalled()
  })

  it('treats a duplicate as a new placement even on the same resource', async () => {
    const input = editInput({ selectedEffectiveWeek: { kind: 'none' } })
    createAllocationIntents(input).onDuplicate()
    await settle()
    expectFailed(input, 'resource', m.form_allocation_err_no_effective_working_days())
    expect(input.context.duplicateAllocation).not.toHaveBeenCalled()
  })

  it('does not duplicate an invalid draft', async () => {
    const input = editInput({ activityId: '' })
    createAllocationIntents(input).onDuplicate()
    await settle()
    expectFailed(input, 'activity', m.form_allocation_err_choose_activity())
    expect(input.context.duplicateAllocation).not.toHaveBeenCalled()
  })

  it('reports a failed duplication at form level', async () => {
    const input = editInput({
      duplicateAllocation: vi.fn<IntentContext['duplicateAllocation']>(() =>
        Promise.reject(new Error('Duplicate refused.'))
      ),
    })
    createAllocationIntents(input).onDuplicate()
    await settle()
    expectFailed(input, null, 'Duplicate refused.')

    const opaque = editInput({
      duplicateAllocation: vi.fn<IntentContext['duplicateAllocation']>(() =>
        Promise.reject('nope' as never)
      ),
    })
    createAllocationIntents(opaque).onDuplicate()
    await settle()
    expectFailed(opaque, null, m.form_allocation_err_save_failed())
  })
})

describe('createAllocationIntents delete', () => {
  it('requires an edit the viewer may change', async () => {
    const creation = validInput()
    createAllocationIntents(creation).onDelete()
    const readOnly = editInput({ canEdit: false })
    createAllocationIntents(readOnly).onDelete()
    await settle()
    for (const input of [creation, readOnly]) {
      expect(input.context.setConfirmDelete).not.toHaveBeenCalled()
      expect(input.context.deleteAllocation).not.toHaveBeenCalled()
    }
  })

  it('deletes one allocation by default and the rest of the series on request', async () => {
    const one = editInput()
    createAllocationIntents(one).onDelete()
    await settle()
    expect(one.context.setConfirmDelete).toHaveBeenCalledExactlyOnceWith(false)
    expect(one.context.deleteAllocation).toHaveBeenCalledExactlyOnceWith('a9')
    expect(one.context.deleteAllocationSeriesFrom).not.toHaveBeenCalled()

    const future = editInput()
    createAllocationIntents(future).onDelete('future')
    await settle()
    expect(future.context.deleteAllocationSeriesFrom).toHaveBeenCalledExactlyOnceWith('a9')
    expect(future.context.deleteAllocation).not.toHaveBeenCalled()
  })

  it('reports a failed deletion at form level', async () => {
    const input = editInput({
      deleteAllocation: vi.fn<IntentContext['deleteAllocation']>(() =>
        Promise.reject(new Error('Delete refused.'))
      ),
    })
    createAllocationIntents(input).onDelete()
    await settle()
    expectFailed(input, null, 'Delete refused.')

    const opaque = editInput({
      deleteAllocation: vi.fn<IntentContext['deleteAllocation']>(() =>
        Promise.reject('nope' as never)
      ),
    })
    createAllocationIntents(opaque).onDelete()
    await settle()
    expectFailed(opaque, null, m.form_allocation_err_delete_failed())
  })
})

describe('createAllocationIntents save advisory', () => {
  const overTwo = { overDays: 2, timeOffDays: 1 }
  const overTwoNotice =
    'Saved. This allocation is over capacity on 2 days and on time off for 1 day.'

  it('shows the reply advisory for a create, an edit and a duplicate after closing', async () => {
    const create = validInput({
      addAllocation: vi.fn<IntentContext['addAllocation']>(() =>
        Promise.resolve({ ...created(makeAllocation()), advisory: overTwo })
      ),
    })
    await submit(create)
    expect(create.context.onClose).toHaveBeenCalledOnce()
    expect(create.context.setNotice).toHaveBeenCalledExactlyOnceWith(overTwoNotice, 'warning')

    const edit = editInput({
      updateAllocation: vi.fn<IntentContext['updateAllocation']>(() =>
        Promise.resolve({ advisory: overTwo })
      ),
    })
    await submit(edit)
    expect(edit.context.setNotice).toHaveBeenCalledExactlyOnceWith(overTwoNotice, 'warning')

    const duplicate = editInput({
      duplicateAllocation: vi.fn<IntentContext['duplicateAllocation']>(() =>
        Promise.resolve({ ...created(makeAllocation()), advisory: overTwo })
      ),
    })
    createAllocationIntents(duplicate).onDuplicate()
    await settle()
    expect(duplicate.context.onClose).toHaveBeenCalledOnce()
    expect(duplicate.context.setNotice).toHaveBeenCalledExactlyOnceWith(overTwoNotice, 'warning')
  })

  it('stays silent when the reply has nothing to report', async () => {
    const clear = validInput({
      addAllocation: vi.fn<IntentContext['addAllocation']>(() =>
        Promise.resolve({
          ...created(makeAllocation()),
          advisory: { overDays: 0, timeOffDays: 0 },
        })
      ),
    })
    await submit(clear)
    expect(clear.context.onClose).toHaveBeenCalledOnce()
    expect(clear.context.setNotice).not.toHaveBeenCalled()

    const edit = editInput()
    await submit(edit)
    expect(edit.context.onClose).toHaveBeenCalledOnce()
    expect(edit.context.setNotice).not.toHaveBeenCalled()
  })

  it('counts a repeat by allocation from its repeat advisory', async () => {
    const input = validInput({
      repeat: 'weekly',
      repeatUntil: '2027-01-18',
      addRepeatedAllocation: vi.fn<IntentContext['addRepeatedAllocation']>(() =>
        Promise.resolve({
          ...created([makeAllocation()]),
          repeatAdvisory: {
            overCapacityAllocations: 1,
            timeOffAllocations: 2,
            nonEffectiveStartAllocations: 0,
          },
        })
      ),
    })
    await submit(input)
    expect(input.context.setNotice).toHaveBeenCalledExactlyOnceWith(
      'Saved. For this repeat, 1 allocation exceeds capacity and 2 allocations overlap time off.',
      'warning'
    )
  })

  it('asks for confirmation before saving or duplicating an allocation with a past end date', async () => {
    const createPast = validInput({
      today: '2027-01-10',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      effEndDate: '2027-01-05',
    })
    const intents = createAllocationIntents(createPast)
    intents.submit()
    await Promise.resolve()
    expect(createPast.context.setConfirmPastEndDate).toHaveBeenCalledExactlyOnceWith('save')
    expect(createPast.context.addAllocation).not.toHaveBeenCalled()

    intents.confirmSubmit()
    await vi.waitFor(() => expect(createPast.context.onClose).toHaveBeenCalledOnce())
    expect(createPast.context.addAllocation).toHaveBeenCalledOnce()

    const duplicatePast = editInput({
      today: '2027-01-10',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      effEndDate: '2027-01-05',
    })
    const duplicateIntents = createAllocationIntents(duplicatePast)
    duplicateIntents.onDuplicate()
    await Promise.resolve()
    expect(duplicatePast.context.setConfirmPastEndDate).toHaveBeenCalledExactlyOnceWith('duplicate')
    expect(duplicatePast.context.duplicateAllocation).not.toHaveBeenCalled()

    duplicateIntents.confirmDuplicate()
    await vi.waitFor(() => expect(duplicatePast.context.onClose).toHaveBeenCalledOnce())
    expect(duplicatePast.context.duplicateAllocation).toHaveBeenCalledOnce()
  })

  it('saves without prompting when editing an allocation whose end date is unchanged in the past', async () => {
    const unchangedPast = editInput({
      today: '2027-01-10',
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      effEndDate: '2027-01-05',
      note: 'Updated note',
    })
    const intents = createAllocationIntents(unchangedPast)
    intents.submit()
    await vi.waitFor(() => expect(unchangedPast.context.onClose).toHaveBeenCalledOnce())
    expect(unchangedPast.context.setConfirmPastEndDate).not.toHaveBeenCalled()
    expect(unchangedPast.context.updateAllocation).toHaveBeenCalledOnce()
  })
})
