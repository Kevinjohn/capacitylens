// A type-checked message reference proves removing its compiled key fails the build.
// Brand identity remains outside the translation catalogue.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { baseLocale, getLocale, locales } from '@capacitylens/i18n/runtime'
import { APP_NAME } from '@capacitylens/shared/brand'
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@capacitylens/shared/types/entities'
import {
  initializeLocaleFromDocument,
  listSupportedLanguages,
  m,
  readDocumentDefaultLanguage,
  resolveLanguageOptionLabel,
  resolveSupportedLanguage,
  syncLocale,
} from '@/i18n'
import { compilePseudoLocaleI18n } from '@/test/pseudoLocaleI18n'

// Compiling the whole message catalogue can outlast the default 5s timeout.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => {
  delete document.documentElement.dataset.defaultLanguage
  document.documentElement.lang = 'en'
  syncLocale('en')
})

describe('i18n scaffolding (Paraglide)', () => {
  it('derives shared supported locales directly from the compiled @capacitylens/i18n runtime', () => {
    expect(baseLocale).toBe(DEFAULT_LANGUAGE)
    expect(SUPPORTED_LANGUAGES).toBe(locales)
    expect([...listSupportedLanguages()]).toEqual([...SUPPORTED_LANGUAGES])
    expect(resolveLanguageOptionLabel('en')).toBe('English')
  })

  it('resolves and syncs supported locales, updates document lang, and falls back to the base locale', () => {
    expect(resolveSupportedLanguage('en')).toBe('en')
    expect(resolveSupportedLanguage('xx-unsupported')).toBe(baseLocale)
    expect(resolveSupportedLanguage(null)).toBe(baseLocale)
    expect(resolveSupportedLanguage(undefined)).toBe(baseLocale)
    expect(syncLocale('en')).toBe('en')
    expect(getLocale()).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(syncLocale('unsupported')).toBe(baseLocale)
    expect(getLocale()).toBe(baseLocale)
    expect(document.documentElement.lang).toBe(baseLocale)
  })

  it('reads and applies the server-stamped default language from the html root element', () => {
    expect(readDocumentDefaultLanguage()).toBeUndefined()
    document.documentElement.dataset.defaultLanguage = 'en'
    expect(readDocumentDefaultLanguage()).toBe('en')
    expect(initializeLocaleFromDocument()).toBe('en')
    expect(document.documentElement.lang).toBe('en')

    document.documentElement.dataset.defaultLanguage = 'unsupported'
    expect(readDocumentDefaultLanguage()).toBeUndefined()
    expect(initializeLocaleFromDocument()).toBe('en')
  })

  it('re-renders subscribed components and updates document lang against a real compiled second locale', async () => {
    const compiled = await compilePseudoLocaleI18n()
    try {
      const { i18n } = compiled
      document.documentElement.dataset.defaultLanguage = 'fr'
      expect(i18n.readDocumentDefaultLanguage()).toBe('fr')
      expect(i18n.initializeLocaleFromDocument()).toBe('fr')
      expect(document.documentElement.lang).toBe('fr')
      expect(i18n.readActiveDateLocale()).toBe('fr-FR')

      function Heading() {
        const locale = i18n.useLocale()
        return <h1 data-locale={locale}>{i18n.m.company_setup_title()}</h1>
      }

      render(<Heading />)
      expect(screen.getByRole('heading')).toHaveTextContent('[fr] Set up your company')
      expect(screen.getByRole('heading')).toHaveAttribute('data-locale', 'fr')

      act(() => {
        i18n.syncLocale('en')
      })
      expect(screen.getByRole('heading')).toHaveTextContent('Set up your company')
      expect(screen.getByRole('heading')).toHaveAttribute('data-locale', 'en')
      expect(document.documentElement.lang).toBe('en')
      expect(i18n.readActiveDateLocale()).toBe('en-GB')
    } finally {
      await compiled.cleanup()
    }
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
    const cataloguePath = resolve(import.meta.dirname, '../../../../packages/i18n/messages/en.json')
    const catalogue = readFileSync(cataloguePath, 'utf8')
    const texts = Object.values(JSON.parse(catalogue) as Record<string, string>)
    expect(texts.filter((text) => text.includes(APP_NAME))).toEqual([])
    expect(texts.filter((text) => text.includes('(s)'))).toEqual([])
  })
})
