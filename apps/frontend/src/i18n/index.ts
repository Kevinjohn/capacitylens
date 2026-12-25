// Keep generated message paths behind one seam so missing keys fail during compilation
// and locale changes have one reactive owner.

import { m } from '@capacitylens/i18n/messages'
import { baseLocale, getLocale, isLocale, locales, setLocale } from '@capacitylens/i18n/runtime'
import type { Locale } from '@capacitylens/i18n/runtime'
import { createI18nRuntime } from './runtime'

/** Compiled, type-checked message functions exposed through the application i18n seam. */
export { m, createI18nRuntime }
export type { Locale }

const DATE_LOCALES: Record<Locale, string> = {
  en: 'en-GB',
}

const LANGUAGE_LABELS: Record<Locale, string> = {
  en: 'English',
}

const i18nRuntime = createI18nRuntime({
  runtime: { baseLocale, getLocale, isLocale, locales, setLocale },
  dateLocales: DATE_LOCALES,
  languageLabels: LANGUAGE_LABELS,
})

export const {
  getActiveLocale,
  subscribeLocale,
  useLocale,
  listSupportedLanguages,
  resolveLanguageOptionLabel,
  resolveSupportedLanguage,
  readActiveDateLocale,
  readDocumentDefaultLanguage,
  initializeLocaleFromDocument,
  syncLocale,
  syncLocaleFromCompany,
} = i18nRuntime
