// Shared domain constants, working-days parser, colour defaults and starter templates for
// additive CSV and Excel (.xlsx) imports (people, clients and projects). Server-side parsing,
// header resolution, formula protection and archive limits live in
// `@kevinjohn/adonisjs-simple-spreadsheet`.

import { PRESET_COLORS } from '../lib/color.js'
import type { Weekday } from '../types/entities.js'

/** Entities supported by the additive spreadsheet importer, in the recommended import order. */
export const CSV_IMPORT_ENTITIES = ['people', 'clients', 'projects'] as const

/** One entity kind supported by spreadsheet import. */
export type CsvImportEntity = (typeof CSV_IMPORT_ENTITIES)[number]

/** Maximum byte size accepted for a single spreadsheet import payload (512 KiB). */
export const CSV_MAX_BYTES = 512 * 1024

/** Maximum number of data rows (excluding the header row) accepted in one spreadsheet. */
export const CSV_MAX_ROWS = 500

/** Maximum number of columns accepted in any row of a spreadsheet. */
export const CSV_MAX_COLUMNS = 32

/** Outcome for one row in a spreadsheet dry-run preview. */
export type CsvRowOutcome = 'create' | 'skip' | 'error'

/** A downloadable starter CSV template. */
export interface CsvTemplate {
  filename: string
  content: string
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

/** Reports whether `value` is one of the supported spreadsheet import entity kinds. Pure. */
export function isCsvImportEntity(value: unknown): value is CsvImportEntity {
  return typeof value === 'string' && (CSV_IMPORT_ENTITIES as readonly string[]).includes(value)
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
