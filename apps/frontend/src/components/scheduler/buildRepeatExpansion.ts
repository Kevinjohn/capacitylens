import { countDaysInclusive } from '@capacitylens/shared/lib/dateMath'
import { validateAllocationAssignment } from '@capacitylens/shared/lib/integrity'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { generateRepeatingStartDates } from '@capacitylens/shared/lib/repeatingDates'
import { assertRepeatedAllocationSpans } from '@capacitylens/shared/lib/repeatingOccurrences'
import { MAX_SPAN_DAYS } from '@capacitylens/shared/lib/schedulingDays'
import { resolveRepeatPattern } from '@/lib/repeatingAllocations'

import { buildDraftValidationInput } from './allocationDialogDraft'
import type {
  AllocationDraftContext,
  AllocationDraftSchedule,
  AllocationDraftTarget,
  DraftValidationSource,
} from './allocationDialogDraft'
import { validateAllocationDraft } from './allocationDraft'

type ExpansionInput = {
  target: AllocationDraftTarget
  schedule: DraftValidationSource['schedule'] &
    Pick<
      AllocationDraftSchedule,
      'daysOver' | 'effEndDate' | 'ignoreWorkingDays' | 'selectedEffectiveWeek'
    >
  context: Pick<AllocationDraftContext, 'create' | 'isBlocks' | 'isDays' | 'mode' | 'dateStyle'>
}

// The preview needs a repeated creation with a chosen assignee, activity and working week.
function resolveExpansionSettings({ target, schedule, context }: ExpansionInput) {
  const { selectedEffectiveWeek, repeat } = schedule
  const { selectedResource, selectedActivity } = target
  if (!context.create || repeat === 'none' || !selectedResource || !selectedActivity) return null
  if (selectedEffectiveWeek === undefined) return null
  return { repeat, selectedEffectiveWeek, selectedResource }
}

// Save validates the typed fields; the preview also needs the derived end it would enumerate.
function hasValidDerivedSpan({ startDate, effEndDate }: ExpansionInput['schedule']) {
  if (!isValidISODate(startDate) || !isValidISODate(effEndDate) || effEndDate < startDate) {
    return false
  }
  return countDaysInclusive(startDate, effEndDate) <= MAX_SPAN_DAYS
}

function buildExpansion(
  { target, schedule, context }: ExpansionInput,
  settings: NonNullable<ReturnType<typeof resolveExpansionSettings>>
) {
  const { repeat, selectedEffectiveWeek, selectedResource } = settings
  const { startDate, repeatUntil } = schedule
  try {
    const { startDates } = generateRepeatingStartDates(
      startDate,
      repeatUntil,
      resolveRepeatPattern(repeat)
    )
    // Check span domain fit without allocating draft records on every dialog render.
    assertRepeatedAllocationSpans(
      {
        resourceId: target.resourceId,
        startDate,
        endDate: schedule.effEndDate,
        ignoreWorkingDays: schedule.isExternal ? true : schedule.ignoreWorkingDays,
      },
      startDates,
      {
        schedulingMode: context.mode,
        daysOver: schedule.daysOver,
        resource: selectedResource,
        effectiveWeek: selectedEffectiveWeek,
      }
    )
    return { startDates }
  } catch (error) {
    // A near-boundary date can be valid input while an expanded occurrence cannot fit. The server
    // refuses that repeat on save; invariant/programming errors remain loud instead of disappearing.
    if (error instanceof RangeError) return null
    throw error
  }
}

/** Projects a repeated allocation's start dates for preview without materialising drafts. It
 * previews only a draft that the allocation draft rules accept, so the preview and Save agree on
 * what is valid. */
export function buildRepeatExpansion(input: ExpansionInput) {
  const settings = resolveExpansionSettings(input)
  if (!settings || !hasValidDerivedSpan(input.schedule)) return null
  if (!validateAllocationDraft(buildDraftValidationInput(input), () => undefined)) return null
  if (
    !validateAllocationAssignment(
      settings.selectedResource,
      input.target.selectedEffectiveProjectId
    ).ok
  ) {
    return null
  }
  return buildExpansion(input, settings)
}
