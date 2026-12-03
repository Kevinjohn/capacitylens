import { countDaysInclusive, MAX_ISO_DATE } from '@capacitylens/shared/lib/dateMath'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { hasNoEffectiveWorkingDays } from '@capacitylens/shared/lib/workingWeek'
import { isAllocationAttributionAllowed } from '@capacitylens/shared/lib/integrity'
import {
  resolveBlockHoursPerDay,
  endDateForSpan,
  calculateHoursPerDay,
  MAX_SPAN_DAYS,
  calculateMaxSpanDays,
} from '@capacitylens/shared/lib/schedulingDays'
import type {
  Activity,
  AppData,
  Resource,
  SchedulingMode,
} from '@capacitylens/shared/types/entities'
import { FULL_DAY_HOURS, isExternalResource } from '@capacitylens/shared/types/entities'

import { m } from '@/i18n'
import type { Option } from '@/components/common/ui'
import { formatProjectLabel } from '@/components/common/projectOptions'
import { resolveResourceDisplayName } from '@/lib/metadata'
import { isResourceKindEnabled } from '@/lib/resourceGrouping'
import {
  resolveGroupKeyForKind,
  resolveGroupLabelForKind,
  sortGroupedOptions,
} from './activityOptions'
import type { EffectiveAllocationInput, InlineActivityOption } from './allocationDialogDraft'
/** Rounds seeded days to six decimal places to remove floating-point noise without changing useful fractions such as 0.5 or 0.125. */
export const roundDays = (dayCount: number) => Math.round(dayCount * 1e6) / 1e6
/** Sentinel choice for work without a project attribution. */
export const INTERNAL_PROJECT_SELECTION = '__allocation_internal__'
/** Sentinel choice for any project in the selected activity scope. */
export const ANY_PROJECT_SELECTION = '__allocation_any_project__'
/** Maps an activity to the project selector choice shown in the dialog. */
export function resolveProjectSelection(activity: Activity | undefined): string {
  if (isAllocationAttributionAllowed(activity?.kind)) return ANY_PROJECT_SELECTION
  if (activity?.kind === 'project' && activity.projectId) return activity.projectId
  return INTERNAL_PROJECT_SELECTION
}

/** Returns a project ID only when attribution is allowed for the chosen activity. */
export function resolveAttributedProject(
  activity: Activity | undefined,
  selection: string
): string | undefined {
  if (
    !isAllocationAttributionAllowed(activity?.kind) ||
    selection === INTERNAL_PROJECT_SELECTION ||
    selection === ANY_PROJECT_SELECTION
  ) {
    return undefined
  }
  return selection
}

/** Checks whether an activity belongs to the selected project or project-less activity scope. */
export function isActivityInProjectSelection(
  activity: Pick<Activity, 'kind'> & Partial<Pick<Activity, 'projectId'>>,
  selection: string
): boolean {
  if (selection === INTERNAL_PROJECT_SELECTION) return activity.kind === 'internal'
  if (selection === ANY_PROJECT_SELECTION) return activity.kind === 'allProjects'
  return (
    activity.kind === 'allProjects' ||
    (activity.kind === 'project' && activity.projectId === selection)
  )
}

/** Converts a selector choice into the activity kind and optional project scope. */
export function buildActivityScope(selection: string): {
  kind: Activity['kind']
  projectId?: string
} {
  if (selection === INTERNAL_PROJECT_SELECTION) return { kind: 'internal' }
  if (selection === ANY_PROJECT_SELECTION) return { kind: 'allProjects' }
  return { kind: 'project', projectId: selection }
}

/** Days/Blocks derive their span from the working week; hourly and external spans stay literal. */
export function hasWorkingSpan(resource: Resource | undefined, mode: SchedulingMode): boolean {
  return !!resource && !isExternalResource(resource) && (mode === 'blocks' || mode === 'days')
}

type BuildLiteralAllocationValuesOptions = {
  input: EffectiveAllocationInput
  external: boolean
  validDaysOver: boolean
}
function buildLiteralAllocationValues({
  input,
  external,
  validDaysOver,
}: BuildLiteralAllocationValuesOptions) {
  return {
    external,
    validDaysOver,
    spanFitsDateDomain: true,
    maximumDaysOver: MAX_SPAN_DAYS,
    spanLimitedByDateDomain:
      isValidISODate(input.startDate) &&
      countDaysInclusive(input.startDate, MAX_ISO_DATE) < MAX_SPAN_DAYS,
    endDate: input.endDate,
    hoursPerDay: external ? 0 : input.hoursPerDay,
  }
}

type BuildUnavailableWeekValuesOptions = {
  input: EffectiveAllocationInput
  external: boolean
  validDaysOver: boolean
}
function buildUnavailableWeekValues({
  input,
  external,
  validDaysOver,
}: BuildUnavailableWeekValuesOptions) {
  return {
    external,
    validDaysOver,
    spanFitsDateDomain: validDaysOver,
    maximumDaysOver: MAX_SPAN_DAYS,
    spanLimitedByDateDomain: false,
    endDate: input.endDate,
    hoursPerDay:
      input.mode === 'blocks'
        ? resolveBlockHoursPerDay(FULL_DAY_HOURS)
        : calculateHoursPerDay(input.daysOfWork, input.daysOver, FULL_DAY_HOURS),
  }
}

type BuildWorkingWeekValuesOptions = {
  input: EffectiveAllocationInput
  external: boolean
  validDaysOver: boolean
}
function buildWorkingWeekValues({ input, external, validDaysOver }: BuildWorkingWeekValuesOptions) {
  const { effectiveWeek, startDate, endDate, mode, daysOver, daysOfWork, ignoreWorkingDays } = input
  const spanOptions = {
    ...(effectiveWeek?.kind === 'days' ? { workingDays: effectiveWeek.days } : {}),
    ignoreWorkingDays,
  }
  // The native date field can hold a value outside the product's date domain (a five-digit year);
  // date arithmetic throws on one, so only a valid start derives a span.
  const validStart = isValidISODate(startDate)
  const maximumDaysOver = validStart ? calculateMaxSpanDays(startDate, spanOptions) : MAX_SPAN_DAYS
  const spanFitsDateDomain = validStart && validDaysOver && daysOver <= maximumDaysOver
  const spanEnd = validStart
    ? endDateForSpan(startDate, validDaysOver && spanFitsDateDomain ? daysOver : 1, spanOptions)
    : endDate
  const effective =
    mode === 'blocks'
      ? { endDate: spanEnd, hoursPerDay: resolveBlockHoursPerDay(FULL_DAY_HOURS) }
      : {
          endDate: spanEnd,
          hoursPerDay: calculateHoursPerDay(daysOfWork, daysOver, FULL_DAY_HOURS),
        }
  return {
    external,
    validDaysOver,
    spanFitsDateDomain,
    maximumDaysOver,
    spanLimitedByDateDomain:
      validStart && countDaysInclusive(startDate, MAX_ISO_DATE) < MAX_SPAN_DAYS,
    ...effective,
  }
}

/** Resolves effective dates and hours plus flags for invalid or excessive scheduling spans. */
export function buildEffectiveAllocationValues(input: EffectiveAllocationInput) {
  const { resource, effectiveWeek, mode, daysOver, ignoreWorkingDays } = input
  const external = !!resource && isExternalResource(resource)
  const validDaysOver = Number.isSafeInteger(daysOver) && daysOver >= 1 && daysOver <= MAX_SPAN_DAYS
  const usesWorkingSpan = hasWorkingSpan(resource, mode)
  if (!usesWorkingSpan) {
    return buildLiteralAllocationValues({
      input,
      external,
      validDaysOver,
    })
  }

  if (hasNoEffectiveWorkingDays(effectiveWeek, ignoreWorkingDays)) {
    // With no effective workdays, keep the seeded span quantity unchanged so unrelated edits cannot dilute stored work volume.
    return buildUnavailableWeekValues({
      input,
      external,
      validDaysOver,
    })
  }

  return buildWorkingWeekValues({
    input,
    external,
    validDaysOver,
  })
}

function describeResource(resource: Resource): string {
  let suffix = ''
  if (resource.kind === 'placeholder') suffix = m.form_allocation_resource_slot_suffix()
  if (resource.kind === 'external') suffix = m.form_allocation_resource_external_suffix()
  return `${resolveResourceDisplayName(resource)}${suffix}`
}

/** Lists the assignees the dialog offers, keeping the current one even when its kind is hidden. */
export function buildResourceOptions({
  resources,
  selectedResourceId,
  placeholdersEnabled,
  externalEnabled,
}: {
  resources: Resource[]
  selectedResourceId: string
  placeholdersEnabled: boolean
  externalEnabled: boolean
}): Option[] {
  return resources
    .filter(
      (resource) =>
        resource.id === selectedResourceId ||
        isResourceKindEnabled(resource, { placeholdersEnabled, externalEnabled })
    )
    .map((resource) => ({ value: resource.id, label: describeResource(resource) }))
}

/** Lists the project choices, locked to a placeholder's project when it has one. */
export function buildProjectOptions(
  data: Pick<AppData, 'clients' | 'projects'>,
  lockedProjectId: string | undefined
): Option[] {
  const clientNamesById = new Map(data.clients.map((client) => [client.id, client.name]))
  const projects = data.projects
    .filter((project) => lockedProjectId === undefined || project.id === lockedProjectId)
    .toSorted((left, right) => {
      const clientOrder = (clientNamesById.get(left.clientId) ?? '').localeCompare(
        clientNamesById.get(right.clientId) ?? '',
        undefined,
        { sensitivity: 'base' }
      )
      return (
        clientOrder ||
        left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }) ||
        left.id.localeCompare(right.id)
      )
    })
  return [
    {
      value: INTERNAL_PROJECT_SELECTION,
      label: m.form_allocation_project_internal(),
      disabled: lockedProjectId !== undefined,
    },
    {
      value: ANY_PROJECT_SELECTION,
      label: m.form_allocation_project_any(),
      disabled: lockedProjectId !== undefined,
    },
    ...projects.map((project, index) => {
      const clientName = clientNamesById.get(project.clientId)
      return {
        value: project.id,
        label: formatProjectLabel(project.name, clientName),
        separatorBefore: index === 0,
      }
    }),
  ]
}

/** Adds an inline-created activity to the options until the catalogue includes it. */
export function addInlineOption(
  baseOptions: Option[],
  inlineOption: InlineActivityOption | null,
  projectSelection: string
): Option[] {
  if (
    !inlineOption ||
    !isActivityInProjectSelection(inlineOption, projectSelection) ||
    baseOptions.some((option) => option.value === inlineOption.value)
  ) {
    return baseOptions
  }
  if (
    projectSelection === INTERNAL_PROJECT_SELECTION ||
    projectSelection === ANY_PROJECT_SELECTION
  ) {
    return sortGroupedOptions([...baseOptions, inlineOption])
  }
  return sortGroupedOptions([
    ...baseOptions,
    {
      ...inlineOption,
      groupKey: resolveGroupKeyForKind(inlineOption.kind),
      groupLabel: resolveGroupLabelForKind(inlineOption.kind),
    },
  ])
}
