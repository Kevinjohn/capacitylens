// Keep generated message paths behind one seam so missing keys fail during compilation
// and locale changes have one owner.

import { m } from '@/paraglide/messages.js'
import { baseLocale, getLocale, isLocale, locales, setLocale } from '@/paraglide/runtime.js'
import type { Locale } from '@/paraglide/runtime.js'

/** Compiled, type-checked message functions exposed through the application i18n seam. */
export { m }
export type { Locale }

const DATE_LOCALES: Record<Locale, string> = {
  en: 'en-GB',
}

const LANGUAGE_LABELS: Record<Locale, string> = {
  en: 'English',
}

/** Shipped UI locales in setup order. */
export function listSupportedLanguages(): readonly Locale[] {
  return locales
}

/** Human-readable native label for a shipped locale option. */
export function resolveLanguageOptionLabel(locale: Locale): string {
  return LANGUAGE_LABELS[locale]
}

/** Narrow a server or company language value to a shipped locale, falling back to the base locale. */
export function resolveSupportedLanguage(language: string | null | undefined): Locale {
  return language !== null && language !== undefined && isLocale(language) ? language : baseLocale
}

/** Resolve Intl presentation rules from the active Paraglide locale.
 * The exhaustive map makes a new generated locale require one central date-locale mapping. */
export function readActiveDateLocale(): string {
  return DATE_LOCALES[getLocale()]
}

/**
 * Apply a UI language to the Paraglide runtime without triggering a page reload.
 *
 * Validates through the generated {@link isLocale} guard and falls back to {@link baseLocale}
 * ('en') for an absent or unrecognised value, so a bad stored or wire value can never throw or
 * blank the UI.
 */
export function syncLocale(language: string | null | undefined): Locale {
  const resolved = resolveSupportedLanguage(language)
  // Configured locale strategies are synchronous, so switching needs no awaited promise.
  void setLocale(resolved, { reload: false })
  return resolved
}

/**
 * Apply the active company's UI language to the i18n runtime.
 *
 * Reads {@link import('@capacitylens/shared/types/entities').Company.language} (the per-company language seam)
 * and switches the Paraglide runtime to it.
 *
 * @param language - The active Company's `language` field (e.g. `'en'`); `undefined` ⇒ baseLocale.
 */
export function syncLocaleFromCompany(language: string | undefined): void {
  syncLocale(language)
}
