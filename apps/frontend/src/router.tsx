/* eslint-disable react-refresh/only-export-components -- route config, not a component module */
import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import { createBrowserRouter, Navigate, useLocation } from 'react-router'
import { PUBLIC_AUTH_ENTRY_PATHS, takeInvitationLink } from './auth/authEntryRoute'
import { useInvitationLink } from './auth/useInvitationLink'
import { AppShell } from './components/AppShell'
import { SchedulerView } from './components/scheduler/SchedulerView'
import { RouteError } from './components/common/ErrorBoundary'
import { NotFound } from './components/common/NotFound'
import { useStore } from './store/useStore'
import { hasDisciplinesEnabled } from './store/selectors'
import { ContentLoadingState, PageLoadingState } from './components/common/LoadingState'
import { usePermissionStatus, useRole } from './auth/permissionContext'
import { resolveCapacityOverviewAccessDecision } from './auth/capacityOverviewAccess'
import { resolveCapacityOverviewAccess } from './store/selectors'
import { useDiagnosticsAccessDecision } from './components/diagnostics/useDiagnosticsAccessDecision'
import { ROUTE_HELP } from './lib/tourAnchors'
import { useLocale } from './i18n'

/**
 * Re-renders a routed element in place whenever the active UI locale changes without remounting
 * the route or losing form state / keyboard focus. React Router stores route elements as stable
 * references across parent re-renders, so without this wrapper `<Outlet />` and `<RouterProvider />`
 * bail out when `AppShell` or `AuthProvider` re-renders on a locale switch.
 */
function LocalizedRoute({ render }: { render: () => ReactNode }) {
  useLocale()
  return <>{render()}</>
}

// The scheduler is the index route (first paint) so it stays eager. The CRUD list
// pages are split out, not needed until navigated to, which trims the initial
// bundle. AppShell wraps <Outlet> in a Suspense boundary for these lazy chunks.
const ResourceList = lazy(() =>
  import('./components/resources/ResourceList').then((resource) => ({
    default: resource.ResourceList,
  }))
)
const CapacityOverviewView = lazy(() =>
  import('./components/capacity-overview/CapacityOverviewView').then((module) => ({
    default: module.CapacityOverviewView,
  }))
)
const DisciplineList = lazy(() =>
  import('./components/disciplines/DisciplineList').then((discipline) => ({
    default: discipline.DisciplineList,
  }))
)
const ClientList = lazy(() =>
  import('./components/clients/ClientList').then((client) => ({ default: client.ClientList }))
)
const ProjectList = lazy(() =>
  import('./components/projects/ProjectList').then((project) => ({ default: project.ProjectList }))
)
const ActivityList = lazy(() =>
  import('./components/activities/ActivityList').then((activity) => ({
    default: activity.ActivityList,
  }))
)
const TimeOffList = lazy(() =>
  import('./components/time-off/TimeOffList').then((timeOffEntry) => ({
    default: timeOffEntry.TimeOffList,
  }))
)
const TeamAccessView = lazy(() =>
  import('./components/team/TeamAccessView').then((module) => ({ default: module.TeamAccessView }))
)
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((module) => ({ default: module.SettingsView }))
)
const DiagnosticsView = lazy(() =>
  import('./components/diagnostics/DiagnosticsView').then((module) => ({
    default: module.DiagnosticsView,
  }))
)
const AccountView = lazy(() =>
  import('./components/account/AccountView').then((module) => ({ default: module.AccountView }))
)
const HelpView = lazy(() =>
  import('./components/HelpView').then((module) => ({ default: module.HelpView }))
)
// Keep invite acceptance outside the company gate so a new identity can inspect and
// accept an invitation before selecting a company. Load its route only when opened.
const InviteAccept = lazy(() =>
  import('./components/invitations/InviteAccept').then((module) => ({
    default: module.InviteAccept,
  }))
)
const VerifyEmail = lazy(() =>
  import('./auth/VerifyEmail').then((module) => ({ default: module.VerifyEmail }))
)
// Keep password reset outside company and sign-in gates so a visitor without a session
// can redeem a reset link.
const ResetPassword = lazy(() =>
  import('./auth/ResetPassword').then((module) => ({ default: module.ResetPassword }))
)

/** Shows a localized loading status while route access is unresolved. */
export function RouteLoading() {
  return <PageLoadingState />
}

/**
 * Renders a view that reads the company date only once a planning read has brought it. Until then
 * it shows the loader, or nothing after a failed read, because the shell's alert names the failure.
 */
export function CompanyDateRoute({ children }: { children: ReactNode }) {
  const today = useStore((state) => state.planning.today)
  const failed = useStore((state) => state.planning.phase.kind === 'failed')
  if (today !== null) return children
  if (failed) return null
  return <ContentLoadingState />
}

// Disciplines is an optional feature (company.disciplinesEnabled). When off, the nav
// entry is hidden, gate the route too so a direct URL / bookmark can't reach the page.
function DisciplineRoute() {
  const enabled = useStore((state) => hasDisciplinesEnabled(state.data, state.activeCompanyId))
  return enabled ? <DisciplineList /> : <Navigate to="/" replace />
}

/**
 * Renders the capacity overview only when company access is allowed. The access setting is on the
 * company's row, so until a planning read has brought that row it shows the loader, or nothing
 * after a failed read, as `CompanyDateRoute` does.
 */
export function CapacityOverviewRoute() {
  const role = useRole()
  const status = usePermissionStatus()
  const access = useStore((state) =>
    resolveCapacityOverviewAccess(state.data, state.activeCompanyId)
  )
  const companyLoaded = useStore((state) =>
    state.data.companies.some((company) => company.id === state.activeCompanyId)
  )
  const failed = useStore((state) => state.planning.phase.kind === 'failed')
  const decision = resolveCapacityOverviewAccessDecision({ role, status, access })
  if (!companyLoaded) return failed ? null : <ContentLoadingState />
  if (decision === 'pending') return <ContentLoadingState />
  return decision === 'allowed' ? (
    <CompanyDateRoute>
      <CapacityOverviewView />
    </CompanyDateRoute>
  ) : (
    <Navigate to="/" replace />
  )
}

/** Renders diagnostics only for authorised Owners or Admins. */
export function DiagnosticsRoute() {
  const decision = useDiagnosticsAccessDecision()
  if (decision === 'pending') return <ContentLoadingState />
  return decision === 'allowed' ? <DiagnosticsView /> : <Navigate to="/" replace />
}

function ActivityRoute() {
  const { hash, key } = useLocation()
  const encodedId = hash.startsWith('#activity=') ? hash.slice('#activity='.length) : ''
  let selectedActivityId: string | undefined
  try {
    selectedActivityId = encodedId ? decodeURIComponent(encodedId) : undefined
  } catch {
    // A malformed bookmark still opens the complete list without selecting an arbitrary row.
  }
  // Only a record link needs a fresh list to reveal its row. Group tabs retain searches and pages.
  return (
    <ActivityList
      key={selectedActivityId === undefined ? undefined : key}
      {...(selectedActivityId === undefined ? {} : { selectedActivityId })}
    />
  )
}

// Clear the fragment before the router records the initial location.
takeInvitationLink()

function InvitationRoute() {
  const invitation = useInvitationLink()
  return (
    <Suspense fallback={<RouteLoading />}>
      <InviteAccept key={invitation.revision} token={invitation.token} />
    </Suspense>
  )
}

/** Defines the application routes and their authentication and error boundaries. */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    // Surface render failures through the branded recovery boundary.
    errorElement: <RouteError />,
    children: [
      {
        index: true,
        element: (
          <LocalizedRoute
            render={() => (
              <CompanyDateRoute>
                <SchedulerView />
              </CompanyDateRoute>
            )}
          />
        ),
      },
      { path: 'overview', element: <LocalizedRoute render={() => <CapacityOverviewRoute />} /> },
      { path: 'resources', element: <LocalizedRoute render={() => <ResourceList />} /> },
      { path: 'disciplines', element: <LocalizedRoute render={() => <DisciplineRoute />} /> },
      { path: 'clients', element: <LocalizedRoute render={() => <ClientList />} /> },
      { path: 'projects', element: <LocalizedRoute render={() => <ProjectList />} /> },
      { path: 'activities', element: <LocalizedRoute render={() => <ActivityRoute />} /> },
      {
        path: 'timeoff',
        element: (
          <LocalizedRoute
            render={() => (
              <CompanyDateRoute>
                <TimeOffList />
              </CompanyDateRoute>
            )}
          />
        ),
      },
      { path: 'team', element: <LocalizedRoute render={() => <TeamAccessView />} /> },
      { path: 'settings', element: <LocalizedRoute render={() => <SettingsView />} /> },
      { path: 'diagnostics', element: <LocalizedRoute render={() => <DiagnosticsRoute />} /> },
      { path: 'account', element: <LocalizedRoute render={() => <AccountView />} /> },
      { path: ROUTE_HELP.slice(1), element: <LocalizedRoute render={() => <HelpView />} /> },
    ],
  },
  {
    // This public route owns its loading and error boundaries because the company shell
    // cannot wrap invitation acceptance before a company is selected.
    path: PUBLIC_AUTH_ENTRY_PATHS.invitation,
    errorElement: <RouteError />,
    element: <LocalizedRoute render={() => <InvitationRoute />} />,
  },
  {
    // Address confirmation links open signed out or on the limited screen for an unconfirmed address.
    path: PUBLIC_AUTH_ENTRY_PATHS.emailVerification,
    errorElement: <RouteError />,
    element: (
      <LocalizedRoute
        render={() => (
          <Suspense fallback={<RouteLoading />}>
            <VerifyEmail />
          </Suspense>
        )}
      />
    ),
  },
  {
    // This public recovery route needs its own loading and error boundaries because
    // visitors redeeming reset links may have no session or company.
    path: PUBLIC_AUTH_ENTRY_PATHS.passwordReset,
    errorElement: <RouteError />,
    element: (
      <LocalizedRoute
        render={() => (
          <Suspense fallback={<RouteLoading />}>
            <ResetPassword />
          </Suspense>
        )}
      />
    ),
  },
  {
    // A navigation miss is not a render failure. Keep it out of RouteError's reload-only path and
    // give stale bookmarks and mistyped URLs a stable route back into the product.
    path: '*',
    element: <LocalizedRoute render={() => <NotFound />} />,
    errorElement: <RouteError />,
  },
])
