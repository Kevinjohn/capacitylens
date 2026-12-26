import type { HttpErrorBody, ProductErrorCode } from '@capacitylens/shared/api/httpErrors'
import type { Infer } from '@vinejs/vine/types'
import type { ArchiveImpact } from '@capacitylens/shared/domain/lifecycle'
import type { CapacityAdvisory } from '@capacitylens/shared/lib/capacity'
import type { RepeatingAllocationAdvisory } from '#services/planning/repeat_advisory'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import type { planningMutationValidator } from '#validators/planning'

// Planning wire contracts: inferred input types, receipts, refusal codes and the failure body.

/** The validated mutation body; the controller takes the route's company from `params`. */
export type PlanningMutationInput = Omit<Infer<typeof planningMutationValidator>, 'params'>
type SuppliedIntent = PlanningMutationInput['intent']
type SuppliedRepeat = Extract<
  SuppliedIntent,
  { operation: 'allocation.createGroup' | 'timeOff.repeat' }
>
/** An intent as executed. */
export type PlanningIntent =
  Exclude<SuppliedIntent, SuppliedRepeat> | (SuppliedRepeat & { occurrenceIds?: string[] })

/** A row paired with the collection it belongs to, one member per collection. */
export type ProjectedPlanningRow = {
  [Entity in AppDataKey]: { entity: Entity; row: AppData[Entity][number] }
}[AppDataKey]

export interface PlanningMutationSuccess {
  status: 'committed'
  mutationId: string
  /** The company revision advances exactly once for a committed mutation. */
  revision: number
  /** Rows this commit changed, as the writer may see them. Apply only on top of `revision - 1`. */
  changes: { upserts: ProjectedPlanningRow[]; removed: Array<{ entity: AppDataKey; id: string }> }
  /** Active descendants this archive hid, measured from the committed before-state. */
  archived?: ArchiveImpact
  /** Allocation create, update and duplicate: the saved row's capacity advisory. */
  advisory?: CapacityAdvisory
  /** Allocation createGroup: advisory counts over the occurrences it wrote. */
  repeatAdvisory?: RepeatingAllocationAdvisory
}

/** Product planning refusal codes; Kit codes retain their own contract. */
export const planningMutationErrorCodes = [
  'E_ACCOUNT_MEMBERSHIP_LOST',
  'E_AUTHORIZATION_DENIED',
  'E_STALE_REVISION',
  'E_MUTATION_ID_REUSED',
  'E_NO_CHANGE',
  'E_PLANNING_CONFLICT',
] as const satisfies readonly ProductErrorCode[]
export type PlanningMutationErrorCode = (typeof planningMutationErrorCodes)[number]

/** A planning mutation failure body; conflicts use HTTP 409. */
export type PlanningMutationFailure = HttpErrorBody
