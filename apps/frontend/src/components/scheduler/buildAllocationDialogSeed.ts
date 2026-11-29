import type { normalizeCompanyWorkingDays } from '@capacitylens/shared/lib/companyWorkingDays'
import { countDaysInclusive, listDaysISO } from '@capacitylens/shared/lib/dateMath'
import {
  resolveEffectiveWorkingWeek,
  hasNoEffectiveWorkingDays,
} from '@capacitylens/shared/lib/effectiveWorkingWeek'
import { countSpanDays } from '@capacitylens/shared/lib/schedulingDays'
import type {
  Allocation,
  AppData,
  ISODate,
  Resource,
  SchedulingMode,
} from '@capacitylens/shared/types/entities'
import { FULL_DAY_HOURS } from '@capacitylens/shared/types/entities'
import { resolveScheduledHoursOnDay } from '@capacitylens/shared/lib/capacity'

import { resolveProjectSelection, hasWorkingSpan } from './allocationDialogSelection'
import type { AllocationDialogCreate } from './allocationDialogDraft'

type SeedInput = {
  editing: Allocation | undefined
  create: AllocationDialogCreate | undefined
  data: Pick<AppData, 'activities'>
  mode: SchedulingMode
  resourceById: Map<string, Resource>
  companyWorkingDays: ReturnType<typeof normalizeCompanyWorkingDays>
  today: ISODate
}

function resolveInitialLocked({
  editing,
  initialActivity,
  initialPlaceholderProjectId,
}: {
  editing: SeedInput['editing']
  initialActivity: SeedInput['data']['activities'][number] | undefined
  initialPlaceholderProjectId: string | undefined
}) {
  if (!editing) return initialPlaceholderProjectId
  if (editing.projectId != null) return editing.projectId
  return initialActivity ? resolveProjectSelection(initialActivity) : initialPlaceholderProjectId
}

function resolveInitialDaysOver({
  seedEnd,
  initialStart,
  initialUsesWorkingSpan,
  initialEffectiveWeek,
  initialIgnoreWorkingDays,
}: {
  seedEnd: ISODate | undefined
  initialStart: ISODate
  initialUsesWorkingSpan: boolean
  initialEffectiveWeek: ReturnType<typeof resolveEffectiveWorkingWeek> | null
  initialIgnoreWorkingDays: boolean
}) {
  if (!seedEnd) return 1
  if (
    initialUsesWorkingSpan &&
    hasNoEffectiveWorkingDays(initialEffectiveWeek, initialIgnoreWorkingDays)
  ) {
    return 1
  }
  if (!initialUsesWorkingSpan) return Math.max(1, countDaysInclusive(initialStart, seedEnd))
  const workingDays = initialEffectiveWeek?.kind === 'days' ? initialEffectiveWeek.days : undefined
  return Math.max(
    1,
    countSpanDays(initialStart, seedEnd, {
      ...(workingDays ? { workingDays } : {}),
      ignoreWorkingDays: initialIgnoreWorkingDays,
    })
  )
}

function resolveDraftSeedValues({
  editing,
  create,
  today,
}: Pick<SeedInput, 'editing' | 'create' | 'today'>) {
  if (editing) {
    return {
      initialResourceId: editing.resourceId,
      initialStart: editing.startDate,
      seedEnd: editing.endDate,
      initialIgnoreWorkingDays: editing.ignoreWorkingDays ?? false,
    }
  }
  return {
    initialResourceId: create?.resourceId ?? '',
    initialStart: create?.startDate ?? today,
    seedEnd: create?.endDate,
    initialIgnoreWorkingDays: false,
  }
}

function resolveSeedSelection(input: SeedInput) {
  const { editing, data, resourceById, companyWorkingDays } = input
  const initialActivity = editing
    ? data.activities.find((activity) => activity.id === editing.activityId)
    : undefined
  const draftValues = resolveDraftSeedValues(input)
  const { initialResourceId } = draftValues
  const initialResource = resourceById.get(initialResourceId)
  const initialEffectiveWeek = initialResource
    ? resolveEffectiveWorkingWeek(initialResource, companyWorkingDays)
    : null
  const initialPlaceholderProjectId =
    initialResource?.kind === 'placeholder' ? (initialResource.projectId ?? undefined) : undefined
  return {
    ...draftValues,
    initialActivity,
    initialResource,
    initialEffectiveWeek,
    initialPlaceholderProjectId,
  }
}

function resolveInitialCapacityHours({
  initialResource,
  initialEffectiveWeek,
  initialStart,
  seedEnd,
  initialDaysOver,
}: ReturnType<typeof resolveSeedSelection> & { initialDaysOver: number }) {
  if (!initialResource || !initialEffectiveWeek) return initialDaysOver * FULL_DAY_HOURS
  return listDaysISO(initialStart, seedEnd ?? initialStart).reduce(
    (sum, day) => sum + resolveScheduledHoursOnDay(initialResource, day, initialEffectiveWeek),
    0
  )
}

/** Initialises dialog fields from an existing allocation or the create defaults. */
export function buildAllocationDialogSeed({
  editing,
  create,
  data,
  mode,
  resourceById: resourcesById,
  companyWorkingDays,
  today,
}: SeedInput) {
  const selection = resolveSeedSelection({
    editing,
    create,
    data,
    mode,
    resourceById: resourcesById,
    companyWorkingDays,
    today,
  })
  const {
    initialActivity,
    initialResourceId,
    initialResource,
    initialEffectiveWeek,
    initialPlaceholderProjectId,
    initialStart,
    seedEnd,
    initialIgnoreWorkingDays,
  } = selection
  const initialLocked = resolveInitialLocked({
    editing,
    initialActivity,
    initialPlaceholderProjectId,
  })
  const initialScheduledHours =
    initialResource && initialEffectiveWeek
      ? resolveScheduledHoursOnDay(initialResource, initialStart, initialEffectiveWeek)
      : FULL_DAY_HOURS

  const initialUsesWorkingSpan = hasWorkingSpan(initialResource, mode)
  const initialDaysOver = resolveInitialDaysOver({
    seedEnd,
    initialStart,
    initialUsesWorkingSpan,
    initialEffectiveWeek,
    initialIgnoreWorkingDays,
  })
  const initialCapacityHours = resolveInitialCapacityHours({ ...selection, initialDaysOver })
  return {
    editing,
    create,
    initialResourceId,
    initialResource,
    initialLocked,
    initialStart,
    initialScheduledHours,
    initialDaysOver,
    initialCapacityHours,
  }
}
/** Fields used to initialise an allocation dialog. */
export type AllocationDialogSeed = ReturnType<typeof buildAllocationDialogSeed>
