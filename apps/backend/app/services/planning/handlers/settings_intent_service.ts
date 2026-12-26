import { inject } from '@adonisjs/core'
import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import { cleanText } from '@capacitylens/shared/lib/strings'
import { fillNullableFields } from '@capacitylens/shared/types/nullableFields'
import Company from '#models/company'
import { rowAttributes } from '#services/models/row_attributes'
import { assertFrozenCompanyFields } from '#services/planning/entity_rules'
import { createServerRevision } from '#services/planning/server_timestamp'
import { requireExistingRow } from '#services/planning/writer'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
import { RowValidationService } from '#services/planning/row_validation_service'
import type {
  IntentOf,
  PlanningIntentOptions,
  PlanningIntentOutcome,
} from '#services/planning/handlers/planning_intent_handler'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'
import RecordChangedException from '#exceptions/record_changed_exception'

/** Company settings intents applied to the caller's change set. */
@inject()
export class SettingsIntentService {
  #writer: PlanningWriterService
  #rowValidation: RowValidationService

  constructor(writer: PlanningWriterService, rowValidation: RowValidationService) {
    this.#writer = writer
    this.#rowValidation = rowValidation
  }

  /**
   * Validates allowed settings and applies them to the company row of the snapshot after writing.
   * The caller owns rollback and no-change detection.
   */
  async update(
    intent: IntentOf<'settings.update'>,
    { changes, accessGrant, expectedUpdatedAt }: PlanningIntentOptions
  ): Promise<PlanningIntentOutcome> {
    const fields: Record<string, unknown> = intent.changes
    if (Object.hasOwn(fields, 'language')) {
      throw new PlanningAuthorizationException(
        'Changing company language requires an Owner with password confirmation.'
      )
    }
    if (Object.hasOwn(fields, 'capacityOverviewAccess') && !isOwnerOrAdmin(accessGrant.role)) {
      throw new PlanningAuthorizationException('This setting requires an Owner or Admin.')
    }
    const existing = requireExistingRow(changes.data, 'companies', changes.companyId)
    if (expectedUpdatedAt !== undefined && existing.updatedAt !== expectedUpdatedAt) {
      throw new RecordChangedException()
    }
    const candidate = { ...existing, ...fields }
    assertFrozenCompanyFields(fields, candidate, existing)
    const now = createServerRevision(existing.updatedAt, Date.now())
    candidate.updatedAt = now
    const validated = this.#rowValidation.validateRow('companies', candidate)
    validated.name = cleanText(validated.name)
    // Vine drops a null field from its output; the stored column becomes null, so the copy must too.
    fillNullableFields('companies', validated)
    await this.#writer
      .snapshotRow(Company, existing, changes.trx)
      .merge(rowAttributes(Company, validated))
      .save()
    changes.update('companies', existing, validated)
    return {}
  }
}
