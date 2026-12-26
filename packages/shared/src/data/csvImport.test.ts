import { describe, expect, it } from 'vitest'
import { isPresetColor } from '../lib/color.js'
import {
  buildCsvTemplate,
  CSV_IMPORT_ENTITIES,
  CSV_MAX_BYTES,
  CSV_MAX_COLUMNS,
  CSV_MAX_ROWS,
  hasSpreadsheetFormulaPrefix,
  isCsvImportEntity,
  mapCsvHeaders,
  normalizeCsvHeader,
  parseCsvText,
  parseCsvWorkingDays,
  resolveDefaultCsvColor,
} from './csvImport.js'

describe('parseCsvText', () => {
  it('parses RFC 4180 CSV with BOM, CRLF, quoted commas, escaped quotes and blank lines', () => {
    const csv = [
      '\uFEFFname,job_title,working_days',
      '"Kent, Clark","Senior ""Brand"" Designer","Mon,Tue,Wed"',
      '',
      'Diana Prince,Lead Developer,Mon;Tue;Wed;Thu',
      '',
    ].join('\r\n')

    const result = parseCsvText(csv)
    expect(result).toEqual({
      kind: 'ok',
      table: {
        headers: ['name', 'job_title', 'working_days'],
        rows: [
          {
            rowNumber: 2,
            cells: ['Kent, Clark', 'Senior "Brand" Designer', 'Mon,Tue,Wed'],
          },
          {
            rowNumber: 4,
            cells: ['Diana Prince', 'Lead Developer', 'Mon;Tue;Wed;Thu'],
          },
        ],
      },
    })
  })

  it('tracks physical line numbers across multiline quoted fields', () => {
    const csv = 'name,job_title\n"Clark\nKent",Designer\nBruce Wayne,Director'
    const result = parseCsvText(csv)
    expect(result.kind).toBe('ok')
    if (result.kind !== 'ok') return
    expect(result.table.rows).toEqual([
      { rowNumber: 2, cells: ['Clark\nKent', 'Designer'] },
      { rowNumber: 4, cells: ['Bruce Wayne', 'Director'] },
    ])
  })

  it('refuses empty files, unclosed quotes, stray quotes and trailing characters after a quote', () => {
    expect(parseCsvText('   \r\n  ')).toMatchObject({ kind: 'error', code: 'empty' })
    expect(parseCsvText('name\n"unclosed')).toMatchObject({
      kind: 'error',
      code: 'malformed',
      rowNumber: 2,
    })
    expect(parseCsvText('name\nfoo"bar')).toMatchObject({
      kind: 'error',
      code: 'malformed',
      rowNumber: 2,
    })
    expect(parseCsvText('name\n"foo"bar')).toMatchObject({
      kind: 'error',
      code: 'malformed',
      rowNumber: 2,
    })
    expect(parseCsvText('name\0\nAda')).toMatchObject({
      kind: 'error',
      code: 'malformed',
    })
  })

  it('refuses a row that an unquoted comma pushed past the header', () => {
    expect(parseCsvText('name\nAcme\nSmith, Jones & Co')).toMatchObject({
      kind: 'error',
      code: 'malformed',
      rowNumber: 3,
    })
    // The extra cell is empty, but the unquoted comma still shifted the discipline.
    expect(
      parseCsvText('name,job_title,discipline\nAlex Smith,Director, Operations,')
    ).toMatchObject({ kind: 'error', code: 'malformed', rowNumber: 2 })
    expect(parseCsvText('name\n,,\n"Smith, Jones & Co"')).toMatchObject({
      kind: 'ok',
      table: { rows: [{ rowNumber: 3, cells: ['Smith, Jones & Co'] }] },
    })
  })

  it('refuses a file with a header row and no data rows', () => {
    for (const csv of ['name,colour', 'name,colour\n', 'name,colour\n,\n  , \n']) {
      expect(parseCsvText(csv)).toMatchObject({ kind: 'error', code: 'noDataRows' })
    }
  })

  it('enforces byte, row and column bounds', () => {
    const oversized = `name\n${'a'.repeat(CSV_MAX_BYTES + 1)}`
    expect(parseCsvText(oversized)).toMatchObject({ kind: 'error', code: 'tooLarge' })

    const tooManyRows = [
      'name',
      ...Array.from({ length: CSV_MAX_ROWS + 1 }, (_, i) => `P${i}`),
    ].join('\n')
    expect(parseCsvText(tooManyRows)).toMatchObject({ kind: 'error', code: 'tooManyRows' })

    const tooManyCols = Array.from({ length: CSV_MAX_COLUMNS + 1 }, (_, i) => `c${i}`).join(',')
    expect(parseCsvText(tooManyCols)).toMatchObject({ kind: 'error', code: 'tooManyColumns' })
  })
})

describe('mapCsvHeaders', () => {
  it('resolves aliases case-insensitively and reports ignored extra columns', () => {
    const result = mapCsvHeaders('people', [
      'Full Name',
      'Role',
      'Hours',
      'Color',
      'Internal Notes',
    ])
    expect(result).toEqual({
      kind: 'ok',
      columns: {
        name: 0,
        job_title: 1,
        colour: 3,
      },
      ignoredHeaders: ['Hours', 'Internal Notes'],
    })
  })

  it('refuses missing required columns and duplicate mapped columns', () => {
    expect(mapCsvHeaders('projects', ['name', 'colour'])).toMatchObject({
      kind: 'error',
      code: 'missingColumns',
    })
    expect(mapCsvHeaders('clients', ['name', 'colour', 'color'])).toMatchObject({
      kind: 'error',
      code: 'duplicateColumn',
    })
    const semicolon = mapCsvHeaders('people', ['name;job_title;working_days'])
    expect(semicolon).toMatchObject({ kind: 'error', code: 'missingColumns' })
    if (semicolon.kind === 'error') {
      expect(semicolon.message).toContain('semicolons (;)')
    }
  })
})

describe('CSV helpers and templates', () => {
  it('detects spreadsheet formula prefixes safely', () => {
    expect(hasSpreadsheetFormulaPrefix('=CMD()')).toBe(true)
    expect(hasSpreadsheetFormulaPrefix('  +1+1')).toBe(true)
    expect(hasSpreadsheetFormulaPrefix('-2+3')).toBe(true)
    expect(hasSpreadsheetFormulaPrefix('@SUM(A1:A2)')).toBe(true)
    expect(hasSpreadsheetFormulaPrefix('Clark Kent')).toBe(false)
    expect(hasSpreadsheetFormulaPrefix('#2d75da')).toBe(false)
    expect(hasSpreadsheetFormulaPrefix('Jean-Luc Picard')).toBe(false)
  })

  it('parses working-day lists in names or numbers and rejects invalid tokens', () => {
    expect(parseCsvWorkingDays('Fri;Mon;Wed')).toEqual([1, 3, 5])
    expect(parseCsvWorkingDays('1, 2, 3, 4, 5')).toEqual([1, 2, 3, 4, 5])
    expect(parseCsvWorkingDays('Monday / Tuesday')).toEqual([1, 2])
    expect(parseCsvWorkingDays('Mon;Funday')).toBeNull()
    // A lone digit is a days-per-week count, not Friday.
    expect(parseCsvWorkingDays('5')).toBeNull()
    expect(parseCsvWorkingDays('Fri')).toEqual([5])
    expect(parseCsvWorkingDays('   ')).toBeNull()
  })

  it('produces valid, parseable templates with preset colours for every entity', () => {
    for (const entity of CSV_IMPORT_ENTITIES) {
      expect(isCsvImportEntity(entity)).toBe(true)
      const template = buildCsvTemplate(entity)
      const parsed = parseCsvText(template.content)
      expect(parsed.kind).toBe('ok')
      if (parsed.kind !== 'ok') continue
      const mapped = mapCsvHeaders(entity, parsed.table.headers)
      expect(mapped.kind).toBe('ok')
      if (mapped.kind !== 'ok') continue
      const colourIndex = mapped.columns.colour
      expect(colourIndex).toBeDefined()
      for (const row of parsed.table.rows) {
        if (colourIndex !== undefined) {
          expect(isPresetColor(row.cells[colourIndex])).toBe(true)
        }
      }
    }
    expect(isCsvImportEntity('unknown')).toBe(false)
    expect(normalizeCsvHeader('  Job-Title  ')).toBe('job_title')
    expect(isPresetColor(resolveDefaultCsvColor(0))).toBe(true)
    expect(isPresetColor(resolveDefaultCsvColor(99))).toBe(true)
  })
})
