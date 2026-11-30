import { errors } from '@vinejs/vine'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import { ENTITY_FIELDS, type FieldSpec } from '@capacitylens/shared/types/entityFields'
import { findFieldProblem, type RowRuleContext } from '@capacitylens/shared/types/entityFieldRules'

/** Validates complete stored rows against their table's field specs. */
export class RowValidationService {
  /**
   * Checks one complete stored row against its table's field specs without coercing supplied scalar
   * values. Fields the table does not list, and listed fields holding null or nothing, are dropped
   * from the result.
   *
   * @throws Vine's validation error, naming every refused field in field order.
   */
  validateRow<K extends AppDataKey>(table: K, row: Record<string, unknown>): AppData[K][number] {
    // Only these row facts change a field rule.
    const context: RowRuleContext = {
      externalResource: table === 'resources' && row.kind === 'external',
      builtinClient: table === 'clients' && row.builtin === true,
    }
    const specs: Record<string, FieldSpec> = ENTITY_FIELDS[table]
    const validated: Record<string, unknown> = {}
    const refused: { message: string; rule: string; field: string }[] = []
    for (const [field, spec] of Object.entries(specs)) {
      const value = row[field]
      const problem = findFieldProblem(field, spec, value, context)
      if (problem) refused.push({ message: problem.message, rule: problem.rule, field })
      else if (value !== undefined && value !== null) validated[field] = value
    }
    if (refused.length > 0) throw new errors.E_VALIDATION_ERROR(refused)
    // The row was just validated against this table's field specs, which the compiler holds equal
    // to the entity interface, so it is a row of this table.
    return validated as unknown as AppData[K][number]
  }
}
