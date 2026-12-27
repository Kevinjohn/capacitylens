import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  E_SPREADSHEET_HEADERS,
  E_SPREADSHEET_MALFORMED,
  E_SPREADSHEET_TOO_LARGE,
  E_SPREADSHEET_VALIDATION,
  defineImporter,
  formatCsvRow,
  hasFormulaPrefix,
  parseCsvText,
  type ClassifyDecision,
  type SpreadsheetLimits,
} from '@kevinjohn/adonisjs-simple-spreadsheet'
import {
  CSV_MAX_BYTES,
  CSV_MAX_COLUMNS,
  CSV_MAX_ROWS,
  parseCsvWorkingDays,
  resolveDefaultCsvColor,
  type CsvImportEntity,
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

/** CSV text from a JSON request, or the bytes of an uploaded CSV or `.xlsx` file. */
type SpreadsheetSource = string | Buffer

/** One row outcome returned by a spreadsheet dry-run preview. */
export interface CsvPreviewRow {
  rowNumber: number
  label: string
  outcome: CsvRowOutcome
  reason: string | null
}

/** Dry-run summary for a spreadsheet import request. */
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

/** Result returned after applying a validated spreadsheet import. */
export interface CsvImportResult {
  entity: CsvImportEntity
  created: number
  skipped: number
  disciplinesCreated: number
  changed: boolean
  revision: number
}

interface TextCellResult {
  value: string | null
  error: string | null
}

interface PeopleContext {
  companyId: string
  companyWorkingDays: readonly Weekday[]
  now: string
  existingNames: Set<string>
  seenNames: Set<string>
  disciplinesByKey: Map<string, Discipline[]>
  existingDisciplinesCount: number
  existingPeopleCount: number
  nextSortOrder: number
  createdResourcesCount: number
  disciplines: Discipline[]
}

interface ClientContext {
  companyId: string
  now: string
  existingNames: Set<string>
  seenNames: Set<string>
  ordinaryClientsCount: number
  createdClientsCount: number
}

interface ProjectContext {
  companyId: string
  role: Role
  now: string
  clientsByName: Map<string, Client[]>
  existingProjects: Set<string>
  seenProjects: Set<string>
  existingProjectsCount: number
  createdProjectsCount: number
}

const DEFAULT_WORKING_DAYS: readonly Weekday[] = [1, 2, 3, 4, 5]
const INSERT_ORDER = ['disciplines', 'resources', 'clients', 'projects'] as const
const EMPTY_DATA_ROWS_MESSAGE =
  'This file has a header row but no data rows. Add at least one row below it.'

const XLSX_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04])

const SPREADSHEET_LIMITS: SpreadsheetLimits = {
  maxBytes: CSV_MAX_BYTES,
  maxRows: CSV_MAX_ROWS,
  maxColumns: CSV_MAX_COLUMNS,
  maxUncompressedBytes: 10 * 1024 * 1024,
  maxCompressionRatio: 100,
  maxEntries: 128,
  maxSharedStrings: 50_000,
}

/**
 * Marks a formula-like cell with a leading apostrophe instead of failing its row, so a record that
 * already exists is skipped whatever its other columns hold. `validateTextCell` refuses the marked
 * cell in a row that would be created; the choice, day and colour checks refuse it by value.
 */
const CHECKED_AFTER_SKIP = { formulaHandling: 'escape' } as const

/** The name this role sees: a private client or project shows non-Owners its quoted code name. */
function resolveVisibleName(row: Client | Project, role: Role): string {
  return canSeePrivateNames(role) ? row.name : redactPrivateName(row).name
}

/** Match key for client and project names; the quotation marks around a code name are not data. */
function buildNameKey(name: string): string {
  return normalizeUserText(normalizeCodeName(name.normalize('NFC'))).toLowerCase()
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
  if (raw.startsWith("'") && hasFormulaPrefix(raw.slice(1))) {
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

/**
 * Refuses a CSV row wider than the header, even by an empty cell, because an unquoted comma may
 * have shifted its values. Blank rows are ignored, including those whose empty cells are quoted;
 * the other rows keep their line numbers. A workbook's cells cannot shift, so it passes unchanged.
 */
function prepareSource(source: SpreadsheetSource): SpreadsheetSource {
  if (typeof source !== 'string' && source.subarray(0, 4).equals(XLSX_SIGNATURE)) return source
  const records = parseCsvText(source.toString(), { limits: SPREADSHEET_LIMITS })
  const rows = records.filter(({ cells }) => cells.some((cell) => cell.trim().length > 0))
  const headerCount = rows.at(0)?.cells.length ?? 0
  const shifted = rows.find(({ cells }) => cells.length > headerCount)
  if (shifted) {
    throw new InvalidImportException(
      `Row ${shifted.rowNumber} has more columns than the header row. Put double quotes around any value that contains a comma, and remove any extra commas at the end of the row.`
    )
  }
  if (rows.length === records.length) return source

  let line = 1
  return rows
    .map(({ rowNumber, cells }) => {
      const row = formatCsvRow(cells, { formulaHandling: 'allow' })
      const gap = '\n'.repeat(rowNumber - line)
      line = rowNumber + row.split('\n').length - 1
      return gap + row
    })
    .join('')
}

function rethrowImportError(error: unknown): never {
  if (
    error instanceof E_SPREADSHEET_MALFORMED ||
    error instanceof E_SPREADSHEET_HEADERS ||
    error instanceof E_SPREADSHEET_TOO_LARGE ||
    error instanceof E_SPREADSHEET_VALIDATION
  ) {
    throw new InvalidImportException(error.message)
  }
  throw error
}

const peopleImporter = defineImporter({
  columns: {
    name: { required: true, aliases: ['Full Name', 'Person', 'Person Name'] },
    job_title: { ...CHECKED_AFTER_SKIP, aliases: ['Role', 'Title', 'Position'] },
    employment_type: {
      ...CHECKED_AFTER_SKIP,
      aliases: ['Employment', 'Contract', 'Contract Type'],
    },
    engagement: CHECKED_AFTER_SKIP,
    working_days: { ...CHECKED_AFTER_SKIP, aliases: ['Work Days', 'Days'] },
    discipline: { ...CHECKED_AFTER_SKIP, aliases: ['Team', 'Department'] },
    colour: { ...CHECKED_AFTER_SKIP, aliases: ['Color'] },
  },
  formats: ['csv', 'xlsx'],
  limits: SPREADSHEET_LIMITS,
  formulaHandling: 'reject',
  labelFor: (raw) => raw.name.trim() || '(blank name)',
  classify(raw, context: PeopleContext): ClassifyDecision<Resource> {
    const errors: string[] = []
    const nameResult = validateTextCell(raw.name, {
      column: 'name',
      required: true,
      requireNameCharacters: true,
    })
    if (nameResult.error) errors.push(nameResult.error)
    const label = nameResult.value ?? (raw.name.trim() || '(blank name)')

    if (nameResult.value) {
      const nameKey = nameResult.value.toLowerCase()
      if (context.existingNames.has(nameKey)) {
        return { kind: 'skip', label, reason: 'Already exists in this company.' }
      }
      if (context.seenNames.has(nameKey)) {
        return { kind: 'skip', label, reason: 'Duplicate name in this file.' }
      }
    }

    const jobTitleResult = validateTextCell(raw.job_title, {
      column: 'job_title',
      required: false,
    })
    if (jobTitleResult.error) errors.push(jobTitleResult.error)

    const employmentResult = parseChoiceCell<EmploymentType>(raw.employment_type, {
      column: 'employment_type',
      choices: EMPLOYMENT_TYPES,
      fallback: 'permanent',
    })
    if (employmentResult.error) errors.push(employmentResult.error)

    const engagementResult = parseChoiceCell<ResourceEngagement>(raw.engagement, {
      column: 'engagement',
      choices: RESOURCE_ENGAGEMENTS,
      fallback: 'studio',
    })
    if (engagementResult.error) errors.push(engagementResult.error)

    let workingDays: Weekday[] = [...context.companyWorkingDays]
    if (raw.working_days.trim().length > 0) {
      const parsedDays = parseCsvWorkingDays(raw.working_days)
      if (!parsedDays) {
        errors.push(
          'Column "working_days" must list valid weekdays (for example Mon;Tue;Wed;Thu;Fri).'
        )
      } else {
        workingDays = parsedDays
      }
    }

    const disciplineResult = validateTextCell(raw.discipline, {
      column: 'discipline',
      required: false,
      requireNameCharacters: true,
    })
    if (disciplineResult.error) errors.push(disciplineResult.error)
    const disciplineKey = (disciplineResult.value ?? '').toLowerCase()
    const matchedDisciplines = context.disciplinesByKey.get(disciplineKey) ?? []
    if (matchedDisciplines.length > 1) {
      errors.push(
        `More than one discipline is called "${disciplineResult.value}". Rename one before importing.`
      )
    }

    const colorResult = parseColorCell(raw.colour)
    if (colorResult.error) errors.push(colorResult.error)

    if (errors.length > 0 || !nameResult.value) {
      return { kind: 'error', label, reason: errors.join(' ') }
    }

    let discipline = matchedDisciplines.at(0)
    if (disciplineResult.value && !discipline) {
      context.nextSortOrder += 1
      discipline = {
        ...NULLABLE_FIELDS.disciplines,
        id: createId(),
        companyId: context.companyId,
        name: disciplineResult.value,
        color: resolveDefaultCsvColor(
          context.existingDisciplinesCount + context.disciplines.length
        ),
        sortOrder: context.nextSortOrder,
        createdAt: context.now,
        updatedAt: context.now,
      }
      context.disciplinesByKey.set(disciplineKey, [discipline])
      context.disciplines.push(discipline)
    }

    const color =
      colorResult.value ??
      (discipline?.color && isPresetColor(discipline.color) ? discipline.color : null) ??
      resolveDefaultCsvColor(context.existingPeopleCount + context.createdResourcesCount)

    context.seenNames.add(nameResult.value.toLowerCase())
    context.createdResourcesCount += 1

    return {
      kind: 'create',
      label: nameResult.value,
      value: {
        ...NULLABLE_FIELDS.resources,
        id: createId(),
        companyId: context.companyId,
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
        createdAt: context.now,
        updatedAt: context.now,
      },
    }
  },
})

const clientsImporter = defineImporter({
  columns: {
    name: { required: true, aliases: ['Client', 'Client Name'] },
    colour: { ...CHECKED_AFTER_SKIP, aliases: ['Color'] },
  },
  formats: ['csv', 'xlsx'],
  limits: SPREADSHEET_LIMITS,
  formulaHandling: 'reject',
  labelFor: (raw) => raw.name.trim() || '(blank name)',
  classify(raw, context: ClientContext): ClassifyDecision<Client> {
    const errors: string[] = []
    const nameResult = validateTextCell(raw.name, {
      column: 'name',
      required: true,
      requireNameCharacters: true,
    })
    if (nameResult.error) errors.push(nameResult.error)
    const label = nameResult.value ?? (raw.name.trim() || '(blank name)')

    if (nameResult.value) {
      const nameKey = buildNameKey(nameResult.value)
      if (nameKey === INTERNAL_CLIENT_NAME.toLowerCase()) {
        return { kind: 'skip', label, reason: 'Built-in Internal client already exists.' }
      }
      if (context.existingNames.has(nameKey)) {
        return { kind: 'skip', label, reason: 'Already exists in this company.' }
      }
      if (context.seenNames.has(nameKey)) {
        return { kind: 'skip', label, reason: 'Duplicate name in this file.' }
      }
    }

    const colorResult = parseColorCell(raw.colour)
    if (colorResult.error) errors.push(colorResult.error)

    if (errors.length > 0 || !nameResult.value) {
      return { kind: 'error', label, reason: errors.join(' ') }
    }

    context.seenNames.add(buildNameKey(nameResult.value))
    const color =
      colorResult.value ??
      resolveDefaultCsvColor(context.ordinaryClientsCount + context.createdClientsCount)
    context.createdClientsCount += 1

    return {
      kind: 'create',
      label: nameResult.value,
      value: {
        ...NULLABLE_FIELDS.clients,
        id: createId(),
        companyId: context.companyId,
        name: nameResult.value,
        color,
        builtin: null,
        createdAt: context.now,
        updatedAt: context.now,
      },
    }
  },
})

const projectsImporter = defineImporter({
  columns: {
    name: { required: true, aliases: ['Project', 'Project Name'] },
    client: { required: true, aliases: ['Client Name'] },
    colour: { aliases: ['Color'] },
  },
  formats: ['csv', 'xlsx'],
  limits: SPREADSHEET_LIMITS,
  formulaHandling: 'reject',
  labelFor: (raw) => raw.name.trim() || '(blank name)',
  classify(raw, context: ProjectContext): ClassifyDecision<Project> {
    const errors: string[] = []
    const nameResult = validateTextCell(raw.name, {
      column: 'name',
      required: true,
      requireNameCharacters: true,
    })
    if (nameResult.error) errors.push(nameResult.error)

    const clientResult = validateTextCell(raw.client, {
      column: 'client',
      required: true,
    })
    if (clientResult.error) errors.push(clientResult.error)

    const colorResult = parseColorCell(raw.colour)
    if (colorResult.error) errors.push(colorResult.error)

    const label = nameResult.value ?? (raw.name.trim() || '(blank name)')
    const namedClients = context.clientsByName.get(buildNameKey(clientResult.value ?? '')) ?? []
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
      const projectLabel = `${nameResult.value} (${resolveVisibleName(matchedClient, context.role)})`
      if (context.existingProjects.has(projectKey)) {
        return { kind: 'skip', label: projectLabel, reason: 'Already exists for this client.' }
      }
      if (context.seenProjects.has(projectKey)) {
        return { kind: 'skip', label: projectLabel, reason: 'Duplicate project in this file.' }
      }

      context.seenProjects.add(projectKey)
      const color =
        colorResult.value ??
        (isPresetColor(matchedClient.color) ? matchedClient.color : null) ??
        resolveDefaultCsvColor(context.existingProjectsCount + context.createdProjectsCount)
      context.createdProjectsCount += 1

      return {
        kind: 'create',
        label: projectLabel,
        value: {
          ...NULLABLE_FIELDS.projects,
          id: createId(),
          companyId: context.companyId,
          name: nameResult.value,
          clientId: matchedClient.id,
          color,
          createdAt: context.now,
          updatedAt: context.now,
        },
      }
    }

    return { kind: 'error', label, reason: errors.join(' ') }
  },
})

function buildPeopleContext(state: AppData, companyId: string, now: string): PeopleContext {
  const company = state.companies.at(0)
  if (!company) throw new EntityNotFoundException('Company not found.')
  const companyWorkingDays =
    company.workingDays && company.workingDays.length > 0
      ? company.workingDays
      : DEFAULT_WORKING_DAYS

  return {
    companyId,
    companyWorkingDays,
    now,
    existingNames: new Set(
      state.resources
        .filter((resource) => resource.kind === 'person' && typeof resource.name === 'string')
        .map((resource) => normalizeUserText((resource.name ?? '').normalize('NFC')).toLowerCase())
    ),
    seenNames: new Set<string>(),
    disciplinesByKey: Map.groupBy(state.disciplines, (discipline) =>
      normalizeUserText(discipline.name.normalize('NFC')).toLowerCase()
    ),
    existingDisciplinesCount: state.disciplines.length,
    existingPeopleCount: state.resources.filter((resource) => resource.kind === 'person').length,
    nextSortOrder: state.disciplines.reduce(
      (highest, discipline) => Math.max(highest, discipline.sortOrder),
      -1
    ),
    createdResourcesCount: 0,
    disciplines: [],
  }
}

function buildClientContext(
  state: AppData,
  companyId: string,
  role: Role,
  now: string
): ClientContext {
  // Match the names this role sees, so a preview never discloses a hidden real name.
  const ordinaryClients = state.clients.filter((client) => client.builtin !== true)
  return {
    companyId,
    now,
    existingNames: new Set(
      ordinaryClients.map((client) => buildNameKey(resolveVisibleName(client, role)))
    ),
    seenNames: new Set<string>(),
    ordinaryClientsCount: ordinaryClients.length,
    createdClientsCount: 0,
  }
}

function buildProjectContext(
  state: AppData,
  companyId: string,
  role: Role,
  now: string
): ProjectContext {
  // Match the names this role sees, so private real names stay hidden.
  return {
    companyId,
    role,
    now,
    clientsByName: Map.groupBy(state.clients, (client) =>
      buildNameKey(resolveVisibleName(client, role))
    ),
    existingProjects: new Set(
      state.projects.map(
        (project) => `${project.clientId}\0${buildNameKey(resolveVisibleName(project, role))}`
      )
    ),
    seenProjects: new Set<string>(),
    existingProjectsCount: state.projects.length,
    createdProjectsCount: 0,
  }
}

/** Validates, previews and atomically applies additive CSV and Excel (.xlsx) imports for one company. */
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
   * Validates a CSV or `.xlsx` payload against current company records without modifying storage
   * and returns row-by-row create, skip and error outcomes together with the current planning
   * revision.
   */
  async previewCsvImport(
    trx: TransactionClientContract,
    input: { companyId: string; entity: CsvImportEntity; source: SpreadsheetSource; role: Role }
  ): Promise<CsvImportPreview> {
    const state = await this.#stateRepository.readStateWithClient(trx, input.companyId, true)
    if (state.companies.length !== 1) throw new EntityNotFoundException('Company not found.')
    const baseRevision = await this.#planningRevisions.getPlanningRevision(trx, input.companyId)
    const now = new Date().toISOString()

    try {
      const source = prepareSource(input.source)
      switch (input.entity) {
        case 'people': {
          const context = buildPeopleContext(state, input.companyId, now)
          const preview = await peopleImporter.preview(source, context)
          if (preview.totalRows === 0) throw new InvalidImportException(EMPTY_DATA_ROWS_MESSAGE)
          return {
            entity: input.entity,
            baseRevision,
            totalRows: preview.totalRows,
            counts: { ...preview.counts, disciplines: context.disciplines.length },
            ignoredHeaders: preview.ignoredHeaders,
            rows: preview.rows,
          }
        }
        case 'clients': {
          const context = buildClientContext(state, input.companyId, input.role, now)
          const preview = await clientsImporter.preview(source, context)
          if (preview.totalRows === 0) throw new InvalidImportException(EMPTY_DATA_ROWS_MESSAGE)
          return {
            entity: input.entity,
            baseRevision,
            totalRows: preview.totalRows,
            counts: { ...preview.counts, disciplines: 0 },
            ignoredHeaders: preview.ignoredHeaders,
            rows: preview.rows,
          }
        }
        case 'projects': {
          const context = buildProjectContext(state, input.companyId, input.role, now)
          const preview = await projectsImporter.preview(source, context)
          if (preview.totalRows === 0) throw new InvalidImportException(EMPTY_DATA_ROWS_MESSAGE)
          return {
            entity: input.entity,
            baseRevision,
            totalRows: preview.totalRows,
            counts: { ...preview.counts, disciplines: 0 },
            ignoredHeaders: preview.ignoredHeaders,
            rows: preview.rows,
          }
        }
      }
    } catch (error) {
      rethrowImportError(error)
    }
  }

  /**
   * Atomically inserts validated, non-duplicate rows from a CSV or `.xlsx` payload into one
   * company. Refuses stale revisions, malformed files and files containing any row validation
   * errors.
   */
  async applyCsvImport(
    trx: TransactionClientContract,
    input: {
      companyId: string
      entity: CsvImportEntity
      source: SpreadsheetSource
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

    const now = new Date().toISOString()
    let disciplinesCreated = 0
    let nextRevision = revision

    const commitInserts = async (inserts: ProductRows) => {
      await this.#productRows.insertRows(trx, INSERT_ORDER, inserts)
      await this.#audit.writeAudit(trx, {
        companyId: input.companyId,
        actorId: input.actorId,
        action: 'csvImport',
        entity: input.entity,
        entityId: input.companyId,
        fields: Object.keys(inserts).filter(
          (key) => (inserts[key as keyof ProductRows]?.length ?? 0) > 0
        ),
      })
      nextRevision = await this.#planningRevisions.advancePlanningRevision(trx, input.companyId)
    }

    try {
      const source = prepareSource(input.source)
      let applied: { created: number; skipped: number; changed: boolean }
      switch (input.entity) {
        case 'people': {
          const context = buildPeopleContext(state, input.companyId, now)
          applied = await peopleImporter.apply(source, context, async (resources) => {
            disciplinesCreated = context.disciplines.length
            await commitInserts({ disciplines: context.disciplines, resources: [...resources] })
          })
          break
        }
        case 'clients': {
          const context = buildClientContext(state, input.companyId, input.role, now)
          applied = await clientsImporter.apply(source, context, async (clients) => {
            await commitInserts({ clients: [...clients] })
          })
          break
        }
        case 'projects': {
          const context = buildProjectContext(state, input.companyId, input.role, now)
          applied = await projectsImporter.apply(source, context, async (projects) => {
            await commitInserts({ projects: [...projects] })
          })
          break
        }
      }

      if (applied.created === 0 && applied.skipped === 0) {
        throw new InvalidImportException(EMPTY_DATA_ROWS_MESSAGE)
      }

      return {
        entity: input.entity,
        created: applied.created,
        skipped: applied.skipped,
        disciplinesCreated,
        changed: applied.changed,
        revision: nextRevision,
      }
    } catch (error) {
      rethrowImportError(error)
    }
  }
}
