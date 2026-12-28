import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  hasHourlyLoad,
  buildExternalCapacityDefaults,
  isCapacityTracked,
  isSupportedLanguage,
  buildPlaceholderCapacityDefaults,
} from './entities.js'

describe('entity helpers through the public facade', () => {
  it('distinguishes hourly loads, capacity-free resources and supported languages', () => {
    expect(hasHourlyLoad('hourly')).toBe(true)
    expect(hasHourlyLoad('days')).toBe(true)
    expect(hasHourlyLoad('blocks')).toBe(false)
    expect(isCapacityTracked({ kind: 'person' })).toBe(true)
    expect(isCapacityTracked({ kind: 'placeholder' })).toBe(true)
    expect(isCapacityTracked({ kind: 'external' })).toBe(false)
    expect(DEFAULT_LANGUAGE).toBe('en')
    expect(SUPPORTED_LANGUAGES).toContain(DEFAULT_LANGUAGE)
    expect(isSupportedLanguage('en')).toBe(true)
    expect(isSupportedLanguage('xx-unsupported')).toBe(false)
    expect(isSupportedLanguage(null)).toBe(false)
  })

  it('returns independent weekday arrays for every capacity-default factory call', () => {
    const external = buildExternalCapacityDefaults()
    const placeholder = buildPlaceholderCapacityDefaults()
    const nextExternal = buildExternalCapacityDefaults()
    const nextPlaceholder = buildPlaceholderCapacityDefaults()

    external.workingDays.length = 0
    external.halfDays.push(1)
    placeholder.workingDays.push(0)
    placeholder.halfDays.push(2)

    for (const defaults of [nextExternal, nextPlaceholder]) {
      expect(defaults.workingDays).toEqual([1, 2, 3, 4, 5])
      expect(defaults.halfDays).toEqual([])
    }
    expect(external.workingDays).toEqual([])
    expect(external.halfDays).toEqual([1])
  })
})
