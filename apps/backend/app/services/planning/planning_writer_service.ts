import { inject } from '@adonisjs/core'
import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppData, ScopedEntityKey } from '@capacitylens/shared/types/entities'
import { cleanText } from '@capacitylens/shared/lib/strings'
import { fillNullableFields } from '@capacitylens/shared/types/nullableFields'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import Company from '#models/company'
import { productModels } from '#services/models/product_models'
import { rowAttributes } from '#services/models/row_attributes'
import { assertFrozenCompanyFields } from '#services/planning/entity_rules'
import { createServerRevision } from '#services/planning/server_timestamp'
import { requireExistingRow } from '#services/planning/writer'
import type { PlanningChangeSet } from '#services/planning/planning_change_set'
import { RowValidationService } from '#services/planning/row_validation_service'
import type { PlanningAccessGrant } from '#services/planning/access_grant'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'

/** Planning row writes in the caller's transaction. */
@inject()
export class PlanningWriterService {
  #rowValidation: RowValidationService

  constructor(rowValidation: RowValidationService) {
    this.#rowValidation = rowValidation
  }

  /**
   * The model row for a product row the company snapshot holds, bound to the caller's transaction.
   * The snapshot was read in this transaction and follows each write, so it is the stored row, and
   * `merge(...).save()` writes the changed columns without reading the row again.
   */
  snapshotRow(model: LucidModel, row: object, trx: TransactionClientContract): LucidRow {
    const stored = new model()
    stored.fill(rowAttributes(model, row))
    // What Lucid does for a fetched row: these attributes are the stored state, not a new row.
    stored.$hydrateOriginals()
    stored.$isPersisted = true
    stored.$isLocal = false
    return stored.useTransaction(trx)
  }

  /**
   * Persists one prepared row in the caller's transaction and applies it to the unprojected company
   * snapshot, so later compound entries validate against it. `writeEntity` prepares the row.
   */
  async writeRow<K extends ScopedEntityKey>({
    changes,
    table,
    row,
    existing,
  }: {
    changes: PlanningChangeSet
    table: K
    row: AppData[K][number]
    existing: AppData[K][number] | undefined
  }): Promise<AppData[K][number]> {
    const model: LucidModel = productModels[table]
    if (existing) {
      await this.snapshotRow(model, existing, changes.trx).merge(rowAttributes(model, row)).save()
      changes.update(table, existing, row)
    } else {
      await model.create(rowAttributes(model, row), { client: changes.trx })
      changes.insert(table, row)
    }
    return row
  }

  /**
   * Validates allowed settings and mutates the supplied complete company state after writing.
   * The caller owns rollback and no-change detection.
   */
  async updateSettings(
    changes: PlanningChangeSet,
    fields: Record<string, unknown>,
    accessGrant: PlanningAccessGrant
  ) {
    if (Object.hasOwn(fields, 'capacityOverviewAccess') && !isOwnerOrAdmin(accessGrant.role)) {
      throw new PlanningAuthorizationException('This setting requires an Owner or Admin.')
    }
    const existing = requireExistingRow(changes.data, 'companies', changes.companyId)
    const candidate = { ...existing, ...fields }
    assertFrozenCompanyFields(fields, candidate, existing)
    const now = createServerRevision(existing.updatedAt)
    candidate.updatedAt = now
    const validated = await this.#rowValidation.validateRow('companies', candidate)
    validated.name = cleanText(validated.name)
    // Vine drops a null field from its output; the stored column becomes null, so the copy must too.
    fillNullableFields('companies', validated)
    await this.snapshotRow(Company, existing, changes.trx)
      .merge(rowAttributes(Company, validated))
      .save()
    changes.update('companies', existing, validated)
  }
}
