import { useSyncExternalStore } from 'react'

/** Minimal Paraglide runtime surface needed to drive reactive UI locale state. */
export interface ParaglideLocaleRuntime<L extends string> {
  readonly baseLocale: L
  readonly locales: readonly L[]
  isLocale: (value: unknown) => value is L
  getLocale: () => L
  setLocale: (locale: L, options?: { reload?: boolean }) => void | Promise<void>
}

export interface I18nRuntimeConfig<L extends string> {
  runtime: ParaglideLocaleRuntime<L>
  dateLocales: Record<L, string>
  languageLabels: Record<L, string>
}

/**
 * Wraps a compiled Paraglide runtime in a reactive store that keeps `document.documentElement.lang`
 * aligned and notifies React subscribers when the active locale changes.
 */
export function createI18nRuntime<L extends string>({
  runtime,
  dateLocales,
  languageLabels,
}: I18nRuntimeConfig<L>) {
  const listeners = new Set<() => void>()

  const getActiveLocale = (): L => runtime.getLocale()

  const subscribeLocale = (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  /** Subscribes a React component to active-locale changes. */
  const useLocale = (): L => useSyncExternalStore(subscribeLocale, getActiveLocale, getActiveLocale)

  /** Shipped UI locales in setup order. */
  const listSupportedLanguages = (): readonly L[] => runtime.locales

  /** Human-readable native label for a shipped locale option. */
  const resolveLanguageOptionLabel = (locale: L): string => languageLabels[locale]

  /** Narrow a server or company language value to a shipped locale, falling back to the base locale. */
  const resolveSupportedLanguage = (language: string | null | undefined): L =>
    language !== null && language !== undefined && runtime.isLocale(language)
      ? language
      : runtime.baseLocale

  /** Resolve Intl presentation rules from the active Paraglide locale. */
  const readActiveDateLocale = (): string => dateLocales[runtime.getLocale()]

  /** Read the installation default language stamped onto `<html>` by the server, if valid. */
  const readDocumentDefaultLanguage = (): L | undefined => {
    if (typeof document === 'undefined') return undefined
    const stamped = document.documentElement.dataset.defaultLanguage
    return stamped !== undefined && runtime.isLocale(stamped) ? stamped : undefined
  }

  /**
   * Apply a UI language to the Paraglide runtime without triggering a page reload,
   * updating `<html lang>` and notifying React subscribers when the locale changes.
   */
  const syncLocale = (language: string | null | undefined): L => {
    const previous = runtime.getLocale()
    const resolved = resolveSupportedLanguage(language)
    // Configured locale strategies are synchronous, so switching needs no awaited promise.
    void runtime.setLocale(resolved, { reload: false })
    if (typeof document !== 'undefined') {
      document.documentElement.lang = resolved
    }
    if (resolved !== previous) {
      for (const listener of listeners) listener()
    }
    return resolved
  }

  /** Apply the server-stamped default language before the first React paint. */
  const initializeLocaleFromDocument = (): L =>
    syncLocale(readDocumentDefaultLanguage() ?? runtime.baseLocale)

  /** Apply the active company's UI language to the i18n runtime. */
  const syncLocaleFromCompany = (language: string | undefined): void => {
    syncLocale(language)
  }

  return {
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
  }
}
