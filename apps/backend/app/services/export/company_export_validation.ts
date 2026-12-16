import type { AppDataKey } from '@capacitylens/shared/types/entities'
import { ENTITY_FIELDS } from '@capacitylens/shared/types/entityFields'
import type { FieldSpec } from '@capacitylens/shared/types/entityFields'
import { findFieldProblem } from '#services/planning/rules/entity_field_rules'
import type { RowRuleContext } from '#services/planning/rules/entity_field_rules'
import { validateDateRange } from '@capacitylens/shared/lib/integrity'
import { parseResourceAvatarUrl } from '#services/planning/rules/resource_avatar_url'
import { areHalfDaysWithinWorkingDays } from '#services/planning/rules/resource_working_pattern'
import {
  getResourceKindRule,
  holdsFixedValue,
  listFixedFields,
} from '#services/planning/rules/resource_kind'
import type { KindUnusedField } from '#services/planning/rules/resource_kind'
import type { Weekday } from '@capacitylens/shared/types/entities'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { assert, fail, hasOwn } from '#services/export/company_export_errors'
import type { Row } from '#services/export/company_export_fields'

// Each field's own rule comes from the entity field table (`findFieldProblem`). This module keeps
// only the rules that join fields of one row: kind-dependent resource fields, the Internal client's
// privacy, activity references and date ranges.

// The import keeps accepting placeholder favourites written by earlier releases.
/** The import's unused-field refusals, in the order it checks them. */
const UNUSED_FIELD_REFUSALS: ReadonlyArray<[KindUnusedField, string]> = [
  ['projectId', 'only a placeholder may be bound to a project'],
  ['avatarUrl', 'only a person may have an avatar URL'],
  ['firstAvailableDate', 'only a person may have availability dates'],
  ['lastAvailableDate', 'only a person may have availability dates'],
  ['disciplineId', 'is not used by external resources'],
]

function assertResourceRow(row: Row, path: string): void {
  const workingDays = row.workingDays as Weekday[]
  const halfDays = row.halfDays as Weekday[]
  assert(
    areHalfDaysWithinWorkingDays(workingDays, halfDays),
    `${path}.halfDays`,
    'must be a subset of workingDays'
  )
  const rule = getResourceKindRule(row.kind)
  // The field check above accepted the kind, so every row has a rule.
  if (!rule) return
  if (rule.requiresName) assert(row.name !== null, `${path}.name`, 'is required')
  for (const [field, refusal] of UNUSED_FIELD_REFUSALS) {
    if (rule.unused.includes(field)) assert(row[field] === null, `${path}.${field}`, refusal)
  }
  if (row.kind === 'person' && row.avatarUrl !== null) {
    assert(
      parseResourceAvatarUrl(row.avatarUrl) === row.avatarUrl,
      `${path}.avatarUrl`,
      'must be a canonical credential-free HTTPS URL'
    )
  }
  const mismatched = listFixedFields(rule).filter(
    (field) => !holdsFixedValue(rule, field, row[field])
  )
  if (row.kind === 'placeholder') {
    assert(
      !mismatched.includes('engagement'),
      `${path}.engagement`,
      'must be studio for a placeholder'
    )
    assert(
      mismatched.length === 0,
      path,
      'placeholder working pattern must use its canonical default'
    )
  }
  if (row.kind === 'external') {
    assert(
      mismatched.length === 0,
      path,
      'external resource must use its canonical capacity defaults'
    )
  }
}

function assertClientRow(row: Row, path: string): void {
  if (row.builtin === true) {
    assert(
      (row.isPrivate === null || row.isPrivate === false) && row.codeName === null,
      path,
      'Internal must remain public and have no code name'
    )
  }
}

function assertActivityRow(row: Row, path: string): void {
  assert(
    row.kind === 'project'
      ? row.projectId !== null
      : row.projectId === null && row.phaseId === null,
    path,
    'activity kind and project/phase references do not agree'
  )
}

const assertDateRange = (label: string) => (row: Row, path: string) => {
  assert(
    validateDateRange(row.startDate as never, row.endDate as never).ok,
    path,
    `${label} date range is invalid`
  )
}

/** The rules that join fields of one row, for the tables that have any. */
const rowRules: Partial<Record<AppDataKey, (row: Row, path: string) => void>> = {
  resources: assertResourceRow,
  clients: assertClientRow,
  activities: assertActivityRow,
  allocations: assertDateRange('allocation'),
  timeOff: assertDateRange('time-off'),
  closures: assertDateRange('closure'),
}

/**
 * Checks every field of one row against the entity field table, then the rules that join its
 * fields, without coercing or mutating the row.
 *
 * @throws InvalidImportException naming the first invalid field.
 */
export function assertRow(
  key: AppDataKey,
  input: unknown,
  path: string,
  options: { redacted: boolean }
): asserts input is Row {
  assert(isRecord(input), path, 'must be an object')
  const row = input
  const specs: Record<string, FieldSpec> = ENTITY_FIELDS[key]
  for (const field of Object.keys(specs)) {
    assert(hasOwn(row, field) && row[field] !== undefined, `${path}.${field}`, 'is required')
  }
  const context: RowRuleContext = {
    externalResource: key === 'resources' && row.kind === 'external',
    builtinClient: key === 'clients' && row.builtin === true,
    quotedCodeName: options.redacted && row.isPrivate === true,
  }
  for (const [field, spec] of Object.entries(specs)) {
    const problem = findFieldProblem(field, spec, row[field], context)
    if (problem) fail(`${path}.${field}`, problem.message)
  }
  rowRules[key]?.(row, path)
}
