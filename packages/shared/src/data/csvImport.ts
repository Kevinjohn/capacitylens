// Pure CSV parsing, header resolution, cell validation and template builders for additive
// CSV imports (people, clients and projects). Shared by the browser and server so file bounds,
// templates and parsing rules stay in one place.

import { PRESET_COLORS } from '../lib/color.js'
import { countUtf8Bytes } from '../lib/strings.js'
import type { Weekday } from '../types/entities.js'

/** Entities supported by the additive CSV importer, in the recommended import order. */
export const CSV_IMPORT_ENTITIES = ['people', 'clients', 'projects'] as const

/** One entity kind supported by CSV import. */
export type CsvImportEntity = (typeof CSV_IMPORT_ENTITIES)[number]

/** Maximum UTF-8 byte size accepted for a single CSV import payload (512 KiB). */
export const CSV_MAX_BYTES = 512 * 1024

/** Maximum number of data rows (excluding the header row) accepted in one CSV file. */
export const CSV_MAX_ROWS = 500

/** Maximum number of columns accepted in any row of a CSV file. */
export const CSV_MAX_COLUMNS = 32

/** One parsed data row with its 1-based physical line number in the CSV text. */
export interface CsvParsedRow {
  rowNumber: number
  cells: string[]
}

/** A parsed CSV table with its header cells and non-empty data rows. */
export interface CsvParsedTable {
  headers: string[]
  rows: CsvParsedRow[]
}

/** Machine-readable reason why raw CSV text could not be parsed. */
export type CsvParseErrorCode =
  | 'empty'
  | 'tooLarge'
  | 'tooManyRows'
  | 'tooManyColumns'
  | 'malformed'
  | 'missingHeader'
  | 'noDataRows'

/** Outcome of parsing raw CSV text. */
export type CsvParseResult =
  | { kind: 'ok'; table: CsvParsedTable }
  | { kind: 'error'; code: CsvParseErrorCode; message: string; rowNumber?: number }

/** Canonical column names recognised per entity. */
export type CsvPeopleColumn =
  | 'name'
  | 'job_title'
  | 'employment_type'
  | 'engagement'
  | 'working_days'
  | 'discipline'
  | 'colour'

/** Canonical column names recognised for client CSVs. */
export type CsvClientColumn = 'name' | 'colour'

/** Canonical column names recognised for project CSVs. */
export type CsvProjectColumn = 'name' | 'client' | 'colour'

/** Canonical column name for any supported CSV entity. */
export type CsvColumnName = CsvPeopleColumn | CsvClientColumn | CsvProjectColumn

/** Outcome for one row in a CSV dry-run preview. */
export type CsvRowOutcome = 'create' | 'skip' | 'error'

/** A downloadable starter CSV template. */
export interface CsvTemplate {
  filename: string
  content: string
}

/** Mapping from canonical column name to its 0-based column index in the CSV header. */
export type CsvHeaderMapResult =
  | { kind: 'ok'; columns: Partial<Record<CsvColumnName, number>>; ignoredHeaders: string[] }
  | {
      kind: 'error'
      code: 'missingColumns' | 'duplicateColumn'
      message: string
    }

const FORMULA_PREFIX = /^[\s\t\r\n]*[=+\-@]/

const PEOPLE_ALIASES: Readonly<Record<string, CsvPeopleColumn>> = {
  name: 'name',
  full_name: 'name',
  person: 'name',
  person_name: 'name',
  job_title: 'job_title',
  role: 'job_title',
  title: 'job_title',
  position: 'job_title',
  employment_type: 'employment_type',
  employment: 'employment_type',
  contract: 'employment_type',
  contract_type: 'employment_type',
  engagement: 'engagement',
  working_days: 'working_days',
  work_days: 'working_days',
  days: 'working_days',
  discipline: 'discipline',
  team: 'discipline',
  department: 'discipline',
  colour: 'colour',
  color: 'colour',
}

const CLIENT_ALIASES: Readonly<Record<string, CsvClientColumn>> = {
  name: 'name',
  client: 'name',
  client_name: 'name',
  colour: 'colour',
  color: 'colour',
}

const PROJECT_ALIASES: Readonly<Record<string, CsvProjectColumn>> = {
  name: 'name',
  project: 'name',
  project_name: 'name',
  client: 'client',
  client_name: 'client',
  colour: 'colour',
  color: 'colour',
}

const REQUIRED_COLUMNS: Readonly<Record<CsvImportEntity, readonly CsvColumnName[]>> = {
  people: ['name'],
  clients: ['name'],
  projects: ['name', 'client'],
}

const ALIAS_TABLES: Readonly<Record<CsvImportEntity, Readonly<Record<string, CsvColumnName>>>> = {
  people: PEOPLE_ALIASES,
  clients: CLIENT_ALIASES,
  projects: PROJECT_ALIASES,
}

const WEEKDAY_TOKENS: Readonly<Record<string, Weekday>> = {
  '0': 0,
  'sun': 0,
  'sunday': 0,
  '1': 1,
  'mon': 1,
  'monday': 1,
  '2': 2,
  'tue': 2,
  'tues': 2,
  'tuesday': 2,
  '3': 3,
  'wed': 3,
  'weds': 3,
  'wednesday': 3,
  '4': 4,
  'thu': 4,
  'thur': 4,
  'thurs': 4,
  'thursday': 4,
  '5': 5,
  'fri': 5,
  'friday': 5,
  '6': 6,
  'sat': 6,
  'saturday': 6,
}

// Vibrant mid-tone swatches from PRESET_COLORS for rows that omit an explicit colour.
const DEFAULT_ROW_COLORS = [
  '#2d75da',
  '#3ace6b',
  '#e65621',
  '#9c3ace',
  '#34c7d4',
  '#da2d92',
  '#ed841b',
  '#5c34d4',
  '#84d434',
  '#e02727',
] as const

/** Returns a deterministic preset colour for an imported row that did not supply one. Pure. */
export function resolveDefaultCsvColor(index: number): string {
  const safeIndex = Math.abs(Math.trunc(index)) % DEFAULT_ROW_COLORS.length
  return DEFAULT_ROW_COLORS[safeIndex] ?? PRESET_COLORS[0]
}

/** Reports whether a cell value starts with a spreadsheet formula prefix (`=`, `+`, `-` or `@`). Pure. */
export function hasSpreadsheetFormulaPrefix(value: string): boolean {
  return FORMULA_PREFIX.test(value)
}

/** Normalises a CSV column header to lowercase underscore form for alias matching. Pure. */
export function normalizeCsvHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
}

/** Reports whether `value` is one of the supported CSV import entity kinds. Pure. */
export function isCsvImportEntity(value: unknown): value is CsvImportEntity {
  return typeof value === 'string' && (CSV_IMPORT_ENTITIES as readonly string[]).includes(value)
}

function isBlankRow(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.trim().length === 0)
}

/**
 * Parses UTF-8 CSV text strictly according to RFC 4180 with bounded byte, row and column limits.
 * Strips a leading UTF-8 BOM, skips blank lines, and reports malformed quoting with its 1-based
 * line number. Pure.
 */
export function parseCsvText(rawText: string): CsvParseResult {
  if (countUtf8Bytes(rawText) > CSV_MAX_BYTES) {
    return {
      kind: 'error',
      code: 'tooLarge',
      message: `CSV file exceeds the ${Math.round(CSV_MAX_BYTES / 1024)} KiB limit.`,
    }
  }
  if (rawText.includes('\0')) {
    return {
      kind: 'error',
      code: 'malformed',
      message:
        'This file appears to be binary or not UTF-8 text. Save it as CSV UTF-8 (.csv) and try again.',
    }
  }
  const text = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText
  if (text.trim().length === 0) {
    return { kind: 'error', code: 'empty', message: 'CSV file is empty.' }
  }

  const records: CsvParsedRow[] = []
  let cells: string[] = []
  let field = ''
  let inQuotes = false
  let fieldEndedQuote = false
  let fieldStarted = false
  let line = 1
  let recordStartLine = 1

  const pushField = (): CsvParseResult | null => {
    if (cells.length >= CSV_MAX_COLUMNS) {
      return {
        kind: 'error',
        code: 'tooManyColumns',
        rowNumber: recordStartLine,
        message: `Row ${recordStartLine} has more than ${CSV_MAX_COLUMNS} columns.`,
      }
    }
    cells.push(field)
    field = ''
    fieldEndedQuote = false
    fieldStarted = false
    return null
  }

  const pushRecord = (): CsvParseResult | null => {
    const fieldError = pushField()
    if (fieldError) return fieldError
    if (!isBlankRow(cells)) {
      // First non-empty record is the header; enforce CSV_MAX_ROWS on data rows only.
      if (records.length > CSV_MAX_ROWS) {
        return {
          kind: 'error',
          code: 'tooManyRows',
          rowNumber: recordStartLine,
          message: `CSV file exceeds the ${CSV_MAX_ROWS}-row limit.`,
        }
      }
      records.push({ rowNumber: recordStartLine, cells })
    }
    cells = []
    return null
  }

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? ''

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
          fieldEndedQuote = true
        }
      } else {
        if (ch === '\r') {
          if (text[i + 1] === '\n') i += 1
          field += '\n'
          line += 1
        } else {
          if (ch === '\n') line += 1
          field += ch
        }
      }
      continue
    }

    if (fieldEndedQuote) {
      if (ch === ',') {
        const error = pushField()
        if (error) return error
        continue
      }
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1
        const error = pushRecord()
        if (error) return error
        line += 1
        recordStartLine = line
        continue
      }
      if (ch === ' ' || ch === '\t') {
        continue
      }
      return {
        kind: 'error',
        code: 'malformed',
        rowNumber: recordStartLine,
        message: `Row ${recordStartLine} has unexpected characters after a closing quote.`,
      }
    }

    if (!fieldStarted && ch === '"') {
      if (cells.length === 0 && field.length === 0) recordStartLine = line
      inQuotes = true
      fieldStarted = true
      continue
    }

    if (ch === '"') {
      return {
        kind: 'error',
        code: 'malformed',
        rowNumber: recordStartLine,
        message: `Row ${recordStartLine} has an unexpected quote inside an unquoted cell.`,
      }
    }

    if (ch === ',') {
      if (cells.length === 0 && !fieldStarted) recordStartLine = line
      const error = pushField()
      if (error) return error
      continue
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      if (cells.length === 0 && !fieldStarted) recordStartLine = line
      const error = pushRecord()
      if (error) return error
      line += 1
      recordStartLine = line
      continue
    }

    if (cells.length === 0 && !fieldStarted) recordStartLine = line
    fieldStarted = true
    field += ch
  }

  if (inQuotes) {
    return {
      kind: 'error',
      code: 'malformed',
      rowNumber: recordStartLine,
      message: `Row ${recordStartLine} has an unclosed quoted value.`,
    }
  }

  if (cells.length > 0 || fieldStarted) {
    const error = pushRecord()
    if (error) return error
  }

  const headerRecord = records[0]
  if (!headerRecord || isBlankRow(headerRecord.cells)) {
    return { kind: 'error', code: 'missingHeader', message: 'CSV file is missing a header row.' }
  }
  if (records.length === 1) {
    return {
      kind: 'error',
      code: 'noDataRows',
      message: 'This CSV file has a header row but no data rows. Add at least one row below it.',
    }
  }
  // Extra cells, even empty ones, mean an unquoted comma may have shifted the row's values.
  const shifted = records.find((record) => record.cells.length > headerRecord.cells.length)
  if (shifted) {
    return {
      kind: 'error',
      code: 'malformed',
      rowNumber: shifted.rowNumber,
      message: `Row ${shifted.rowNumber} has more columns than the header row. Put double quotes around any value that contains a comma, and remove any extra commas at the end of the row.`,
    }
  }

  return {
    kind: 'ok',
    table: {
      headers: headerRecord.cells.map((header) => header.trim()),
      rows: records.slice(1),
    },
  }
}

/**
 * Resolves CSV header cells against the accepted column aliases for `entity`. Rejects duplicate
 * mappings and missing required columns; unrecognised extra columns are listed in `ignoredHeaders`.
 * Pure.
 */
export function mapCsvHeaders(
  entity: CsvImportEntity,
  headers: readonly string[]
): CsvHeaderMapResult {
  const aliases = ALIAS_TABLES[entity]
  const columns: Partial<Record<CsvColumnName, number>> = {}
  const ignoredHeaders: string[] = []

  for (const [index, rawHeader] of headers.entries()) {
    const trimmed = rawHeader.trim()
    if (!trimmed) continue
    const normalized = normalizeCsvHeader(trimmed)
    const canonical = Object.hasOwn(aliases, normalized) ? aliases[normalized] : undefined
    if (!canonical) {
      ignoredHeaders.push(trimmed)
      continue
    }
    if (columns[canonical] !== undefined) {
      return {
        kind: 'error',
        code: 'duplicateColumn',
        message: `Column "${canonical}" appears more than once in the header row.`,
      }
    }
    columns[canonical] = index
  }

  const missing = REQUIRED_COLUMNS[entity].filter((required) => columns[required] === undefined)
  if (missing.length > 0) {
    const singleHeader = headers.length === 1 ? headers[0] : undefined
    if (singleHeader !== undefined && singleHeader.includes(';')) {
      const semicolonParts = singleHeader.split(';').map((part) => normalizeCsvHeader(part))
      if (semicolonParts.some((part) => Object.hasOwn(aliases, part))) {
        return {
          kind: 'error',
          code: 'missingColumns',
          message:
            'This CSV appears to use semicolons (;) instead of commas (,). Re-save it as comma-separated CSV UTF-8 (.csv) and try again.',
        }
      }
    }
    return {
      kind: 'error',
      code: 'missingColumns',
      message: `Missing required column${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`,
    }
  }

  return { kind: 'ok', columns, ignoredHeaders }
}

/**
 * Parses a working-days cell such as `Mon;Tue;Wed;Thu;Fri` or `1;2;3;4;5` into a sorted, unique
 * weekday array. Returns `null` when empty, when containing any unrecognised token, or for a lone
 * digit, which spreadsheets use for a number of days per week. Pure.
 */
export function parseCsvWorkingDays(raw: string): Weekday[] | null {
  const tokens = raw
    .trim()
    .split(/[;|,/\s]+/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length > 0)
  if (tokens.length === 0 || /^\d$/.test(raw.trim())) return null

  const seen = new Set<Weekday>()
  for (const token of tokens) {
    const weekday = Object.hasOwn(WEEKDAY_TOKENS, token) ? WEEKDAY_TOKENS[token] : undefined
    if (weekday === undefined) return null
    seen.add(weekday)
  }
  return [...seen].sort((a, b) => a - b)
}

/** Builds a ready-to-edit UTF-8 CSV starter template for `entity`. Pure. */
export function buildCsvTemplate(entity: CsvImportEntity): CsvTemplate {
  switch (entity) {
    case 'people':
      return {
        filename: 'capacitylens-people-template.csv',
        content: [
          'name,job_title,employment_type,working_days,discipline,colour',
          'Clark Kent,Senior Designer,permanent,Mon;Tue;Wed;Thu;Fri,Design,#2d75da',
          'Diana Prince,Lead Developer,freelancer,Mon;Tue;Wed;Thu,Development,#3ace6b',
          '',
        ].join('\n'),
      }
    case 'clients':
      return {
        filename: 'capacitylens-clients-template.csv',
        content: ['name,colour', 'Wayne Enterprises,#2d75da', 'Daily Planet,#e65621', ''].join(
          '\n'
        ),
      }
    case 'projects':
      return {
        filename: 'capacitylens-projects-template.csv',
        content: [
          'name,client,colour',
          'Gotham Portal,Wayne Enterprises,#5c34d4',
          'Metropolis Rebrand,Daily Planet,#da2d92',
          '',
        ].join('\n'),
      }
  }
}
