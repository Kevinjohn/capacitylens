import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  hasSpreadsheetFormulaPrefix,
  mapCsvHeaders,
  parseCsvText,
  parseCsvWorkingDays,
  resolveDefaultCsvColor,
  type CsvColumnName,
  type CsvImportEntity,
  type CsvParsedRow,
  type CsvRowOutcome,
} from '@capacitylens/shared/data/csvImport'
import { INTERNAL_CLIENT_NAME } from '@capacitylens/shared/data/internalClient'
import { canSeePrivateNames, type Role } from '@capacitylens/shared/domain/access'
import { normalizeCodeName, redactPrivateName } from '@capacitylens/shared/domain/privateNames'
import { isPresetColor } from '@capacitylens/shared/lib/color'
import { createId } from '@capacitylens/shared/lib/id'
import {
  MAX_NAME_LENGTH,
  MIN_NAME_CHARACTERS,
  countNameCharacters,
  countUnicodeCharacters,
  hasDisallowedChars,
  normalizeUserText,
} from '@capacitylens/shared/lib/strings'
import {
  EMPLOYMENT_TYPES,
  FULL_DAY_HOURS,
  RESOURCE_ENGAGEMENTS,
  type AppData,
  type Client,
  type Discipline,
  type EmploymentType,
  type Project,
  type Resource,
  type ResourceEngagement,
  type Weekday,
} from '@capacitylens/shared/types/entities'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { AuditService } from '#services/audit_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { ProductRowService, type ProductRows } from '#services/product_row_service'
import { StateRepositoryService } from '#services/state_repository_service'
import EntityNotFoundException from '#exceptions/entity_not_found_exception'
import ImportSnapshotStaleException from '#exceptions/import_snapshot_stale_exception'
import InvalidImportException from '#exceptions/invalid_import_exception'

/** One row outcome returned by a CSV dry-run preview. */
export interface CsvPreviewRow {
  rowNumber: number
  label: string
  outcome: CsvRowOutcome
  reason: string | null
}

/** Dry-run summary for a CSV import request. */
export interface CsvImportPreview {
  entity: CsvImportEntity
  baseRevision: number
  totalRows: number
  counts: {
    create: number
    skip: number
    error: number
    disciplines: number
  }
  ignoredHeaders: string[]
  rows: CsvPreviewRow[]
}

/** Result returned after applying a validated CSV import. */
export interface CsvImportResult {
  entity: CsvImportEntity
  created: number
  skipped: number
  disciplinesCreated: number
  changed: boolean
  revision: number
}

interface CsvImportPlan {
  ignoredHeaders: string[]
  previewRows: CsvPreviewRow[]
  counts: CsvImportPreview['counts']
  inserts: ProductRows
}

interface CsvPlanInput {
  state: AppData
  companyId: string
  entity: CsvImportEntity
  csv: string
  role: Role
  now: string
}

interface TextCellResult {
  value: string | null
  error: string | null
}

const DEFAULT_WORKING_DAYS: readonly Weekday[] = [1, 2, 3, 4, 5]
const INSERT_ORDER = ['disciplines', 'resources', 'clients', 'projects'] as const

/** The name this role sees: a private client or project shows non-Owners its quoted code name. */
function resolveVisibleName(row: Client | Project, role: Role): string {
  return canSeePrivateNames(role) ? row.name : redactPrivateName(row).name
}

/** Match key for client and project names; the quotation marks around a code name are not data. */
function buildNameKey(name: string): string {
  return normalizeUserText(normalizeCodeName(name.normalize('NFC'))).toLowerCase()
}

function readCell(cells: readonly string[], index: number | undefined): string {
  if (index === undefined) return ''
  return cells[index] ?? ''
}

function validateTextCell(
  raw: string,
  options: { column: string; required: boolean; requireNameCharacters?: boolean }
): TextCellResult {
  if (raw.trim().length === 0) {
    return options.required
      ? { value: null, error: `Column "${options.column}" is required.` }
      : { value: '', error: null }
  }
  if (hasSpreadsheetFormulaPrefix(raw)) {
    return {
      value: null,
      error: `Column "${options.column}" looks like a spreadsheet formula (starts with =, +, - or @). Remove the leading character before importing.`,
    }
  }
  const canonical = raw.normalize('NFC')
  if (hasDisallowedChars(canonical)) {
    return {
      value: null,
      error: `Column "${options.column}" contains unsupported characters.`,
    }
  }
  const normalized = normalizeUserText(canonical)
  if (normalized.length === 0) {
    return options.required
      ? { value: null, error: `Column "${options.column}" is required.` }
      : { value: '', error: null }
  }
  if (countUnicodeCharacters(normalized) > MAX_NAME_LENGTH) {
    return {
      value: null,
      error: `Column "${options.column}" exceeds ${MAX_NAME_LENGTH} characters.`,
    }
  }
  if (options.requireNameCharacters && countNameCharacters(normalized) < MIN_NAME_CHARACTERS) {
    return {
      value: null,
      error: `Column "${options.column}" needs at least ${MIN_NAME_CHARACTERS} letters or numbers.`,
    }
  }
  return { value: normalized, error: null }
}

function parseColorCell(raw: string): { value: string | null; error: string | null } {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return { value: null, error: null }
  const normalized = trimmed.toLowerCase()
  if (!isPresetColor(normalized)) {
    return {
      value: null,
      error: 'Column "colour" must be a preset hex colour (for example #2d75da).',
    }
  }
  return { value: normalized, error: null }
}

function parseChoiceCell<T extends string>(
  raw: string,
  options: { column: string; choices: readonly T[]; fallback: T }
): { value: T; error: string | null } {
  const trimmed = raw.trim().toLowerCase()
  if (trimmed.length === 0) return { value: options.fallback, error: null }
  const match = options.choices.find((choice) => choice === trimmed)
  if (!match) {
    return {
      value: options.fallback,
      error: `Column "${options.column}" must be one of: ${options.choices.join(', ')}.`,
    }
  }
  return { value: match, error: null }
}

function planPeopleRows(options: {
  rows: readonly CsvParsedRow[]
  columns: Partial<Record<CsvColumnName, number>>
  state: AppData
  companyId: string
  companyWorkingDays: readonly Weekday[]
  now: string
}): {
  previewRows: CsvPreviewRow[]
  resources: Resource[]
  disciplines: Discipline[]
} {
  const { rows, columns, state, companyId, companyWorkingDays, now } = options
  const existingNames = new Set(
    state.resources
      .filter((resource) => resource.kind === 'person' && typeof resource.name === 'string')
      .map((resource) => normalizeUserText((resource.name ?? '').normalize('NFC')).toLowerCase())
  )
  const seenNames = new Set<string>()
  const disciplinesByKey = Map.groupBy(state.disciplines, (discipline) =>
    normalizeUserText(discipline.name.normalize('NFC')).toLowerCase()
  )
  let nextSortOrder = state.disciplines.reduce(
    (highest, discipline) => Math.max(highest, discipline.sortOrder),
    -1
  )
  const existingPeopleCount = state.resources.filter(
    (resource) => resource.kind === 'person'
  ).length

  const previewRows: CsvPreviewRow[] = []
  const resources: Resource[] = []
  const disciplines: Discipline[] = []

  for (const row of rows) {
    const errors: string[] = []
    const nameResult = validateTextCell(readCell(row.cells, columns.name), {
      column: 'name',
      required: true,
      requireNameCharacters: true,
    })
    if (nameResult.error) errors.push(nameResult.error)
    const label = nameResult.value ?? (readCell(row.cells, columns.name).trim() || '(blank name)')

    if (nameResult.value) {
      const nameKey = nameResult.value.toLowerCase()
      if (existingNames.has(nameKey)) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label,
          outcome: 'skip',
          reason: 'Already exists in this company.',
        })
        continue
      }
      if (seenNames.has(nameKey)) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label,
          outcome: 'skip',
          reason: 'Duplicate name in this file.',
        })
        continue
      }
    }

    const jobTitleResult = validateTextCell(readCell(row.cells, columns.job_title), {
      column: 'job_title',
      required: false,
    })
    if (jobTitleResult.error) errors.push(jobTitleResult.error)

    const employmentResult = parseChoiceCell<EmploymentType>(
      readCell(row.cells, columns.employment_type),
      { column: 'employment_type', choices: EMPLOYMENT_TYPES, fallback: 'permanent' }
    )
    if (employmentResult.error) errors.push(employmentResult.error)

    const engagementResult = parseChoiceCell<ResourceEngagement>(
      readCell(row.cells, columns.engagement),
      { column: 'engagement', choices: RESOURCE_ENGAGEMENTS, fallback: 'studio' }
    )
    if (engagementResult.error) errors.push(engagementResult.error)

    const rawWorkingDays = readCell(row.cells, columns.working_days)
    let workingDays: Weekday[] = [...companyWorkingDays]
    if (rawWorkingDays.trim().length > 0) {
      const parsedDays = parseCsvWorkingDays(rawWorkingDays)
      if (!parsedDays) {
        errors.push(
          'Column "working_days" must list valid weekdays (for example Mon;Tue;Wed;Thu;Fri).'
        )
      } else {
        workingDays = parsedDays
      }
    }

    const disciplineResult = validateTextCell(readCell(row.cells, columns.discipline), {
      column: 'discipline',
      required: false,
      requireNameCharacters: true,
    })
    if (disciplineResult.error) errors.push(disciplineResult.error)
    const disciplineKey = (disciplineResult.value ?? '').toLowerCase()
    const matchedDisciplines = disciplinesByKey.get(disciplineKey) ?? []
    if (matchedDisciplines.length > 1) {
      errors.push(
        `More than one discipline is called "${disciplineResult.value}". Rename one before importing.`
      )
    }

    const colorResult = parseColorCell(readCell(row.cells, columns.colour))
    if (colorResult.error) errors.push(colorResult.error)

    if (errors.length > 0 || !nameResult.value) {
      previewRows.push({
        rowNumber: row.rowNumber,
        label,
        outcome: 'error',
        reason: errors.join(' '),
      })
      continue
    }

    let discipline = matchedDisciplines.at(0)
    if (disciplineResult.value && !discipline) {
      nextSortOrder += 1
      discipline = {
        ...NULLABLE_FIELDS.disciplines,
        id: createId(),
        companyId,
        name: disciplineResult.value,
        color: resolveDefaultCsvColor(state.disciplines.length + disciplines.length),
        sortOrder: nextSortOrder,
        createdAt: now,
        updatedAt: now,
      }
      disciplinesByKey.set(disciplineKey, [discipline])
      disciplines.push(discipline)
    }

    const color =
      colorResult.value ??
      (discipline?.color && isPresetColor(discipline.color) ? discipline.color : null) ??
      resolveDefaultCsvColor(existingPeopleCount + resources.length)

    seenNames.add(nameResult.value.toLowerCase())
    resources.push({
      ...NULLABLE_FIELDS.resources,
      id: createId(),
      companyId,
      kind: 'person',
      name: nameResult.value,
      jobTitle: jobTitleResult.value ?? '',
      disciplineId: discipline?.id ?? null,
      employmentType: employmentResult.value,
      engagement: engagementResult.value,
      workingHoursPerDay: FULL_DAY_HOURS,
      workingDays,
      halfDays: [],
      color,
      createdAt: now,
      updatedAt: now,
    })
    previewRows.push({
      rowNumber: row.rowNumber,
      label: nameResult.value,
      outcome: 'create',
      reason: null,
    })
  }

  return { previewRows, resources, disciplines }
}

function planClientRows(options: {
  rows: readonly CsvParsedRow[]
  columns: Partial<Record<CsvColumnName, number>>
  state: AppData
  companyId: string
  role: Role
  now: string
}): { previewRows: CsvPreviewRow[]; clients: Client[] } {
  const { rows, columns, state, companyId, role, now } = options
  // Match the names this role sees, so a preview never discloses a hidden real name.
  const ordinaryClients = state.clients.filter((client) => client.builtin !== true)
  const existingNames = new Set(
    ordinaryClients.map((client) => buildNameKey(resolveVisibleName(client, role)))
  )
  const seenNames = new Set<string>()

  const previewRows: CsvPreviewRow[] = []
  const clients: Client[] = []

  for (const row of rows) {
    const errors: string[] = []
    const nameResult = validateTextCell(readCell(row.cells, columns.name), {
      column: 'name',
      required: true,
      requireNameCharacters: true,
    })
    if (nameResult.error) errors.push(nameResult.error)
    const label = nameResult.value ?? (readCell(row.cells, columns.name).trim() || '(blank name)')

    if (nameResult.value) {
      const nameKey = buildNameKey(nameResult.value)
      if (nameKey === INTERNAL_CLIENT_NAME.toLowerCase()) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label,
          outcome: 'skip',
          reason: 'Built-in Internal client already exists.',
        })
        continue
      }
      if (existingNames.has(nameKey)) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label,
          outcome: 'skip',
          reason: 'Already exists in this company.',
        })
        continue
      }
      if (seenNames.has(nameKey)) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label,
          outcome: 'skip',
          reason: 'Duplicate name in this file.',
        })
        continue
      }
    }

    const colorResult = parseColorCell(readCell(row.cells, columns.colour))
    if (colorResult.error) errors.push(colorResult.error)

    if (errors.length > 0 || !nameResult.value) {
      previewRows.push({
        rowNumber: row.rowNumber,
        label,
        outcome: 'error',
        reason: errors.join(' '),
      })
      continue
    }

    seenNames.add(buildNameKey(nameResult.value))
    clients.push({
      ...NULLABLE_FIELDS.clients,
      id: createId(),
      companyId,
      name: nameResult.value,
      color: colorResult.value ?? resolveDefaultCsvColor(ordinaryClients.length + clients.length),
      builtin: null,
      createdAt: now,
      updatedAt: now,
    })
    previewRows.push({
      rowNumber: row.rowNumber,
      label: nameResult.value,
      outcome: 'create',
      reason: null,
    })
  }

  return { previewRows, clients }
}

function planProjectRows(options: {
  rows: readonly CsvParsedRow[]
  columns: Partial<Record<CsvColumnName, number>>
  state: AppData
  companyId: string
  role: Role
  now: string
}): { previewRows: CsvPreviewRow[]; projects: Project[] } {
  const { rows, columns, state, companyId, role, now } = options
  // Match the names this role sees, so private real names stay hidden.
  const clientsByName = Map.groupBy(state.clients, (client) =>
    buildNameKey(resolveVisibleName(client, role))
  )
  const existingProjects = new Set(
    state.projects.map(
      (project) => `${project.clientId}\0${buildNameKey(resolveVisibleName(project, role))}`
    )
  )
  const seenProjects = new Set<string>()

  const previewRows: CsvPreviewRow[] = []
  const projects: Project[] = []

  for (const row of rows) {
    const errors: string[] = []
    const nameResult = validateTextCell(readCell(row.cells, columns.name), {
      column: 'name',
      required: true,
      requireNameCharacters: true,
    })
    if (nameResult.error) errors.push(nameResult.error)

    const clientResult = validateTextCell(readCell(row.cells, columns.client), {
      column: 'client',
      required: true,
    })
    if (clientResult.error) errors.push(clientResult.error)

    const colorResult = parseColorCell(readCell(row.cells, columns.colour))
    if (colorResult.error) errors.push(colorResult.error)

    const label = nameResult.value ?? (readCell(row.cells, columns.name).trim() || '(blank name)')
    const namedClients = clientsByName.get(buildNameKey(clientResult.value ?? '')) ?? []
    const activeClients = namedClients.filter((client) => client.archivedAt === null)
    const matchedClient = activeClients.at(0) ?? namedClients.at(0)

    if (clientResult.value && !matchedClient) {
      errors.push(`Client "${clientResult.value}" was not found. Add or import clients first.`)
    } else if (activeClients.length > 1) {
      errors.push(
        `More than one active client is called "${clientResult.value}". Rename one before importing projects.`
      )
    } else if (matchedClient && matchedClient.archivedAt !== null) {
      errors.push(
        `Client "${clientResult.value}" is archived. Restore it before importing projects.`
      )
    }

    if (errors.length === 0 && nameResult.value && matchedClient) {
      const projectKey = `${matchedClient.id}\0${buildNameKey(nameResult.value)}`
      const projectLabel = `${nameResult.value} (${resolveVisibleName(matchedClient, role)})`
      if (existingProjects.has(projectKey)) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label: projectLabel,
          outcome: 'skip',
          reason: 'Already exists for this client.',
        })
        continue
      }
      if (seenProjects.has(projectKey)) {
        previewRows.push({
          rowNumber: row.rowNumber,
          label: projectLabel,
          outcome: 'skip',
          reason: 'Duplicate project in this file.',
        })
        continue
      }

      seenProjects.add(projectKey)
      const color =
        colorResult.value ??
        (isPresetColor(matchedClient.color) ? matchedClient.color : null) ??
        resolveDefaultCsvColor(state.projects.length + projects.length)
      projects.push({
        ...NULLABLE_FIELDS.projects,
        id: createId(),
        companyId,
        name: nameResult.value,
        clientId: matchedClient.id,
        color,
        createdAt: now,
        updatedAt: now,
      })
      previewRows.push({
        rowNumber: row.rowNumber,
        label: projectLabel,
        outcome: 'create',
        reason: null,
      })
      continue
    }

    previewRows.push({
      rowNumber: row.rowNumber,
      label,
      outcome: 'error',
      reason: errors.join(' '),
    })
  }

  return { previewRows, projects }
}

function buildCounts(
  previewRows: readonly CsvPreviewRow[],
  disciplinesCount: number
): CsvImportPreview['counts'] {
  let create = 0
  let skip = 0
  let error = 0
  for (const row of previewRows) {
    if (row.outcome === 'create') create += 1
    else if (row.outcome === 'skip') skip += 1
    else error += 1
  }
  return { create, skip, error, disciplines: disciplinesCount }
}

function planCsvImport(input: CsvPlanInput): CsvImportPlan {
  const parsed = parseCsvText(input.csv)
  if (parsed.kind === 'error') {
    throw new InvalidImportException(parsed.message)
  }
  const headerMap = mapCsvHeaders(input.entity, parsed.table.headers)
  if (headerMap.kind === 'error') {
    throw new InvalidImportException(headerMap.message)
  }
  const company = input.state.companies.at(0)
  if (!company) throw new EntityNotFoundException('Company not found.')
  const companyWorkingDays =
    company.workingDays && company.workingDays.length > 0
      ? company.workingDays
      : DEFAULT_WORKING_DAYS

  switch (input.entity) {
    case 'people': {
      const planned = planPeopleRows({
        rows: parsed.table.rows,
        columns: headerMap.columns,
        state: input.state,
        companyId: input.companyId,
        companyWorkingDays,
        now: input.now,
      })
      return {
        ignoredHeaders: headerMap.ignoredHeaders,
        previewRows: planned.previewRows,
        counts: buildCounts(planned.previewRows, planned.disciplines.length),
        inserts: { disciplines: planned.disciplines, resources: planned.resources },
      }
    }
    case 'clients': {
      const planned = planClientRows({
        rows: parsed.table.rows,
        columns: headerMap.columns,
        state: input.state,
        companyId: input.companyId,
        role: input.role,
        now: input.now,
      })
      return {
        ignoredHeaders: headerMap.ignoredHeaders,
        previewRows: planned.previewRows,
        counts: buildCounts(planned.previewRows, 0),
        inserts: { clients: planned.clients },
      }
    }
    case 'projects': {
      const planned = planProjectRows({
        rows: parsed.table.rows,
        columns: headerMap.columns,
        state: input.state,
        companyId: input.companyId,
        role: input.role,
        now: input.now,
      })
      return {
        ignoredHeaders: headerMap.ignoredHeaders,
        previewRows: planned.previewRows,
        counts: buildCounts(planned.previewRows, 0),
        inserts: { projects: planned.projects },
      }
    }
  }
}

/** Validates, previews and atomically applies additive CSV imports for one company. */
@inject()
export class CsvImportService {
  #stateRepository: StateRepositoryService
  #planningRevisions: PlanningRevisionService
  #productRows: ProductRowService
  #audit: AuditService

  constructor(
    stateRepository: StateRepositoryService,
    planningRevisions: PlanningRevisionService,
    productRows: ProductRowService,
    audit: AuditService
  ) {
    this.#stateRepository = stateRepository
    this.#planningRevisions = planningRevisions
    this.#productRows = productRows
    this.#audit = audit
  }

  /**
   * Validates a CSV payload against current company records without modifying storage and returns
   * row-by-row create, skip and error outcomes together with the current planning revision.
   */
  async previewCsvImport(
    trx: TransactionClientContract,
    input: { companyId: string; entity: CsvImportEntity; csv: string; role: Role }
  ): Promise<CsvImportPreview> {
    const state = await this.#stateRepository.readStateWithClient(trx, input.companyId, true)
    if (state.companies.length !== 1) throw new EntityNotFoundException('Company not found.')
    const baseRevision = await this.#planningRevisions.getPlanningRevision(trx, input.companyId)
    const plan = planCsvImport({
      state,
      companyId: input.companyId,
      entity: input.entity,
      csv: input.csv,
      role: input.role,
      now: new Date().toISOString(),
    })
    return {
      entity: input.entity,
      baseRevision,
      totalRows: plan.previewRows.length,
      counts: plan.counts,
      ignoredHeaders: plan.ignoredHeaders,
      rows: plan.previewRows,
    }
  }

  /**
   * Atomically inserts validated, non-duplicate rows from a CSV payload into one company.
   * Refuses stale revisions, malformed CSVs and files containing any row validation errors.
   */
  async applyCsvImport(
    trx: TransactionClientContract,
    input: {
      companyId: string
      entity: CsvImportEntity
      csv: string
      baseRevision: number
      actorId: string
      role: Role
    }
  ): Promise<CsvImportResult> {
    const state = await this.#stateRepository.readStateWithClient(trx, input.companyId, true)
    if (state.companies.length !== 1) throw new EntityNotFoundException('Company not found.')
    const revision = await this.#planningRevisions.getPlanningRevision(trx, input.companyId)
    if (revision !== input.baseRevision) {
      throw new ImportSnapshotStaleException(revision)
    }

    const plan = planCsvImport({
      state,
      companyId: input.companyId,
      entity: input.entity,
      csv: input.csv,
      role: input.role,
      now: new Date().toISOString(),
    })
    if (plan.counts.error > 0) {
      throw new InvalidImportException('Fix the validation errors in this CSV before importing.')
    }
    if (plan.counts.create === 0) {
      return {
        entity: input.entity,
        created: 0,
        skipped: plan.counts.skip,
        disciplinesCreated: 0,
        changed: false,
        revision,
      }
    }

    await this.#productRows.insertRows(trx, INSERT_ORDER, plan.inserts)
    await this.#audit.writeAudit(trx, {
      companyId: input.companyId,
      actorId: input.actorId,
      action: 'csvImport',
      entity: input.entity,
      entityId: input.companyId,
      fields: Object.keys(plan.inserts).filter(
        (key) => (plan.inserts[key as keyof ProductRows]?.length ?? 0) > 0
      ),
    })
    const nextRevision = await this.#planningRevisions.advancePlanningRevision(trx, input.companyId)
    return {
      entity: input.entity,
      created: plan.counts.create,
      skipped: plan.counts.skip,
      disciplinesCreated: plan.counts.disciplines,
      changed: true,
      revision: nextRevision,
    }
  }
}
