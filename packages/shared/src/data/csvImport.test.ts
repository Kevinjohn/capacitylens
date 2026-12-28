import { describe, expect, it } from 'vitest'
import { isPresetColor } from '../lib/color.js'
import {
  buildCsvTemplate,
  CSV_IMPORT_ENTITIES,
  isCsvImportEntity,
  parseCsvWorkingDays,
  resolveDefaultCsvColor,
} from './csvImport.js'

describe('CSV helpers and templates', () => {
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

  it('produces starter templates with preset colours for every entity', () => {
    for (const entity of CSV_IMPORT_ENTITIES) {
      expect(isCsvImportEntity(entity)).toBe(true)
      const template = buildCsvTemplate(entity)
      const lines = template.content.trim().split('\n')
      expect(lines.length).toBeGreaterThanOrEqual(3)
      const headers = lines[0]?.split(',') ?? []
      const colourIndex = headers.indexOf('colour')
      expect(colourIndex).toBeGreaterThanOrEqual(0)
      for (const row of lines.slice(1)) {
        const cells = row.split(',')
        expect(isPresetColor(cells[colourIndex])).toBe(true)
      }
    }
    expect(isCsvImportEntity('unknown')).toBe(false)
    expect(isPresetColor(resolveDefaultCsvColor(0))).toBe(true)
    expect(isPresetColor(resolveDefaultCsvColor(99))).toBe(true)
  })
})
