import { useState } from 'react'
import { matchPath, useLocation, useNavigate } from 'react-router'
import { useCompanySummaries } from '@/auth/useCompanySummaries'
import { ACCOUNT_LINK } from '@/lib/navLinks'
import { useStore } from '@/store/useStore'
import { useCompanyEntry } from './app-shell/companyEntry'
import { useCompanyLocale, useBeforeUnloadWarning, useDocumentTitle } from './app-shell/pageEffects'
import { useNoticeBridge } from './app-shell/shellNotices'
import { useGlobalShortcuts } from './app-shell/globalShortcuts'

/** Owns AppShell's bootstrap handoff, company gate, global effects, shortcuts and notice bridge. */
export function useAppShellViewModel() {
  // PermissionProvider owns active-company refreshes and publishes the validated directory.
  useCompanySummaries()
  const notice = useStore((state) => state.notice)
  const setNotice = useStore((state) => state.setNotice)
  const dirtyForm = useStore((state) => state.dirtyForm)
  const undo = useStore((state) => state.undoSchedule)
  const redo = useStore((state) => state.redoSchedule)
  const companies = useStore((state) => state.data.companies)
  const companySummaries = useStore((state) => state.companySummaries)
  const companySummariesComplete = useStore((state) => state.companySummariesComplete)
  const hydrated = useStore((state) => state.hydrated)
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const masqueradeActive = useStore((state) => state.masquerade.kind === 'active')
  // Company summaries keep the company gate valid while the selected company's authoritative set is still loading. Child content remains behind its hydration gate.
  const hasActiveCompany = [...companies, ...companySummaries].some(
    (company) => company.id === activeCompanyId
  )
  const allowWithoutActiveCompany =
    matchPath({ path: ACCOUNT_LINK.to, end: true }, pathname) !== null || masqueradeActive
  useCompanyEntry({
    companySummaries,
    companySummariesComplete,
    activeCompanyId,
    hash,
    hydrated,
    navigate,
    pathname,
    search,
  })
  const { activeLanguage, activeLanguagePending } = useCompanyLocale(companies, activeCompanyId)
  useDocumentTitle({
    activeLanguage,
    activeLanguagePending,
    pathname,
    pageShown: !hydrated || hasActiveCompany || allowWithoutActiveCompany,
  })
  useBeforeUnloadWarning(dirtyForm)
  useNoticeBridge(notice, setNotice)
  useGlobalShortcuts({ redo, setPaletteOpen, undo })

  return {
    hasActiveCompany,
    allowWithoutActiveCompany,
    paletteOpen,
    closePalette: () => setPaletteOpen(false),
  }
}
