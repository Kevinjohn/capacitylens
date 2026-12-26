import { CompanySetup } from './CompanySetup'
import { CompanySetupRecoveryError } from './companySetupError'
import { lazy, Suspense, useCallback, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { readFreshBootstrapDirectory } from './useCompanySummaries'
import { resolvePublicAuthEntry } from './authEntryRoute'
import { isCancelledError, useQuery } from '@tanstack/react-query'
import { useStore } from '@/store/useStore'
import { AUTH_STATUS_QUERY_KEY, clearScopedQueries, queryClient } from '@/api/queryClient'
import { masqueradeModel } from './masqueradeModelInstance'
import { AuthContext } from './authContext'
import { m, syncLocale, useLocale } from '@/i18n'
import { Button } from '@/components/ui/button'
import { AUTH_INVALIDATION_STORAGE_KEY, signOutAndReload } from './signOut'
import { APP_NAME } from '@capacitylens/shared/brand'
import type { AuthStatusResult } from './authStatus'
import { fetchBootstrapAuthStatus } from './fetchAuthStatus'
import { AuthLoading } from './authScreens'
import { AccessScreen } from './AccessScreens'
import { SignedInInvitationGate } from './SignedInInvitationGate'
import { usePendingInvitationFragment } from './useInvitationLink'
import { useAuthContextValue } from './useAuthContextValue'

// Auth gate checks GET /api/v1/bootstrap at boot and on the session-recheck triggers; a signed-out answer replaces everything
// with the SignInScreen. The screen is a lazy chunk so interactive auth forms never load unless a sign-in is actually shown.

const SignInScreen = lazy(() =>
  import('./SignInScreen').then((screenModule) => ({ default: screenModule.SignInScreen }))
)

type CheckMode = 'report-error' | 'keep-previous'
type PassAuthStatus = Extract<AuthStatusResult, { kind: 'pass' }>
interface CheckAuthOptions {
  seedCompanyDirectory?: boolean
  acceptPass?: (next: PassAuthStatus) => boolean
}
type CheckAuth = (mode: CheckMode, options?: CheckAuthOptions) => Promise<AuthStatusResult | null>
/** How one session check publishes its result, and whether it seeds companies or revalidates planning. */
type CheckTrigger = {
  mode: CheckMode
  revalidatePlanning: boolean
  seedCompanyDirectory: boolean
  acceptPass?: (next: PassAuthStatus) => boolean
}

const CHECKING: AuthStatusResult = { kind: 'checking' }
const BOOT_CHECK: CheckTrigger = {
  mode: 'report-error',
  revalidatePlanning: false,
  seedCompanyDirectory: true,
}
// Checks the query starts itself (a visible tab, the 5-minute cadence) and window focus: an
// unresolved check keeps the current snapshot, skips querying companies, and reconciles planning.
const SESSION_RECHECK: CheckTrigger = {
  mode: 'keep-previous',
  revalidatePlanning: true,
  seedCompanyDirectory: false,
}
const SESSION_RECHECK_INTERVAL_MS = 300_000

/** Publishes one check: a refused identity clears private data first; an unresolved later check
 * keeps the previous snapshot. */
function publishAuthCheck(
  previous: AuthStatusResult,
  next: AuthStatusResult | null,
  mode: CheckMode
): AuthStatusResult {
  if (next === null) return previous
  if (next.kind === 'error' && mode === 'keep-previous') {
    console.warn(
      'AuthProvider: /api/v1/bootstrap refresh failed; keeping the previous auth snapshot'
    )
    return previous
  }
  if (next.kind === 'signIn' || (next.kind === 'pass' && next.accessGate !== undefined)) {
    // A gated pass has just adopted the bootstrap's request proof; dropping it while view-as is
    // already inactive would refuse the gate's own requests, such as Ask for access.
    if (next.kind === 'signIn' || useStore.getState().masquerade.kind !== 'inactive') {
      masqueradeModel.invalidate()
    }
    clearScopedQueries()
    useStore.getState().clearPlanning()
  }
  // Screens shown before any company is active render in the installation's default language.
  // Once a company is open, AppShell's useCompanyLocale owns the company-scoped language.
  // While staying on Company Setup (or transitioning straight out of it after creating a company),
  // keep the language the owner selected so a focus refresh or post-create recheck cannot flash
  // back to the installation default.
  const wasInCompanySetup =
    previous.kind === 'pass' && previous.companySetupRequired && !previous.accessGate
  const keepingSetupLocale = wasInCompanySetup && next.kind === 'pass' && !next.accessGate
  if (next.kind === 'signIn') {
    syncLocale(next.defaultLanguage)
  } else if (
    next.kind === 'pass' &&
    next.defaultLanguage !== undefined &&
    !keepingSetupLocale &&
    (next.companySetupRequired ||
      next.accessGate !== undefined ||
      useStore.getState().activeCompanyId === null)
  ) {
    syncLocale(next.defaultLanguage)
  }
  return next
}

function useCompanyAccessReady(status: AuthStatusResult, onCompanyAccessReady?: () => void) {
  const companyAccessSignalled = useRef(false)
  const ready = status.kind === 'pass' && !status.companySetupRequired && !status.accessGate
  useEffect(() => {
    if (!ready) {
      companyAccessSignalled.current = false
      return
    }
    if (companyAccessSignalled.current) return
    companyAccessSignalled.current = true
    onCompanyAccessReady?.()
  }, [onCompanyAccessReady, ready])
}

const authQueryOptions = {
  queryKey: AUTH_STATUS_QUERY_KEY,
  retry: false,
  gcTime: 0,
  networkMode: 'always',
} as const

async function runAuthCheck(signal: AbortSignal, trigger?: CheckTrigger) {
  const previous = queryClient.getQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY)
  // Cold boot and explicit checks request and publish the company directory; background cadence
  // and window-focus rechecks omit it so the server does not query companies and discard them.
  const { mode, revalidatePlanning, seedCompanyDirectory, acceptPass } =
    trigger ?? (previous === undefined ? BOOT_CHECK : SESSION_RECHECK)
  const current = previous ?? CHECKING
  const next = await fetchBootstrapAuthStatus(() => !signal.aborted, {
    seedCompanyDirectory,
  })
  if (signal.aborted) return { published: current, next: null }
  const published =
    next?.kind === 'pass' && acceptPass && !acceptPass(next)
      ? current
      : publishAuthCheck(current, next, mode)
  if (revalidatePlanning && next?.kind === 'pass' && useStore.getState().activeCompanyId !== null) {
    void useStore.getState().revalidatePlanning()
  }
  return { published, next }
}

/** The session check: one query under its own key (uses `useQuery` directly rather than
 * `api.<route>.queryOptions` so checks can publish through `publishAuthCheck`, trigger
 * `revalidatePlanning`, and join or replace in-flight reads via `query.fetch`). It checks at
 * mount, when the tab becomes visible and every 5 minutes while a visible tab has a company open;
 * window focus refetches it too. */
function useAuthStatus() {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const checkSeq = useRef(0)
  const { data, refetch } = useQuery(
    {
      ...authQueryOptions,
      queryFn: async ({ signal }) => {
        const check = await runAuthCheck(signal)
        return check.published
      },
      refetchInterval: activeCompanyId === null ? false : SESSION_RECHECK_INTERVAL_MS,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
      refetchOnReconnect: false,
    },
    queryClient
  )
  const status = data ?? CHECKING
  const setStatus = useCallback((next: AuthStatusResult) => {
    queryClient.setQueryData(AUTH_STATUS_QUERY_KEY, next)
  }, [])
  // Manual checks replace an in-flight recheck. With no cached result they join the boot read.
  const checkAuth: CheckAuth = useCallback(async (mode, options) => {
    const requestId = ++checkSeq.current
    const query = queryClient.getQueryCache().find<AuthStatusResult>({
      queryKey: AUTH_STATUS_QUERY_KEY,
    })
    if (!query) return null
    const joiningBootRead = query.state.data === undefined && query.state.fetchStatus === 'fetching'
    let result: { next: AuthStatusResult | null } | undefined
    try {
      const joined = joiningBootRead
        ? await query.fetch(undefined, { cancelRefetch: false })
        : await query.fetch(
            {
              ...authQueryOptions,
              queryFn: async ({ signal }) => {
                const checked = await runAuthCheck(signal, {
                  mode,
                  revalidatePlanning: false,
                  seedCompanyDirectory: options?.seedCompanyDirectory ?? true,
                  ...(options?.acceptPass ? { acceptPass: options.acceptPass } : {}),
                })
                result = checked
                return checked.published
              },
            },
            { cancelRefetch: true }
          )
      if (requestId !== checkSeq.current) return null
      return result ? result.next : joined.kind === 'checking' ? null : joined
    } catch (error) {
      if (!isCancelledError(error)) console.warn('AuthProvider: session query failed')
      return null
    }
  }, [])
  const refreshAuth = useCallback(async () => {
    await checkAuth('keep-previous')
  }, [checkAuth])
  // Window focus joins a check already in flight, so focus and visibility together send one.
  const recheckSession = useCallback(async () => {
    await refetch({ cancelRefetch: false })
  }, [refetch])
  return { status, setStatus, checkAuth, refreshAuth, recheckSession }
}

function useAuthRevalidation({
  planningAuthLossVersion,
  refreshAuth,
  recheckSession,
}: {
  planningAuthLossVersion: number
  refreshAuth: () => Promise<void>
  recheckSession: () => Promise<void>
}) {
  const previousAuthLossVersion = useRef(planningAuthLossVersion)
  useEffect(() => {
    if (planningAuthLossVersion !== previousAuthLossVersion.current) {
      void refreshAuth()
    }
    previousAuthLossVersion.current = planningAuthLossVersion
  }, [planningAuthLossVersion, refreshAuth])
  // The query refetches on visibilitychange; window focus is this one listener, so no other
  // query starts refetching on focus.
  useEffect(() => {
    const recheckOnFocus = () => {
      if (document.visibilityState !== 'visible') return
      void recheckSession()
    }
    window.addEventListener('focus', recheckOnFocus)
    return () => window.removeEventListener('focus', recheckOnFocus)
  }, [recheckSession])
}

function useAuthInvalidation({
  checkAuth,
  setStatus,
}: {
  checkAuth: CheckAuth
  setStatus: (status: AuthStatusResult) => void
}) {
  useEffect(() => {
    const resetOnAuthInvalidation = (event: StorageEvent) => {
      if (event.key !== AUTH_INVALIDATION_STORAGE_KEY) return
      masqueradeModel.invalidate()
      clearScopedQueries()
      useStore.getState().clearPlanning()
      setStatus(CHECKING)
      void checkAuth('report-error')
    }
    window.addEventListener('storage', resetOnAuthInvalidation)
    return () => window.removeEventListener('storage', resetOnAuthInvalidation)
  }, [checkAuth, setStatus])
}

function SignInGate({
  status,
  children,
  authContextValue,
}: {
  status: Extract<AuthStatusResult, { kind: 'signIn' }>
  children: ReactNode
  authContextValue: ReturnType<typeof useAuthContextValue>
}) {
  const publicEntry = resolvePublicAuthEntry(window.location.pathname)
  if (publicEntry === 'password-reset') return <>{children}</>
  if (publicEntry === 'invitation' || publicEntry === 'email-verification') {
    return <AuthContext.Provider value={authContextValue}>{children}</AuthContext.Provider>
  }
  return (
    <Suspense fallback={<AuthLoading message={m.auth_loading_sign_in()} />}>
      <SignInScreen
        needsSetup={status.needsSetup}
        passwordResetEmail={status.passwordResetEmail}
        allowOpenSignUp={status.allowOpenSignUp}
        degraded={status.degraded}
        hadUnsavedChanges={status.hadUnsavedChanges}
        onSignedIn={() => {
          window.location.reload()
        }}
      />
    </Suspense>
  )
}

function AuthError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">{m.auth_verify_session_failed()}</h1>
        <p role="alert" className="mt-2 text-muted-foreground">
          {message}
        </p>
        <Button variant="link" className="mt-4" onClick={retry}>
          {m.common_try_again()}
        </Button>
      </div>
    </main>
  )
}

function AuthenticatedGate({
  children,
  authContextValue,
}: {
  children: ReactNode
  authContextValue: ReturnType<typeof useAuthContextValue>
}) {
  return <AuthContext.Provider value={authContextValue}>{children}</AuthContext.Provider>
}
function hasSoleCompanyOwnership(userId: string): boolean {
  const companies = readFreshBootstrapDirectory(userId)
  return companies !== null && companies.length === 1 && companies[0]?.role === 'owner'
}

/** Provides server-verified authentication state and a retryable boot gate. Unresolved later checks preserve the current snapshot, while a confirmed 401 opens sign-in. */
export function AuthProvider({
  children,
  onCompanyAccessReady,
}: {
  children: ReactNode
  /** Starts company-data hydration after /me admits access; the callback must be idempotent under StrictMode effect replay. */
  onCompanyAccessReady?: () => void
}) {
  return (
    <AuthenticatedAppProvider {...(onCompanyAccessReady ? { onCompanyAccessReady } : {})}>
      {children}
    </AuthenticatedAppProvider>
  )
}

function AuthenticatedAppProvider({
  children,
  onCompanyAccessReady,
}: {
  children: ReactNode
  onCompanyAccessReady?: () => void
}) {
  const activeLocale = useLocale()
  const planningAuthLossVersion = useStore((state) => state.planningAuthLossVersion)
  const { status, setStatus, checkAuth, refreshAuth, recheckSession } = useAuthStatus()
  useCompanyAccessReady(status, onCompanyAccessReady)
  useAuthRevalidation({ planningAuthLossVersion, refreshAuth, recheckSession })
  useAuthInvalidation({ checkAuth, setStatus })
  usePendingInvitationFragment(
    (status.kind === 'checking' || status.kind === 'error') &&
      resolvePublicAuthEntry(window.location.pathname) === 'invitation'
  )

  useEffect(() => {
    if (status.kind === 'error') {
      document.title = `${m.auth_verify_session_failed()} · ${APP_NAME}`
    }
  }, [activeLocale, status.kind])

  const signOut = useCallback(async () => {
    await signOutAndReload()
  }, [])

  const authContextValue = useAuthContextValue(status, refreshAuth, signOut)

  if (status.kind === 'checking') return <AuthLoading message={m.auth_checking_session()} />
  if (status.kind === 'error') {
    return (
      <AuthError
        message={status.message}
        retry={() => {
          setStatus(CHECKING)
          void checkAuth('report-error')
        }}
      />
    )
  }
  if (status.kind === 'signIn') {
    return (
      <SignInGate status={status} authContextValue={authContextValue}>
        {children}
      </SignInGate>
    )
  }
  // An invitation creates a new account, so a signed-in person must sign out before accepting it,
  // whatever limited screen or setup step would otherwise apply.
  if (resolvePublicAuthEntry(window.location.pathname) === 'invitation') {
    return <SignedInInvitationGate email={status.user.email ?? null} />
  }
  // The address confirmation page stays reachable from the limited screen that asks for it, and an
  // emailed password-reset link opens whatever limited screen or setup step applies.
  const publicEntry = resolvePublicAuthEntry(window.location.pathname)
  const publicRecoveryRoute =
    (status.accessGate === 'verify-email' && publicEntry === 'email-verification') ||
    publicEntry === 'password-reset'
  if (status.accessGate && !publicRecoveryRoute) {
    return (
      <AccessScreen
        gate={status.accessGate}
        user={status.user}
        {...(status.admission ? { admission: status.admission } : {})}
        onSignOut={signOut}
        onRefresh={async () => {
          await checkAuth('report-error')
        }}
      />
    )
  }
  if (publicRecoveryRoute) {
    return <AuthenticatedGate authContextValue={authContextValue}>{children}</AuthenticatedGate>
  }
  if (status.companySetupRequired) {
    return (
      <CompanySetup
        defaultLanguage={status.defaultLanguage}
        onSignOut={signOut}
        onConflict={async () => {
          // A conflict may be another tab's success or an installation that this identity cannot own.
          const isAdoptedOwner = (pass: PassAuthStatus) =>
            !pass.companySetupRequired && !pass.accessGate && hasSoleCompanyOwnership(pass.user.id)
          const next = await checkAuth('keep-previous', {
            seedCompanyDirectory: true,
            acceptPass: isAdoptedOwner,
          })
          if (!next || next.kind === 'error') {
            throw new CompanySetupRecoveryError('conflict_verify_failed')
          }
          if (next.kind === 'signIn') return true
          return next.kind === 'pass' && isAdoptedOwner(next)
        }}
        onCreated={async () => {
          const next = await checkAuth('report-error')
          if (
            !next ||
            next.kind === 'error' ||
            (next.kind === 'pass' && next.companySetupRequired)
          ) {
            throw new CompanySetupRecoveryError('refresh_failed')
          }
        }}
      />
    )
  }
  return <AuthenticatedGate authContextValue={authContextValue}>{children}</AuthenticatedGate>
}
