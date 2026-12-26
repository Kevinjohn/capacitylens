import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  readDefaultSidebarOpen,
  readStoredSidebarOpen,
  writeStoredSidebarOpen,
  readStoredMinimiseWeekends,
  writeStoredMinimiseWeekends,
  readStoredWeekSnapOverride,
  WEEK_SNAP_OVERRIDE_KEY,
  readStoredUtilisationPrefs,
  writeStoredUtilisationPrefs,
  DEFAULT_UTILISATION_PREFS,
  readStoredBarLabelPrefs,
  writeStoredBarLabelPrefs,
  DEFAULT_BAR_LABEL_PREFS,
  STORAGE_KEY_PREFIX,
  readStoredLastCompanyId,
  writeStoredLastCompanyId,
} from './displayPrefs'

describe('sidebar preference', () => {
  beforeEach(() => {
    localStorage.removeItem('capacitylens/sidebar')
  })

  it('reads null when the user has never chosen', () => {
    expect(readStoredSidebarOpen()).toBeNull()
  })

  it('round-trips an explicit open/closed choice', () => {
    writeStoredSidebarOpen(false)
    expect(readStoredSidebarOpen()).toBe(false)
    writeStoredSidebarOpen(true)
    expect(readStoredSidebarOpen()).toBe(true)
  })

  it('treats an unrecognised stored value as "no choice"', () => {
    localStorage.setItem('capacitylens/sidebar', 'sideways')
    expect(readStoredSidebarOpen()).toBeNull()
  })

  it('defaults open when matchMedia is unavailable (non-browser environment)', () => {
    // jsdom has no matchMedia. The guard must fall back to a large-screen default
    // rather than throwing.
    expect(readDefaultSidebarOpen()).toBe(true)
  })
})

describe('minimise-weekends preference', () => {
  beforeEach(() => {
    localStorage.removeItem('capacitylens/minimiseWeekends')
  })

  it('defaults to TRUE (on) when the user has never chosen', () => {
    expect(readStoredMinimiseWeekends()).toBe(true)
  })

  it('round-trips an explicit on/off choice', () => {
    writeStoredMinimiseWeekends(false)
    expect(readStoredMinimiseWeekends()).toBe(false)
    writeStoredMinimiseWeekends(true)
    expect(readStoredMinimiseWeekends()).toBe(true)
  })

  it('treats an unrecognised stored value as the default (on)', () => {
    localStorage.setItem('capacitylens/minimiseWeekends', 'maybe')
    expect(readStoredMinimiseWeekends()).toBe(true)
  })

  it('persists under the documented storage key', () => {
    writeStoredMinimiseWeekends(false)
    expect(localStorage.getItem('capacitylens/minimiseWeekends')).toBe('off')
  })
})

// The week snap has no Settings control; its storage key survives only as a browser-test override.
describe('week-snap test override', () => {
  const storageKey = `${STORAGE_KEY_PREFIX}${WEEK_SNAP_OVERRIDE_KEY}`
  beforeEach(() => {
    localStorage.removeItem(storageKey)
  })

  it('reads TRUE (snapping on) when nothing is stored', () => {
    expect(readStoredWeekSnapOverride()).toBe(true)
  })

  it("reads a stored 'off' as snapping disabled", () => {
    localStorage.setItem(storageKey, 'off')
    expect(readStoredWeekSnapOverride()).toBe(false)
  })

  it('treats an unrecognised stored value as the default (on)', () => {
    localStorage.setItem(storageKey, 'maybe')
    expect(readStoredWeekSnapOverride()).toBe(true)
  })

  it('swallows a blocked read to the default (on)', () => {
    // Storage access can throw, so device preferences must retain their defaults without breaking boot.
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    try {
      expect(readStoredWeekSnapOverride()).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('utilisation display preferences', () => {
  beforeEach(() => {
    localStorage.removeItem('capacitylens/utilisationPrefs')
  })

  it('defaults to showing everything', () => {
    expect(DEFAULT_UTILISATION_PREFS).toEqual({
      showTotal: true,
      showDiscipline: true,
      showPersonal: true,
    })
  })

  it('reads the show-everything defaults when never chosen', () => {
    expect(readStoredUtilisationPrefs()).toEqual({
      showTotal: true,
      showDiscipline: true,
      showPersonal: true,
    })
  })

  it('round-trips a mixed explicit choice', () => {
    writeStoredUtilisationPrefs({ showTotal: false, showDiscipline: true, showPersonal: false })
    expect(readStoredUtilisationPrefs()).toEqual({
      showTotal: false,
      showDiscipline: true,
      showPersonal: false,
    })
  })

  it('fills in defaults for fields missing from a partial stored shape', () => {
    localStorage.setItem('capacitylens/utilisationPrefs', JSON.stringify({ showTotal: false }))
    expect(readStoredUtilisationPrefs()).toEqual({
      showTotal: false,
      showDiscipline: true,
      showPersonal: true,
    })
  })

  it('falls back to defaults when a stored field is not a boolean', () => {
    localStorage.setItem(
      'capacitylens/utilisationPrefs',
      JSON.stringify({ showTotal: 'yes', showDiscipline: 1, showPersonal: null })
    )
    expect(readStoredUtilisationPrefs()).toEqual({
      showTotal: true,
      showDiscipline: true,
      showPersonal: true,
    })
  })

  it('falls back to defaults on malformed JSON', () => {
    localStorage.setItem('capacitylens/utilisationPrefs', '{not json')
    expect(readStoredUtilisationPrefs()).toEqual(DEFAULT_UTILISATION_PREFS)
  })

  it('swallows a blocked read to the defaults', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    try {
      expect(readStoredUtilisationPrefs()).toEqual(DEFAULT_UTILISATION_PREFS)
    } finally {
      spy.mockRestore()
    }
  })

  it('does not throw when the write is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    try {
      expect(() => writeStoredUtilisationPrefs(DEFAULT_UTILISATION_PREFS)).not.toThrow()
    } finally {
      spy.mockRestore()
    }
  })

  it('persists under the documented storage key', () => {
    writeStoredUtilisationPrefs({ showTotal: false, showDiscipline: false, showPersonal: false })
    expect(localStorage.getItem('capacitylens/utilisationPrefs')).toBe(
      JSON.stringify({ showTotal: false, showDiscipline: false, showPersonal: false })
    )
  })
})

describe('bar-label display preferences', () => {
  beforeEach(() => {
    localStorage.removeItem('capacitylens/barLabelPrefs')
  })

  it('defaults to showing both client and project', () => {
    expect(DEFAULT_BAR_LABEL_PREFS).toEqual({ showClient: true, showProject: true })
  })

  it('reads the show-everything defaults when never chosen', () => {
    expect(readStoredBarLabelPrefs()).toEqual({ showClient: true, showProject: true })
  })

  it('round-trips a mixed explicit choice', () => {
    writeStoredBarLabelPrefs({ showClient: false, showProject: true })
    expect(readStoredBarLabelPrefs()).toEqual({ showClient: false, showProject: true })
    writeStoredBarLabelPrefs({ showClient: true, showProject: false })
    expect(readStoredBarLabelPrefs()).toEqual({ showClient: true, showProject: false })
  })

  it('falls back to defaults when a stored field is not a boolean', () => {
    localStorage.setItem(
      'capacitylens/barLabelPrefs',
      JSON.stringify({ showClient: 'yes', showProject: 0 })
    )
    expect(readStoredBarLabelPrefs()).toEqual({ showClient: true, showProject: true })
  })

  it('falls back to defaults on malformed JSON', () => {
    localStorage.setItem('capacitylens/barLabelPrefs', '{not json')
    expect(readStoredBarLabelPrefs()).toEqual(DEFAULT_BAR_LABEL_PREFS)
  })

  it('swallows a blocked read to the defaults', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    try {
      expect(readStoredBarLabelPrefs()).toEqual(DEFAULT_BAR_LABEL_PREFS)
    } finally {
      spy.mockRestore()
    }
  })

  it('does not throw when the write is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    try {
      expect(() => writeStoredBarLabelPrefs(DEFAULT_BAR_LABEL_PREFS)).not.toThrow()
    } finally {
      spy.mockRestore()
    }
  })

  it('persists under the documented storage key', () => {
    writeStoredBarLabelPrefs({ showClient: false, showProject: false })
    expect(localStorage.getItem('capacitylens/barLabelPrefs')).toBe(
      JSON.stringify({ showClient: false, showProject: false })
    )
  })
})

describe('sidebar default (viewport-derived)', () => {
  afterEach(() => {
    // @ts-expect-error jsdom has no matchMedia by default, restore that absence
    delete window.matchMedia
  })

  it('collapses by default when the viewport matches the small-screen query', () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: true })
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia
    expect(readDefaultSidebarOpen()).toBe(false)
  })

  it('opens by default when the viewport does not match the small-screen query', () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: false })
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia
    expect(readDefaultSidebarOpen()).toBe(true)
  })

  it('queries the documented small-viewport media query', () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: false })
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia
    readDefaultSidebarOpen()
    expect(matchMedia).toHaveBeenCalledWith('(max-width: 1023px), (max-height: 480px)')
  })

  it('collapses by default at 1023px (below the lg breakpoint)', () => {
    const matchMedia = vi.fn((query: string) => ({ matches: query.includes('max-width: 1023px') }))
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia
    expect(readDefaultSidebarOpen()).toBe(false)
  })

  it('opens by default at 1024px (the lg breakpoint)', () => {
    const matchMedia = vi.fn(() => ({ matches: false }))
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia
    expect(readDefaultSidebarOpen()).toBe(true)
  })

  it('defaults open when matchMedia throws', () => {
    window.matchMedia = (() => {
      throw new Error('blocked')
    }) as unknown as typeof window.matchMedia
    expect(readDefaultSidebarOpen()).toBe(true)
  })
})

describe('last-selected company preference', () => {
  beforeEach(() => {
    localStorage.removeItem('capacitylens/lastCompanyId')
  })

  it('reads null when unset or blank', () => {
    expect(readStoredLastCompanyId()).toBeNull()
    localStorage.setItem('capacitylens/lastCompanyId', '')
    expect(readStoredLastCompanyId()).toBeNull()
  })

  it('round-trips a company id and clears when set to null', () => {
    writeStoredLastCompanyId('company-b')
    expect(localStorage.getItem('capacitylens/lastCompanyId')).toBe('company-b')
    expect(readStoredLastCompanyId()).toBe('company-b')
    writeStoredLastCompanyId(null)
    expect(localStorage.getItem('capacitylens/lastCompanyId')).toBeNull()
    expect(readStoredLastCompanyId()).toBeNull()
  })

  it('tolerates blocked storage on read and write', () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    try {
      expect(readStoredLastCompanyId()).toBeNull()
      expect(() => writeStoredLastCompanyId('company-b')).not.toThrow()
    } finally {
      getSpy.mockRestore()
      setSpy.mockRestore()
    }
  })
})
