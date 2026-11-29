// Builders for the repeating-allocation advisory specs: drafts, resources and the advisory call
// against a Monday-to-Friday company week.
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import type {
  Allocation,
  Closure,
  Resource,
  TimeOff,
  Weekday,
} from '@capacitylens/shared/types/entities'
import { resolveEffectiveWorkingWeek } from '@capacitylens/shared/lib/effectiveWorkingWeek'
import type { RepeatExpansionInput } from '@capacitylens/shared/lib/repeatingOccurrences'
import { buildRepeatingAllocationAdvisory } from '#services/planning/repeat_advisory'

export type AllocationDraft = Pick<
  Allocation,
  'resourceId' | 'activityId' | 'startDate' | 'endDate' | 'hoursPerDay' | 'status'
> &
  Partial<Pick<Allocation, 'note' | 'ignoreWorkingDays'>>

interface RepeatExpansionTestInput {
  schedulingMode: RepeatExpansionInput['schedulingMode']
  daysOver: number
  resource?: ReturnType<typeof resourceContext> | undefined
  companyWorkingDays?: Weekday[] | undefined
}

interface RepeatingAllocationAdvisoryTestInput {
  resource: Resource
  existingLoad: readonly AllocationDraft[]
  timeOff: TimeOff[]
  proposedDrafts: readonly AllocationDraft[]
  closures: Closure[]
}

export const baseDraft = (overrides: Partial<AllocationDraft> = {}): AllocationDraft => ({
  resourceId: 'r1',
  activityId: 'activity',
  startDate: '2027-01-31',
  endDate: '2027-02-02',
  hoursPerDay: 8,
  status: 'confirmed',
  note: 'Keep me',
  ignoreWorkingDays: false,
  ...overrides,
})

type TestRepeatResource = RepeatExpansionInput['resource'] & { workingDays: Weekday[] }

const resourceContext = (overrides: Partial<TestRepeatResource> = {}): TestRepeatResource => ({
  id: 'r1',
  kind: 'person',
  workingDays: [1, 2, 3, 4, 5],
  ...overrides,
})

export const repeatContext = ({
  schedulingMode,
  daysOver,
  resource = resourceContext(),
  companyWorkingDays = [1, 2, 3, 4, 5],
}: RepeatExpansionTestInput): RepeatExpansionInput => ({
  schedulingMode,
  daysOver,
  resource,
  effectiveWeek: resolveEffectiveWorkingWeek(resource, companyWorkingDays),
})

export const fullResource = (
  overrides: Partial<Resource> = { ...NULLABLE_FIELDS.resources }
): Resource => ({
  ...NULLABLE_FIELDS.resources,
  id: 'r1',
  companyId: 'a1',
  createdAt: 't',
  updatedAt: 't',
  kind: 'person',
  name: 'Person',
  jobTitle: 'Designer',
  employmentType: 'permanent',
  engagement: 'studio' as const,
  workingHoursPerDay: 8,
  workingDays: [1, 2, 3, 4, 5],
  halfDays: [],
  color: '#111111',
  ...overrides,
})

export const repeatingAllocationAdvisory = ({
  resource,
  existingLoad,
  timeOff,
  proposedDrafts,
  closures,
}: RepeatingAllocationAdvisoryTestInput) =>
  buildRepeatingAllocationAdvisory({
    resource,
    existingLoad,
    timeOff,
    proposedDrafts,
    effectiveWeek: resolveEffectiveWorkingWeek(resource, [1, 2, 3, 4, 5]),
    closures,
  })
