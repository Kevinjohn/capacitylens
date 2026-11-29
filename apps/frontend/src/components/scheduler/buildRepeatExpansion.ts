import { countDaysInclusive } from '@capacitylens/shared/lib/dateMath'
import { validateAllocationAssignment } from '@capacitylens/shared/lib/integrity'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { generateRepeatingStartDates } from '@capacitylens/shared/lib/repeatingDates'
import { buildRepeatedAllocationDrafts } from '@capacitylens/shared/lib/repeatingOccurrences'
import { MAX_SPAN_DAYS } from '@capacitylens/shared/lib/schedulingDays'
import { MAX_HOURS_PER_DAY } from '@capacitylens/shared/types/entities'
import { resolveRepeatPattern } from '@/lib/repeatingAllocations'

import type {
  AllocationDraftContext,
  AllocationDraftSchedule,
  AllocationDraftTarget,
  DraftValidationSource,
} from './allocationDialogDraft'

type ExpansionInput = {
  target: AllocationDraftTarget
  schedule: DraftValidationSource['schedule'] &
    Pick<
      AllocationDraftSchedule,
      | 'daysOver'
      | 'effEndDate'
      | 'ignoreWorkingDays'
      | 'note'
      | 'task'
      | 'selectedEffectiveWeek'
      | 'status'
    >
  context: Pick<AllocationDraftContext, 'create' | 'isBlocks' | 'isDays' | 'mode'>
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
  const { startDate, repeatUntil, note, task } = schedule
  try {
    const { startDates } = generateRepeatingStartDates(
      startDate,
      repeatUntil,
      resolveRepeatPattern(repeat)
    )
    const drafts = buildRepeatedAllocationDrafts(
      {
        resourceId: target.resourceId,
        activityId: target.activityId,
        startDate,
        endDate: schedule.effEndDate,
        hoursPerDay: schedule.effHoursPerDay,
        status: schedule.status,
        ...(note ? { note } : {}),
        ...(task ? { task } : {}),
        ignoreWorkingDays: schedule.isExternal ? true : schedule.ignoreWorkingDays,
        ...(target.attributedProjectId ? { projectId: target.attributedProjectId } : {}),
      },
      startDates,
      {
        schedulingMode: context.mode,
        daysOver: schedule.daysOver,
        resource: selectedResource,
        effectiveWeek: selectedEffectiveWeek,
      }
    )
    return { drafts, startDates }
  } catch (error) {
    // A near-boundary date can be valid input while an expanded occurrence cannot fit. The server
    // refuses that repeat on save; invariant/programming errors remain loud instead of disappearing.
    if (error instanceof RangeError) return null
    throw error
  }
}

function hasValidExpansionDates({ schedule, context }: ExpansionInput) {
  const { repeatUntil, repeatUntilMaximum, repeatToday, startDate } = schedule
  const repeatUntilMinimum =
    isValidISODate(startDate) && startDate > repeatToday ? startDate : repeatToday
  if (!isValidISODate(repeatUntil) || repeatUntil < repeatUntilMinimum) return false
  if (!repeatUntilMaximum || repeatUntil > repeatUntilMaximum) return false
  const { validDaysOver, spanFitsDateDomain } = schedule
  return !(context.isDays || context.isBlocks) || (validDaysOver && spanFitsDateDomain)
}

function hasValidExpansionLoad({ schedule, context }: ExpansionInput) {
  const { daysOfWork, effHoursPerDay: hoursPerDay, isExternal } = schedule
  if (context.isDays && !(daysOfWork > 0)) return false
  if (isExternal || context.isBlocks) return true
  return Number.isFinite(hoursPerDay) && hoursPerDay > 0 && hoursPerDay <= MAX_HOURS_PER_DAY
}

/** Projects a repeated allocation for preview without persisting drafts. */
export function buildRepeatExpansion(input: ExpansionInput) {
  const settings = resolveExpansionSettings(input)
  if (!settings || !input.target.resourceId || !input.target.activityId) return null
  if (!hasValidDerivedSpan(input.schedule) || !hasValidExpansionDates(input)) return null
  if (!hasValidExpansionLoad(input)) return null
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
