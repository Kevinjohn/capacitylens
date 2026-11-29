import type { PlanningAccessGrant } from '#services/planning/access_grant'
import type { PlanningChangeSet } from '#services/planning/planning_change_set'
import type { PlanningIntent, PlanningMutationSuccess } from '#validators/planning/contracts'

/** The named kind of one planning intent. */
export type PlanningOperation = PlanningIntent['operation']

type IntentNaming<Intent, Operation> = Intent extends { operation: infer Named }
  ? Operation extends Named
    ? Intent
    : never
  : never

/** The intent shape that carries one of the given operations. */
export type IntentOf<Operation extends PlanningOperation> = IntentNaming<PlanningIntent, Operation>

/** What every intent handler writes with. */
export interface PlanningIntentOptions {
  /** Receives every row the intent writes. */
  changes: PlanningChangeSet
  accessGrant: PlanningAccessGrant
  /** The edited row's `updatedAt` when its form opened; only single-row updates check it. */
  expectedUpdatedAt?: string
}

/** What one handled intent reports beyond the rows it wrote. */
export interface PlanningIntentOutcome {
  /** The restoration group the intent consumed or created; neither when omitted. */
  restoration?: PlanningMutationSuccess['restoration']
  /** The intent as committed, when it differs from the one sent: a repeat names its minted ids. */
  committed?: PlanningIntent
}

/** Applies one intent of an operation to its change set. */
export type PlanningIntentHandler<Operation extends PlanningOperation> = (
  intent: IntentOf<Operation>,
  options: PlanningIntentOptions
) => Promise<PlanningIntentOutcome>

/** Exactly one handler for every planning operation. */
export type PlanningIntentHandlers = {
  [Operation in PlanningOperation]: PlanningIntentHandler<Operation>
}
