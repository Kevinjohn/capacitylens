import type { normalizeCompanyWorkingDays } from '@capacitylens/shared/lib/workingWeek'
import { countDaysInclusive } from '@capacitylens/shared/lib/dateMath'
import {
  hasNoEffectiveWorkingDays,
  resolveEffectiveWorkingWeek,
} from '@capacitylens/shared/lib/workingWeek'
import type { EffectiveWorkingWeek } from '@capacitylens/shared/lib/workingWeek'
import { resolveEffectiveProjectId } from '@capacitylens/shared/lib/integrity'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { resolveMaximumRepeatUntilDate } from '@capacitylens/shared/lib/repeatingDates'
import { calculateDaysOfWork, MAX_SPAN_DAYS } from '@capacitylens/shared/lib/schedulingDays'
import { FULL_DAY_HOURS, hasHourlyLoad } from '@capacitylens/shared/types/entities'
import type {
  Activity,
  Allocation,
  AllocationStatus,
  AppData,
  DateStyle,
  ISODate,
  Resource,
  SchedulingMode,
} from '@capacitylens/shared/types/entities'
import type { Option } from '@/components/common/ui'
import type { RepeatSelection } from '@/lib/repeatingAllocations'
import type { AllocationDraftValidationInput } from './allocationDraft'
import type { AllocationDialogSeed } from './buildAllocationDialogSeed'
import {
  buildEffectiveAllocationValues,
  hasWorkingSpan,
  INTERNAL_PROJECT_SELECTION,
  resolveAttributedProject,
  roundDays,
} from './allocationDialogSelection'

/** Creation and editing variants for the allocation dialog. */
export type AllocationDialogProps =
  | { kind: 'edit'; allocationId: string; onClose: () => void }
  | {
      kind: 'create'
      create: { resourceId: string; startDate: ISODate; endDate: ISODate }
      onClose: () => void
    }

/** The grid cell range a creation dialog opened from. */
export type AllocationDialogCreate = Extract<AllocationDialogProps, { create: unknown }>['create']

/** Resolved resource, working week and scheduling inputs used to derive effective allocation values. */
export interface EffectiveAllocationInput {
  resource: Resource | undefined
  effectiveWeek: EffectiveWorkingWeek | undefined
  mode: SchedulingMode
  startDate: ISODate
  endDate: ISODate
  hoursPerDay: number
  daysOver: number
  daysOfWork: number
  ignoreWorkingDays: boolean
}

/** An activity created inline from the dialog, offered until the catalogue includes it. */
export type InlineActivityOption = Option & { kind: Activity['kind']; projectId?: string }

/** Everything the user has typed or chosen in the allocation dialog, apart from the repeat choice. */
export interface AllocationFormState {
  resourceId: string
  projectSelection: string
  activityId: string
  newActivityName: string
  inlineActivityOption: InlineActivityOption | null
  /** Advances on every assignee, project or activity choice, so a slow inline creation cannot override a later one. */
  selectionVersion: number
  startDate: ISODate
  endDate: ISODate
  /** One-day creation seeds follow Start until the user changes End. */
  endFollowsStart: boolean
  hoursPerDay: number
  status: AllocationStatus
  note: string
  noteEdited: boolean
  task: string
  ignoreWorkingDays: boolean
  daysOver: number
  daysOfWork: number
}

type SimpleField =
  | 'startDate'
  | 'endDate'
  | 'hoursPerDay'
  | 'status'
  | 'task'
  | 'ignoreWorkingDays'
  | 'daysOver'
  | 'daysOfWork'
  | 'newActivityName'

/** Changes the allocation dialog can make to its form state. */
export type AllocationFormAction =
  | {
      [Field in SimpleField]: { type: 'set'; field: Field; value: AllocationFormState[Field] }
    }[SimpleField]
  | { type: 'note'; value: string }
  | { type: 'assignee'; resourceId: string; lockedProjectId: string | undefined }
  | { type: 'project'; projectSelection: string }
  | { type: 'activity'; activityId: string }
  | {
      type: 'activityCreated'
      option: InlineActivityOption
      /** The selection version when the creation started. */
      selectionVersion: number
      /** The name the creation submitted. */
      name: string
    }

function resolveInitialDaysOfWork(seed: AllocationDialogSeed): number {
  const { editing, initialCapacityHours, initialDaysOver } = seed
  if (editing) {
    return roundDays(calculateDaysOfWork(editing.hoursPerDay, initialDaysOver, FULL_DAY_HOURS))
  }
  return roundDays(
    initialCapacityHours > 0 ? initialCapacityHours / FULL_DAY_HOURS : initialDaysOver
  )
}

/** Seeds the form from an existing allocation or the create defaults. */
export function initAllocationForm({
  seed,
  today,
}: {
  seed: AllocationDialogSeed
  today: ISODate
}): AllocationFormState {
  const { editing } = seed
  return {
    resourceId: seed.initialResourceId,
    projectSelection: seed.initialLocked ?? INTERNAL_PROJECT_SELECTION,
    activityId: editing?.activityId ?? '',
    newActivityName: '',
    inlineActivityOption: null,
    selectionVersion: 0,
    startDate: seed.initialStart,
    endDate: editing?.endDate ?? seed.create?.endDate ?? today,
    endFollowsStart: seed.create !== undefined && seed.create.startDate === seed.create.endDate,
    hoursPerDay: editing?.hoursPerDay ?? (seed.initialScheduledHours || FULL_DAY_HOURS),
    status: editing?.status ?? 'confirmed',
    note: editing?.note ?? '',
    noteEdited: false,
    task: editing?.task ?? '',
    ignoreWorkingDays: editing?.ignoreWorkingDays ?? false,
    daysOver: seed.initialDaysOver,
    daysOfWork: resolveInitialDaysOfWork(seed),
  }
}

/** Applies one dialog change to the form state. */
export function allocationFormReducer(
  state: AllocationFormState,
  action: AllocationFormAction
): AllocationFormState {
  switch (action.type) {
    case 'set':
      if (action.field === 'endDate') {
        return { ...state, endDate: action.value, endFollowsStart: false }
      }
      if (action.field === 'startDate' && state.endFollowsStart && isValidISODate(action.value)) {
        return { ...state, startDate: action.value, endDate: action.value }
      }
      return { ...state, [action.field]: action.value }
    case 'note':
      return { ...state, note: action.value, noteEdited: true }
    case 'assignee':
      return {
        ...state,
        selectionVersion: state.selectionVersion + 1,
        resourceId: action.resourceId,
        ...(action.lockedProjectId
          ? { projectSelection: action.lockedProjectId, activityId: '' }
          : {}),
      }
    case 'project':
      return {
        ...state,
        selectionVersion: state.selectionVersion + 1,
        projectSelection: action.projectSelection,
        activityId: '',
      }
    case 'activity':
      return {
        ...state,
        selectionVersion: state.selectionVersion + 1,
        activityId: action.activityId,
      }
    case 'activityCreated':
      // The new option and its selection land together, so the select never holds an unknown value.
      return {
        ...state,
        inlineActivityOption: action.option,
        activityId:
          state.selectionVersion === action.selectionVersion
            ? action.option.value
            : state.activityId,
        // A name typed while the request was pending belongs to the next activity, so keep it.
        newActivityName: state.newActivityName === action.name ? '' : state.newActivityName,
      }
  }
}

/** The tables and company settings a draft is derived from. */
export interface AllocationDraftSource {
  activities: AppData['activities']
  resourcesById: Map<string, Resource>
  mode: SchedulingMode
  companyWorkingDays: ReturnType<typeof normalizeCompanyWorkingDays>
  today: ISODate
}

/** The form state together with the repeat choice. */
export type AllocationDraftInput = AllocationFormState & {
  repeat: RepeatSelection
  repeatUntil: string
}

function resolveSelectedEffectiveProjectId(
  selectedActivity: Activity | undefined,
  attributedProjectId: string | undefined
) {
  if (!selectedActivity) return undefined
  return resolveEffectiveProjectId(
    attributedProjectId ? { projectId: attributedProjectId } : {},
    selectedActivity
  )
}

function deriveTarget(input: AllocationDraftInput, source: AllocationDraftSource) {
  const { resourceId, activityId, projectSelection } = input
  const selectedActivity = source.activities.find((activity) => activity.id === activityId)
  const attributedProjectId = resolveAttributedProject(selectedActivity, projectSelection)
  return {
    resourceId,
    activityId,
    selectedResource: source.resourcesById.get(resourceId),
    selectedActivity,
    attributedProjectId,
    selectedEffectiveProjectId: resolveSelectedEffectiveProjectId(
      selectedActivity,
      attributedProjectId
    ),
  }
}

function resolveRepeatRange(startDate: ISODate, today: ISODate) {
  return {
    repeatToday: today,
    repeatUntilMinimum: isValidISODate(startDate) && startDate > today ? startDate : today,
    repeatUntilMaximum: isValidISODate(startDate)
      ? resolveMaximumRepeatUntilDate(startDate)
      : undefined,
  }
}

function deriveSchedule(
  input: AllocationDraftInput,
  source: AllocationDraftSource,
  selectedResource: Resource | undefined
) {
  const { mode, companyWorkingDays, today } = source
  const { startDate, endDate, ignoreWorkingDays } = input
  const isBlocks = !hasHourlyLoad(mode)
  const isDays = mode === 'days'
  const selectedEffectiveWeek = selectedResource
    ? resolveEffectiveWorkingWeek(selectedResource, companyWorkingDays)
    : undefined
  const effective = buildEffectiveAllocationValues({
    resource: selectedResource,
    effectiveWeek: selectedEffectiveWeek,
    mode,
    startDate,
    endDate,
    hoursPerDay: input.hoursPerDay,
    daysOver: input.daysOver,
    daysOfWork: input.daysOfWork,
    ignoreWorkingDays,
  })
  // Validate typed ranges in O(1); expanding an untrusted range can freeze rendering.
  const typedDateSpanDays = startDate && endDate ? countDaysInclusive(startDate, endDate) : 0
  return {
    startDate,
    endDate,
    hoursPerDay: input.hoursPerDay,
    daysOver: input.daysOver,
    daysOfWork: input.daysOfWork,
    ignoreWorkingDays,
    status: input.status,
    note: input.note,
    noteEdited: input.noteEdited,
    task: input.task,
    repeat: input.repeat,
    repeatUntil: input.repeatUntil,
    ...resolveRepeatRange(startDate, today),
    selectedEffectiveWeek,
    effEndDate: effective.endDate,
    effHoursPerDay: effective.hoursPerDay,
    isExternal: effective.external,
    validDaysOver: effective.validDaysOver,
    spanFitsDateDomain: effective.spanFitsDateDomain,
    spanLimitedByDateDomain: effective.spanLimitedByDateDomain,
    maximumDaysOver: effective.maximumDaysOver,
    usesTypedDateRange: effective.external || (!isBlocks && !isDays),
    typedDateSpanTooLong: typedDateSpanDays > MAX_SPAN_DAYS,
    daysOverDisabled:
      hasWorkingSpan(selectedResource, mode) &&
      hasNoEffectiveWorkingDays(selectedEffectiveWeek, ignoreWorkingDays),
  }
}

/** Derives the chosen target and the effective schedule from the dialog's form values. */
export function deriveAllocationDraft(input: AllocationDraftInput, source: AllocationDraftSource) {
  const target = deriveTarget(input, source)
  return { target, schedule: deriveSchedule(input, source, target.selectedResource) }
}

/** The resource and activity an allocation draft is for. */
export type AllocationDraftTarget = ReturnType<typeof deriveAllocationDraft>['target']
/** The dates, load and details of an allocation draft. */
export type AllocationDraftSchedule = ReturnType<typeof deriveAllocationDraft>['schedule']

/** What the dialog was opened for, read by the draft's projections. */
export interface AllocationDraftContext {
  /** Only the tables the submit projections read. */
  data: Pick<AppData, 'closures' | 'timeOff'>
  create: AllocationDialogCreate | undefined
  editing: Allocation | undefined
  mode: SchedulingMode
  isDays: boolean
  isBlocks: boolean
  dateStyle: DateStyle
  /** The span the form seeded from the stored allocation when it opened. */
  initialDaysOver: number
}

/** The parts of a dialog draft that the allocation draft rules read. */
export interface DraftValidationSource {
  target: Pick<AllocationDraftTarget, 'resourceId' | 'activityId'>
  schedule: Pick<
    AllocationDraftSchedule,
    | 'startDate'
    | 'endDate'
    | 'usesTypedDateRange'
    | 'typedDateSpanTooLong'
    | 'isExternal'
    | 'validDaysOver'
    | 'spanFitsDateDomain'
    | 'spanLimitedByDateDomain'
    | 'maximumDaysOver'
    | 'daysOfWork'
    | 'hoursPerDay'
    | 'effHoursPerDay'
    | 'repeat'
    | 'repeatUntil'
    | 'repeatToday'
    | 'repeatUntilMaximum'
  >
  context: Pick<AllocationDraftContext, 'create' | 'isBlocks' | 'isDays' | 'dateStyle'>
}

/** Projects a dialog draft onto the allocation draft rules; a repeat applies to creation only. */
export function buildDraftValidationInput({
  target,
  schedule,
  context,
}: DraftValidationSource): AllocationDraftValidationInput {
  return {
    resourceId: target.resourceId,
    activityId: target.activityId,
    startDate: schedule.startDate,
    endDate: schedule.endDate,
    usesTypedDateRange: schedule.usesTypedDateRange,
    typedDateSpanTooLong: schedule.typedDateSpanTooLong,
    isBlocks: context.isBlocks,
    isDays: context.isDays,
    isExternal: schedule.isExternal,
    validDaysOver: schedule.validDaysOver,
    spanFitsDateDomain: schedule.spanFitsDateDomain,
    spanLimitedByDateDomain: schedule.spanLimitedByDateDomain,
    maximumDaysOver: schedule.maximumDaysOver,
    daysOfWork: schedule.daysOfWork,
    hoursPerDay: schedule.hoursPerDay,
    dateStyle: context.dateStyle,
    effHoursPerDay: schedule.effHoursPerDay,
    repeat:
      context.create && schedule.repeat !== 'none'
        ? {
            selection: schedule.repeat,
            until: schedule.repeatUntil,
            today: schedule.repeatToday,
            maximum: schedule.repeatUntilMaximum,
          }
        : null,
  }
}
