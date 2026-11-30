/* eslint-disable react-refresh/only-export-components -- route config, not a component module */
import { lazy, Suspense, useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom'
import { PUBLIC_AUTH_ENTRY_PATHS, takeInvitationLink } from './auth/authEntryRoute'
import { AppShell } from './components/AppShell'
import { SchedulerView } from './components/scheduler/SchedulerView'
import { RouteError } from './components/common/ErrorBoundary'
import { NotFound } from './components/common/NotFound'
import { useStore } from './store/useStore'
import { hasDisciplinesEnabled } from './store/selectors'
import { m } from '@/i18n'
import { usePermissionStatus, useRole } from './auth/permissionContext'
import { resolveCapacityOverviewAccessDecision } from './auth/capacityOverviewAccess'
import { resolveCapacityOverviewAccess } from './store/selectors'
import { useDiagnosticsAccessDecision } from './components/diagnostics/useDiagnosticsAccessDecision'
import { ROUTE_HELP } from './lib/tourAnchors'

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
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <p role="status" className="text-sm text-muted-foreground">
        {m.app_loading()}
      </p>
    </main>
  )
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
  return (
    <p role="status" className="p-6 text-sm text-muted-foreground">
      {m.app_loading()}
    </p>
  )
}

// Disciplines is an optional feature (company.disciplinesEnabled). When off, the nav
// entry is hidden, gate the route too so a direct URL / bookmark can't reach the page.
function DisciplineRoute() {
  const enabled = useStore((state) => hasDisciplinesEnabled(state.data, state.activeCompanyId))
  return enabled ? <DisciplineList /> : <Navigate to="/" replace />
}

/** Renders the capacity overview only when company access is allowed. */
export function CapacityOverviewRoute() {
  const role = useRole()
  const status = usePermissionStatus()
  const access = useStore((state) =>
    resolveCapacityOverviewAccess(state.data, state.activeCompanyId)
  )
  const decision = resolveCapacityOverviewAccessDecision({ role, status, access })
  if (decision === 'pending') {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        {m.app_loading()}
      </p>
    )
  }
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
  if (decision === 'pending') {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        {m.app_loading()}
      </p>
    )
  }
  return decision === 'allowed' ? <DiagnosticsView /> : <Navigate to="/" replace />
}

function ActivityRoute() {
  const { hash } = useLocation()
  const encodedId = hash.startsWith('#activity=') ? hash.slice('#activity='.length) : ''
  let selectedActivityId: string | undefined
  try {
    selectedActivityId = encodedId ? decodeURIComponent(encodedId) : undefined
  } catch {
    // A malformed bookmark still opens the complete list without selecting an arbitrary row.
  }
  return <ActivityList {...(selectedActivityId === undefined ? {} : { selectedActivityId })} />
}

// Clear the fragment before the router records the initial location.
let initialInvitation = takeInvitationLink()

function InvitationRoute() {
  const [invitation, setInvitation] = useState(() => ({
    token: initialInvitation?.token,
    revision: 0,
  }))
  useLayoutEffect(() => {
    initialInvitation = undefined
    const replaceInvitation = (link: NonNullable<ReturnType<typeof takeInvitationLink>>) => {
      setInvitation(({ revision }) => ({ token: link.token, revision: revision + 1 }))
    }
    const pendingLink = takeInvitationLink()
    if (pendingLink) replaceInvitation(pendingLink)

    const onHashChange = () => {
      const link = takeInvitationLink()
      if (link) {
        // Dismiss the old form before any of its pending requests can act on the new link.
        flushSync(() => replaceInvitation(link))
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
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
          <CompanyDateRoute>
            <SchedulerView />
          </CompanyDateRoute>
        ),
      },
      { path: 'overview', element: <CapacityOverviewRoute /> },
      { path: 'resources', element: <ResourceList /> },
      { path: 'disciplines', element: <DisciplineRoute /> },
      { path: 'clients', element: <ClientList /> },
      { path: 'projects', element: <ProjectList /> },
      { path: 'activities', element: <ActivityRoute /> },
      {
        path: 'timeoff',
        element: (
          <CompanyDateRoute>
            <TimeOffList />
          </CompanyDateRoute>
        ),
      },
      { path: 'team', element: <TeamAccessView /> },
      { path: 'settings', element: <SettingsView /> },
      { path: 'diagnostics', element: <DiagnosticsRoute /> },
      { path: 'account', element: <AccountView /> },
      { path: ROUTE_HELP.slice(1), element: <HelpView /> },
    ],
  },
  {
    // This public route owns its loading and error boundaries because the company shell
    // cannot wrap invitation acceptance before a company is selected.
    path: PUBLIC_AUTH_ENTRY_PATHS.invitation,
    errorElement: <RouteError />,
    element: <InvitationRoute />,
  },
  {
    // Address confirmation links open signed out or on the limited screen for an unconfirmed address.
    path: PUBLIC_AUTH_ENTRY_PATHS.emailVerification,
    errorElement: <RouteError />,
    element: (
      <Suspense fallback={<RouteLoading />}>
        <VerifyEmail />
      </Suspense>
    ),
  },
  {
    // This public recovery route needs its own loading and error boundaries because
    // visitors redeeming reset links may have no session or company.
    path: PUBLIC_AUTH_ENTRY_PATHS.passwordReset,
    errorElement: <RouteError />,
    element: (
      <Suspense fallback={<RouteLoading />}>
        <ResetPassword />
      </Suspense>
    ),
  },
  {
    // A navigation miss is not a render failure. Keep it out of RouteError's reload-only path and
    // give stale bookmarks and mistyped URLs a stable route back into the product.
    path: '*',
    element: <NotFound />,
    errorElement: <RouteError />,
  },
])
