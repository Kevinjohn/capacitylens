import { SearchIcon } from 'lucide-react'
import { Button } from './ui/button'
import { Suspense, useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { matchPath, Outlet, useLocation, useNavigate } from 'react-router'
import { GettingStarted } from './GettingStarted'
import { AppToaster } from './ui/toast'
import { useStore } from '@/store/useStore'
import { CommandPalette } from './CommandPalette'
import { PermissionProvider } from '@/auth/PermissionProvider'
import { RotateHint } from './RotateHint'
import { ContentLoadingState } from './common/LoadingState'
import { Alert, AlertDescription } from './ui/alert'
import { m } from '@/i18n'
import { ACCOUNT_LINK } from '@/lib/navLinks'
import { AppEntryGate } from './AppEntryGate'
import { useAppShellViewModel } from './useAppShellViewModel'
import { useVisibleRoutes } from './useVisibleRoutes'
import { AppSidebar } from './AppSidebar'
import { SidebarProvider, SidebarTrigger, useSidebar } from './ui/sidebar'
import { readPlanningProblem } from '@/data/planning/planningNotices'
import { useAuth } from '@/auth/authContext'
import { ProductOrientation } from './ProductOrientation'
import { MasqueradeBanner } from './MasqueradeBanner'
import { buildMasqueradeBannerContent } from './masqueradeBannerContent'
import { useProductOrientation } from './useProductOrientation'
import type { AppOutletContext } from './HelpView'

function MobileSidebarTrigger() {
  const { openMobile } = useSidebar()
  return (
    <SidebarTrigger
      aria-expanded={openMobile}
      aria-label={openMobile ? m.nav_collapse_menu() : m.nav_expand_menu()}
    />
  )
}

function AppShellLoader() {
  return <ContentLoadingState />
}

type GatedAppProps = {
  hydrated: boolean
  hasActiveCompany: boolean
  ambiguousCompanyDirectory: boolean
  allowWithoutActiveCompany: boolean
  activeCompanyId: ReturnType<typeof useStore.getState>['activeCompanyId']
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  dirtyForm: boolean
  paletteOpen: boolean
  openPalette: () => void
  closePalette: () => void
  masqueradeBanner: ReturnType<typeof buildMasqueradeBannerContent>
  navigate: ReturnType<typeof useNavigate>
}

function GatedApp({
  hydrated,
  hasActiveCompany,
  ambiguousCompanyDirectory,
  allowWithoutActiveCompany,
  activeCompanyId,
  sidebarOpen,
  setSidebarOpen,
  dirtyForm,
  paletteOpen,
  openPalette,
  closePalette,
  masqueradeBanner,
  navigate,
}: GatedAppProps) {
  const { user } = useAuth()
  const orientation = useProductOrientation({
    userId: user?.id ?? null,
    companyId: activeCompanyId,
  })

  return (
    <AppEntryGate
      hydrated={hydrated}
      hasActiveCompany={hasActiveCompany}
      ambiguousCompanyDirectory={ambiguousCompanyDirectory}
      allowWithoutActiveCompany={allowWithoutActiveCompany}
    >
      <PermissionProvider>
        <SidebarProvider
          open={sidebarOpen}
          onOpenChange={setSidebarOpen}
          className="h-full min-h-0"
          style={{ '--sidebar-width': '12rem', '--sidebar-width-icon': '3.5rem' } as CSSProperties}
        >
          <GatedSidebar sidebarOpen={sidebarOpen} openPalette={openPalette} />
          {/* prettier-ignore */}
          <GatedMain
            openPalette={openPalette}
            hydrated={hydrated}
            masqueradeBanner={masqueradeBanner}
            navigate={navigate}
            orientation={orientation}
          />
          {paletteOpen && !dirtyForm && <CommandPalette onClose={closePalette} />}
          <RotateHint />
        </SidebarProvider>
      </PermissionProvider>
    </AppEntryGate>
  )
}

function GatedSidebar({
  sidebarOpen,
  openPalette,
}: Pick<GatedAppProps, 'sidebarOpen' | 'openPalette'>) {
  const routes = useVisibleRoutes()
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-(--z-index-skip-link) focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:text-ink focus:shadow focus:ring-2 focus:ring-brand"
      >
        {m.nav_skip_to_content()}
      </a>
      <AppSidebar
        adminLinks={routes.filter(({ sidebar }) => sidebar === 'admin')}
        navLinks={routes.filter(({ sidebar }) => sidebar === 'primary')}
        openPalette={openPalette}
        open={sidebarOpen}
      />
    </>
  )
}

function GatedMain({
  hydrated,
  masqueradeBanner,
  navigate,
  orientation,
  openPalette,
}: Pick<GatedAppProps, 'openPalette' | 'hydrated' | 'masqueradeBanner' | 'navigate'> & {
  orientation: ReturnType<typeof useProductOrientation>
}) {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  // The shell keeps its scroll container between pages. Reset it before the destination
  // focuses a selected record or a section linked by a URL fragment.
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [pathname])
  const loader = <AppShellLoader />
  const projectionChanging = useStore(
    (state) => state.masquerade.kind === 'starting' || state.masquerade.kind === 'ending'
  )
  const planningProblem = useStore((state) => readPlanningProblem(state.planning))
  return (
    <main
      ref={mainRef}
      id="main"
      tabIndex={-1}
      data-orientation-settled={orientation.settled ? 'true' : 'false'}
      className="min-w-0 flex-1 overflow-auto"
    >
      <div className="flex items-center justify-between border-b border-line bg-surface px-3 py-1 md:hidden">
        <MobileSidebarTrigger />
        <Button size="sm" variant="ghost" aria-haspopup="dialog" onClick={openPalette}>
          <SearchIcon aria-hidden="true" />
          {m.nav_search_workspace()}
        </Button>
      </div>
      {masqueradeBanner && <MasqueradeBanner banner={masqueradeBanner} navigate={navigate} />}
      {planningProblem && (
        <Alert variant="destructive" className="rounded-none border-x-0 border-t-0">
          <AlertDescription>
            {planningProblem === 'refused'
              ? m.app_planning_refused()
              : planningProblem === 'unconfirmed'
                ? m.app_planning_unconfirmed()
                : m.app_planning_unavailable()}
          </AlertDescription>
        </Alert>
      )}
      {orientation.visible && (
        <ProductOrientation
          key={orientation.scope}
          focusRequest={orientation.focusRequest}
          onDismiss={orientation.dismiss}
        />
      )}
      <GettingStarted />
      {hydrated && !projectionChanging ? (
        <Suspense fallback={loader}>
          <Outlet context={{ showOrientation: orientation.show } satisfies AppOutletContext} />
        </Suspense>
      ) : (
        loader
      )}
    </main>
  )
}

/** Coordinates application routes, navigation, company notices, and global dialogs. */
export function AppShell() {
  const navigate = useNavigate()
  const { paletteOpen, openPalette, closePalette } = useAppShellViewModel()
  const hydrated = useStore((state) => state.hydrated)
  const masquerade = useStore((state) => state.masquerade)
  const masqueradeBanner = buildMasqueradeBannerContent(masquerade)
  const companies = useStore((state) => state.data.companies)
  const companySummaries = useStore((state) => state.companySummaries)
  const companySummariesAmbiguous = useStore((state) => state.companySummariesAmbiguous)
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  // Company summaries keep the company gate valid while the selected company's authoritative set is still loading. Child content remains behind its hydration gate.
  const activeCompany =
    companies.find((company) => company.id === activeCompanyId) ??
    companySummaries.find((a) => a.id === activeCompanyId)
  const accountRoute =
    matchPath({ path: ACCOUNT_LINK.to, end: true }, useLocation().pathname) !== null

  const dirtyForm = useStore((state) => state.dirtyForm)
  const sidebarOpen = useStore((state) => state.sidebarOpen)
  const setSidebarOpen = useStore((state) => state.setSidebarOpen)

  return (
    <>
      <AppToaster />
      <GatedApp
        hydrated={hydrated}
        hasActiveCompany={activeCompany !== undefined}
        ambiguousCompanyDirectory={companySummariesAmbiguous}
        allowWithoutActiveCompany={
          accountRoute || (masquerade.kind !== 'inactive' && masquerade.state !== undefined)
        }
        activeCompanyId={activeCompanyId}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        dirtyForm={dirtyForm}
        paletteOpen={paletteOpen}
        openPalette={openPalette}
        closePalette={closePalette}
        masqueradeBanner={masqueradeBanner}
        navigate={navigate}
      />
    </>
  )
}
