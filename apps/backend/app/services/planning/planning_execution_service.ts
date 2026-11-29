import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { errors as vineErrors } from '@vinejs/vine'
import { DomainError } from '@capacitylens/shared/domain/errors'
import { LifecycleTransitionError } from '@capacitylens/shared/domain/lifecycle'
import type { AppData } from '@capacitylens/shared/types/entities'
import type { PlanningIntent, PlanningMutationSuccess } from '#validators/planning/contracts'
import type { PlanningAccessGrant } from '#services/planning/access_grant'
import type { WrittenRow } from '#services/planning/writer'
import { PlanningChangeSet } from '#services/planning/planning_change_set'
import type { RestorationIdentity } from '#services/planning/restoration_service'
import { RestorationService } from '#services/planning/restoration_service'
import type {
  PlanningIntentHandler,
  PlanningIntentHandlers,
  PlanningOperation,
} from '#services/planning/handlers/planning_intent_handler'
import { AllocationIntentService } from '#services/planning/handlers/allocation_intent_service'
import { CatalogueIntentService } from '#services/planning/handlers/catalogue_intent_service'
import { ResourceIntentService } from '#services/planning/handlers/resource_intent_service'
import { TimeOffIntentService } from '#services/planning/handlers/time_off_intent_service'
import { ClosureIntentService } from '#services/planning/handlers/closure_intent_service'
import { SettingsIntentService } from '#services/planning/handlers/settings_intent_service'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import PlanningOperationException from '#exceptions/planning_operation_exception'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'
import NoChangeException from '#exceptions/no_change_exception'
import EntityWriteException from '#exceptions/entity_write_exception'

/** One planning intent and the verified context it is applied in. */
export interface ExecutePlanningIntentOptions {
  trx: TransactionClientContract
  companyId: string
  intent: PlanningIntent
  accessGrant: PlanningAccessGrant
  /**
   * The mutable company snapshot: the whole company, or for a single-entity intent the rows
   * `resolveMutationScope` names. The caller keeps its own before-image.
   */
  data: AppData
  identity: RestorationIdentity
  /** The edited row's `updatedAt` when its form opened; only single-row updates check it. */
  expectedUpdatedAt?: string
}

/** What one executed intent did: its restoration handles and every product row it wrote. */
export interface PlanningExecution {
  restoration: PlanningMutationSuccess['restoration']
  written: WrittenRow[]
  /** The intent as committed: a repeat also names the occurrence ids the server minted. */
  intent: PlanningIntent
}

/** The answer of a refused write, for an error a handler or a shared rule raised. */
function toRefusal(error: unknown): unknown {
  if (error instanceof PlanningOperationException || error instanceof ValidationRefusalException) {
    return error
  }
  if (error instanceof EntityWriteException || error instanceof DomainError) {
    return new ValidationRefusalException(error.message)
  }
  if (error instanceof LifecycleTransitionError) {
    return error.code === 'already_inactive'
      ? new NoChangeException(error.message)
      : new ValidationRefusalException(error.message)
  }
  if (error instanceof vineErrors.E_VALIDATION_ERROR) {
    const first = error.messages[0]
    return new ValidationRefusalException(
      typeof first?.message === 'string' ? first.message : 'The operation is invalid.'
    )
  }
  return error
}

/** Planning intents applied in the caller's transaction, each through its operation's handler. */
@inject()
export class PlanningExecutionService {
  #handlers: PlanningIntentHandlers

  constructor(
    allocations: AllocationIntentService,
    catalogue: CatalogueIntentService,
    resources: ResourceIntentService,
    timeOff: TimeOffIntentService,
    closures: ClosureIntentService,
    settings: SettingsIntentService,
    restoration: RestorationService
  ) {
    this.#handlers = {
      'allocation.create': (intent, options) => allocations.create(intent, options),
      'allocation.createGroup': (intent, options) => allocations.createGroup(intent, options),
      'allocation.update': (intent, options) => allocations.update(intent, options),
      'allocation.reassign': (intent, options) => allocations.reassign(intent, options),
      'allocation.duplicate': (intent, options) => allocations.duplicate(intent, options),
      'allocation.delete': (intent, options) => allocations.delete(intent, options),
      'allocation.deleteGroup': (intent, options) => allocations.delete(intent, options),
      'catalogue.create': (intent, options) => catalogue.save(intent, options),
      'catalogue.update': (intent, options) => catalogue.save(intent, options),
      'catalogue.archive': (intent, options) => catalogue.transition(intent, options),
      'catalogue.restore': (intent, options) => catalogue.transition(intent, options),
      'catalogue.delete': (intent, options) => catalogue.delete(intent, options),
      'resource.create': (intent, options) => resources.save(intent, options),
      'resource.update': (intent, options) => resources.save(intent, options),
      'resource.archive': (intent, options) => resources.transition(intent, options),
      'resource.restore': (intent, options) => resources.transition(intent, options),
      'timeOff.create': (intent, options) => timeOff.create(intent, options),
      'timeOff.update': (intent, options) => timeOff.update(intent, options),
      'timeOff.repeat': (intent, options) => timeOff.repeat(intent, options),
      'timeOff.delete': (intent, options) => timeOff.delete(intent, options),
      'timeOff.deleteGroup': (intent, options) => timeOff.delete(intent, options),
      'closure.create': (intent, options) => closures.save(intent, options),
      'closure.update': (intent, options) => closures.save(intent, options),
      'closure.delete': (intent, options) => closures.delete(intent, options),
      'settings.update': (intent, options) => settings.update(intent, options),
      'planning.restoreGroup': async (intent, { changes }) => {
        await restoration.restoreGroup(changes, intent.restorationGroupId)
        return {
          restoration: { consumedGroupId: intent.restorationGroupId, replacementGroupId: null },
        }
      },
    }
  }

  /**
   * Applies one intent to the caller's transaction and mutable company snapshot.
   * The caller retains a separate before-image and owns rollback, revision, audit and commitment.
   * Typed allocation deletes return a new restoration group; restore returns the group it consumed.
   */
  async executePlanningIntent(options: ExecutePlanningIntentOptions): Promise<PlanningExecution> {
    const { companyId, intent, accessGrant, data, expectedUpdatedAt } = options
    if (!accessGrant.canWrite) {
      throw new PlanningAuthorizationException('Write access is required.')
    }
    if (!data.companies.some((row) => row.id === companyId)) {
      throw new ValidationRefusalException('The company was not found.')
    }
    if (!Object.hasOwn(this.#handlers, intent.operation)) {
      throw new PlanningAuthorizationException('This operation is unavailable.')
    }
    // The table holds the handler for this intent's own operation.
    const handle = this.#handlers[intent.operation] as PlanningIntentHandler<PlanningOperation>
    const changes = new PlanningChangeSet(options)
    try {
      const outcome = await handle(intent, { changes, accessGrant, expectedUpdatedAt })
      return {
        restoration: outcome.restoration ?? { consumedGroupId: null, replacementGroupId: null },
        written: changes.written,
        intent: outcome.committed ?? intent,
      }
    } catch (error) {
      throw toRefusal(error)
    }
  }
}
