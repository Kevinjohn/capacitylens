import { useEffect } from 'react'
import { matchPath } from 'react-router'
import { APP_NAME } from '@capacitylens/shared/brand'
import { isMasqueradeReloading } from '@/auth/masqueradeModelInstance'
import { syncLocaleFromCompany, useLocale } from '@/i18n'
import { APP_ROUTES } from '@/lib/navLinks'
import { useStore } from '@/store/useStore'
import type { StoreState } from '@/store/types'

// The browser page around the shell: the active company's locale, the document title and the
// unload warning while work is unsaved.

/** Applies the active company's language once its company row has loaded. */
export function useCompanyLocale(
  companies: StoreState['data']['companies'],
  activeCompanyId: StoreState['activeCompanyId']
) {
  const hydratedActiveCompany = companies.find((company) => company.id === activeCompanyId)
  const activeLanguage = hydratedActiveCompany?.language
  const activeLanguagePending = activeCompanyId !== null && hydratedActiveCompany === undefined

  useEffect(() => {
    // Only claim locale ownership while a company is actually active; otherwise AuthProvider's
    // installation default owns pre-company and signed-out surfaces.
    if (activeCompanyId === null || activeLanguagePending) return
    syncLocaleFromCompany(activeLanguage ?? undefined)
  }, [activeCompanyId, activeLanguage, activeLanguagePending])

  return { activeLanguage, activeLanguagePending }
}

interface DocumentTitleInput {
  activeLanguage: StoreState['data']['companies'][number]['language'] | undefined
  activeLanguagePending: boolean
  pathname: string
  /** False while the No company access screen replaces the page and names the document itself. */
  pageShown: boolean
}

/** Names the document after the current section. */
export function useDocumentTitle(input: DocumentTitleInput) {
  const { activeLanguage, activeLanguagePending, pathname, pageShown } = input
  const activeLocale = useLocale()
  useEffect(() => {
    if (!pageShown) return
    void activeLocale
    // Titles name every route, visible or not: a guarded route redirects on its own.
    const match = APP_ROUTES.find(({ to }) => matchPath({ path: to, end: true }, pathname) !== null)
    document.title = match ? `${match.label()} · ${APP_NAME}` : APP_NAME
  }, [pathname, pageShown, activeLanguage, activeLanguagePending, activeLocale])
}

/** Warns before unload while a form is dirty or a planning write is pending. */
export function useBeforeUnloadWarning(dirtyForm: boolean) {
  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isMasqueradeReloading()) return
      if (!dirtyForm && useStore.getState().planning.phase.kind !== 'writing') return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeUnload)
    return () => window.removeEventListener('beforeunload', warnBeforeUnload)
  }, [dirtyForm])
}
