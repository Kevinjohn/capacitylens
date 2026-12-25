// A type-checked message reference proves removing its compiled key fails the build.
// Brand identity remains outside the translation catalogue.

import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { baseLocale, getLocale, locales } from '@/paraglide/runtime.js'
import { APP_NAME } from '@capacitylens/shared/brand'
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@capacitylens/shared/types/entities'
import {
  listSupportedLanguages,
  m,
  resolveLanguageOptionLabel,
  resolveSupportedLanguage,
  syncLocale,
} from '@/i18n'

describe('i18n scaffolding (Paraglide)', () => {
  it('compiles the shared supported locales with the shared base locale', () => {
    expect(baseLocale).toBe(DEFAULT_LANGUAGE)
    expect([...locales]).toEqual([...SUPPORTED_LANGUAGES])
    expect([...listSupportedLanguages()]).toEqual([...SUPPORTED_LANGUAGES])
    expect(resolveLanguageOptionLabel('en')).toBe('English')
  })

  it('resolves and syncs supported locales and falls back to the base locale', () => {
    expect(resolveSupportedLanguage('en')).toBe('en')
    expect(resolveSupportedLanguage('fr')).toBe(baseLocale)
    expect(resolveSupportedLanguage(null)).toBe(baseLocale)
    expect(resolveSupportedLanguage(undefined)).toBe(baseLocale)
    expect(syncLocale('en')).toBe('en')
    expect(getLocale()).toBe('en')
    expect(syncLocale('unsupported')).toBe(baseLocale)
    expect(getLocale()).toBe(baseLocale)
  })

  it('resolves the demonstrator message', () => {
    expect(m.form_cancel()).toBe('Cancel')
  })

  it('owns the accessible allocation status separator in the message catalogue', () => {
    expect(m.scheduler_bar_aria_status({ status: 'Tentative' })).toBe('Tentative, ')
  })

  it('injects the product name into every branded catalogue message', () => {
    const app = 'Renamed Product'
    expect(m.settings_revoke_sessions_message({ member: 'Avery', app })).toContain(app)
  })

  it('renders a typed message in a component', () => {
    function Wordmark() {
      return <div>{m.form_cancel()}</div>
    }
    render(<Wordmark />)
    expect(screen.getByText('Cancel')).toBeInTheDocument()
  })

  it('keeps the product name and the literal plural marker out of the catalogue', () => {
    const catalogue = readFileSync('messages/en.json', 'utf8')
    const texts = Object.values(JSON.parse(catalogue) as Record<string, string>)
    expect(texts.filter((text) => text.includes(APP_NAME))).toEqual([])
    expect(texts.filter((text) => text.includes('(s)'))).toEqual([])
  })
})
