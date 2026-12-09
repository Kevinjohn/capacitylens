import { m } from '@/i18n'
import { validateAllocationAssignment } from '@capacitylens/shared/lib/integrity'
import { MAX_NAME_LENGTH, MAX_NOTE_LENGTH } from '@capacitylens/shared/lib/strings'
import type { ISODate } from '@capacitylens/shared/types/entities'
import { resolveDomainErrorMessage, resolveErrorMessage } from '@/lib/errorMessage'
import { isEndDateInPast, shouldConfirmPastEndDate } from '@/lib/pastEndDate'
import { resolveRepeatPattern } from '@/lib/repeatingAllocations'
import { parseText } from '@/lib/validation'
import type { useStore } from '@/store/useStore'
import { resolveEndDate, validateAllocationDraft } from './allocationDraft'
import { resolveEffectiveWeekPlacementBlockReason } from './creationAvailability'
import { listRenderableDateRanges } from '@/lib/renderableDateRanges'
import { formatCapacityAdvisory } from '@/lib/capacity/advisoryCopy'
import type { AllocationSaveAdvisory } from '@/store/StoreEntityActions'

import type { FieldError } from '@/hooks/useFieldError'
import { buildDraftValidationInput } from './allocationDialogDraft'
import type {
  AllocationDraftContext,
  AllocationDraftSchedule,
  AllocationDraftTarget,
} from './allocationDialogDraft'

type IntentContext = AllocationDraftContext &
  Pick<
    ReturnType<typeof useStore.getState>,
    | 'addAllocation'
    | 'addRepeatedAllocation'
    | 'duplicateAllocation'
    | 'updateAllocation'
    | 'deleteAllocation'
    | 'deleteAllocationSeriesFrom'
    | 'setNotice'
  > & {
    fail: FieldError['fail']
    canEdit: boolean
    isCurrentDraft: () => boolean
    onClose: () => void
    setConfirmDelete: (value: boolean) => void
    today: ISODate
    setConfirmPastEndDate: (action: 'save' | 'duplicate' | null) => void
    /** True while this dialog's typed write is in flight; a second submit is ignored. */
    writing: { current: boolean }
    setPending: (pending: boolean) => void
  }
type IntentInput = {
  target: AllocationDraftTarget
  schedule: Omit<AllocationDraftSchedule, 'repeatUntilMinimum' | 'daysOverDisabled'>
  context: IntentContext
}
type ValidatedDraft = Parameters<IntentContext['addAllocation']>[0]

interface RejectNewPlacementInput {
  intentRequest: IntentInput
  draft: ValidatedDraft
  operation: 'save' | 'duplicate'
}

function resolveAssignmentError({ target }: IntentInput): string | null {
  if (!target.selectedResource || !target.selectedActivity) return null
  const check = validateAllocationAssignment(
    target.selectedResource,
    target.selectedEffectiveProjectId
  )
  if (check.ok) return null
  const firstCode = check.codes[0]
  if (!firstCode) throw new Error('Invalid allocation assignment did not provide an error code.')
  return resolveDomainErrorMessage(firstCode)
}

function resolveDraftEndDate({ target, schedule, context }: IntentInput) {
  return resolveEndDate({
    editing: context.editing,
    isBlocks: context.isBlocks,
    isDays: context.isDays,
    resourceId: target.resourceId,
    startDate: schedule.startDate,
    ignoreWorkingDays: schedule.ignoreWorkingDays,
    daysOver: schedule.daysOver,
    initialDaysOver: context.initialDaysOver,
    effectiveEndDate: schedule.effEndDate,
  })
}

function parseOptionalTask({ schedule, context }: IntentInput): string | undefined | null {
  const task = parseText(schedule.task, context.fail, {
    field: 'task',
    required: false,
    multiline: false,
    maxLength: MAX_NAME_LENGTH,
  })
  if (task === null) return null
  return task === '' ? undefined : task
}

function parseAllocationIntentDraft(input: IntentInput): ValidatedDraft | null {
  const { target, schedule, context } = input
  const valid = validateAllocationDraft(buildDraftValidationInput(input), context.fail)
  if (!valid) return null
  const cleanNote = parseText(schedule.note, context.fail, {
    field: 'note',
    required: false,
    multiline: !schedule.noteEdited,
    maxLength: MAX_NOTE_LENGTH,
  })
  if (cleanNote === null) return null
  const cleanTask = parseOptionalTask(input)
  if (cleanTask === null) return null
  const assignmentError = resolveAssignmentError(input)
  if (assignmentError) {
    context.fail('activity', assignmentError)
    return null
  }
  return {
    resourceId: target.resourceId,
    activityId: target.activityId,
    startDate: schedule.startDate,
    endDate: resolveDraftEndDate(input),
    hoursPerDay: schedule.effHoursPerDay,
    status: schedule.status,
    ...(cleanNote ? { note: cleanNote } : {}),
    // Include the field even when empty so editing can intentionally clear an existing task.
    task: cleanTask ?? null,
    ...(target.attributedProjectId ? { projectId: target.attributedProjectId } : {}),
    ignoreWorkingDays: schedule.isExternal ? true : schedule.ignoreWorkingDays,
  }
}

function isNewPlacementRejected({
  intentRequest: { target, schedule, context },
  draft,
  operation,
}: RejectNewPlacementInput): boolean {
  const editing = operation === 'save' ? context.editing : null
  const { selectedResource } = target
  const { selectedEffectiveWeek } = schedule
  if (
    editing?.resourceId === draft.resourceId ||
    !selectedResource ||
    selectedEffectiveWeek === undefined
  ) {
    return false
  }
  const ignoreWorkingDays = Boolean(editing && draft.ignoreWorkingDays)
  if (!ignoreWorkingDays && selectedEffectiveWeek.kind !== 'days') {
    context.fail('resource', m.form_allocation_err_no_effective_working_days())
    return true
  }
  const blocked = resolveEffectiveWeekPlacementBlockReason({
    resource: selectedResource,
    date: draft.startDate,
    timeOff: listRenderableDateRanges(context.data.timeOff),
    effectiveWeek: selectedEffectiveWeek,
    ignoreWorkingDays,
    closures: listRenderableDateRanges(context.data.closures),
  })
  if (blocked === 'non-working') {
    context.fail('startDate', m.form_allocation_err_start_non_working())
  }
  if (blocked === 'time-off') {
    context.fail('startDate', m.form_allocation_err_start_time_off())
  }
  return blocked !== null
}

/** Saves the draft; resolves with the reply's capacity advisory, or null when nothing was created. */
async function saveDraft(
  { schedule, context }: IntentInput,
  draft: ValidatedDraft
): Promise<AllocationSaveAdvisory | null> {
  if (context.editing) {
    const { hoursPerDay, ...fields } = draft
    const saved = await context.updateAllocation(context.editing.id, {
      ...fields,
      projectId: draft.projectId,
      ...(!context.isBlocks || schedule.isExternal ? { hoursPerDay } : {}),
    })
    return saved || {}
  }
  if (schedule.repeat === 'none') {
    const result = await context.addAllocation(draft)
    return result.kind === 'created' ? result : null
  }
  const repeat = { pattern: resolveRepeatPattern(schedule.repeat), until: schedule.repeatUntil }
  // One typed group write creates the repeated set; the server places each occurrence and assigns
  // its ids and series id.
  const result = await context.addRepeatedAllocation(draft, repeat)
  return result.kind === 'created' ? result : null
}

/** Shows the server's capacity advisory for a saved allocation once the dialog has closed. */
function showSaveAdvisory({ context }: IntentInput, saved: AllocationSaveAdvisory): void {
  const { advisory, repeatAdvisory } = saved
  const message = repeatAdvisory
    ? formatCapacityAdvisory(
        {
          overDays: repeatAdvisory.overCapacityAllocations,
          timeOffDays: repeatAdvisory.timeOffAllocations,
          nonEffectiveStartAllocations: repeatAdvisory.nonEffectiveStartAllocations,
        },
        'repeat'
      )
    : advisory
      ? formatCapacityAdvisory(advisory, 'form')
      : ''
  if (message) context.setNotice(message, 'warning')
}

// Shows a failed write at form level, keeping the dialog open for another attempt.
function reportFailure({ context }: IntentInput, error: unknown, fallback: string): void {
  context.fail(null, error instanceof Error ? resolveErrorMessage(error) : fallback)
}

function reportSaveError(input: IntentInput, error: unknown): void {
  if (input.schedule.repeat !== 'none' && error instanceof RangeError) {
    input.context.fail('repeatUntil', m.form_allocation_err_repeat_date_domain())
    return
  }
  reportFailure(input, error, m.form_allocation_err_save_failed())
}

/** Builds validated create and update intents for the allocation dialog. */
export function createAllocationIntents(input: IntentInput) {
  const { context } = input
  const validateDraft = () => parseAllocationIntentDraft(input)
  const submit = async (confirmedPastEndDate = false) => {
    if (!context.canEdit) return
    if (context.editing && !context.isCurrentDraft()) {
      context.fail(null, m.form_allocation_err_changed())
      return
    }
    const draft = validateDraft()
    if (!draft || isNewPlacementRejected({ intentRequest: input, draft, operation: 'save' })) {
      return
    }
    const pastEndDate =
      shouldConfirmPastEndDate({
        endDate: draft.endDate,
        previousEndDate: context.editing?.endDate,
        today: context.today,
      }) ||
      (!context.editing &&
        input.schedule.repeat !== 'none' &&
        isEndDateInPast(input.schedule.repeatUntil, context.today))
    if (!confirmedPastEndDate && pastEndDate) {
      context.setConfirmPastEndDate('save')
      return
    }
    try {
      const saved = await saveDraft(input, draft)
      if (!saved) return
      context.onClose()
      showSaveAdvisory(input, saved)
    } catch (e) {
      // Route save rejection through the dialog error policy so invalid allocations remain editable.
      reportSaveError(input, e)
    }
  }
  const duplicateAllocation = async (confirmedPastEndDate = false) => {
    if (!context.editing) return
    const draft = validateDraft()
    if (!draft || isNewPlacementRejected({ intentRequest: input, draft, operation: 'duplicate' })) {
      return
    }
    if (!confirmedPastEndDate && isEndDateInPast(draft.endDate, context.today)) {
      context.setConfirmPastEndDate('duplicate')
      return
    }
    try {
      const result = await context.duplicateAllocation(context.editing.id, draft)
      if (result.kind !== 'created') return
      context.onClose()
      showSaveAdvisory(input, result)
    } catch (e) {
      reportFailure(input, e, m.form_allocation_err_save_failed())
    }
  }
  const deleteSelectedAllocation = async (scope: 'one' | 'future' = 'one') => {
    if (!context.editing || !context.canEdit) return
    context.setConfirmDelete(false)
    try {
      if (scope === 'future') await context.deleteAllocationSeriesFrom(context.editing.id)
      else await context.deleteAllocation(context.editing.id)
    } catch (e) {
      reportFailure(input, e, m.form_allocation_err_delete_failed())
    }
  }
  // Each intent awaits its typed write and reports every failure in the dialog, so none escapes.
  // One write runs at a time: a repeated submit before the dialog closes must not save twice.
  const runExclusive = async (intentRequest: () => Promise<void>) => {
    if (context.writing.current) return
    context.writing.current = true
    context.setPending(true)
    try {
      await intentRequest()
    } finally {
      context.writing.current = false
      context.setPending(false)
    }
  }
  return {
    submit: () => void runExclusive(() => submit(false)),
    confirmSubmit: () => void runExclusive(() => submit(true)),
    onDuplicate: () => void runExclusive(() => duplicateAllocation(false)),
    confirmDuplicate: () => void runExclusive(() => duplicateAllocation(true)),
    onDelete: (scope?: 'one' | 'future') =>
      void runExclusive(() => deleteSelectedAllocation(scope)),
  }
}
