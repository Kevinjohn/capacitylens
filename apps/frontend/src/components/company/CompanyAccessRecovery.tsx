import { useEffect, useRef, useState } from 'react'
import { APP_NAME } from '@capacitylens/shared/brand'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/auth/authContext'
import { SignOutButton } from '@/auth/SignOutButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * Shows loading, or why no unambiguous active company is available, such as a suspended
 * membership. The signed-in person can check again or sign out, so the screen is never a dead end.
 */
export function CompanyAccessRecovery() {
  const companies = useStore((state) => state.companySummaries)
  const complete = useStore((state) => state.companySummariesComplete)
  const ambiguous = useStore((state) => state.companySummariesAmbiguous)
  const loading = !complete && !ambiguous && companies.length <= 1

  if (loading) {
    return (
      <main className="flex min-h-full items-center justify-center bg-canvas p-6">
        <p role="status" className="text-sm text-muted-foreground">
          {m.app_loading()}
        </p>
      </main>
    )
  }
  return (
    <CompanyAccessRecoveryCard
      message={
        ambiguous || companies.length > 1
          ? m.company_directory_ambiguous()
          : m.account_access_no_company_invite()
      }
    />
  )
}

function CompanyAccessRecoveryCard({ message }: { message: string }) {
  const { user, signOut, refreshAuth } = useAuth()
  const [checking, setChecking] = useState(false)
  const inFlight = useRef(false)
  useEffect(() => {
    document.title = `${m.company_access_heading()} · ${APP_NAME}`
  }, [])
  const checkAgain = async () => {
    // One check at a time: repeated clicks do not stack session requests.
    if (inFlight.current) return
    inFlight.current = true
    setChecking(true)
    try {
      // A restored membership shows only in the company list, which re-reads on a new revision.
      useStore.getState().invalidateMemberships()
      await refreshAuth()
    } finally {
      inFlight.current = false
      setChecking(false)
    }
  }
  return (
    <div className="flex min-h-full items-center justify-center bg-canvas p-6">
      <main className="w-full max-w-md" data-testid="company-access-recovery">
        <Card>
          <CardHeader className="text-center">
            <div className="text-2xl font-bold text-brand">{APP_NAME}</div>
            <CardTitle>
              <h1>{m.company_access_heading()}</h1>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {user?.email && (
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {m.limited_signed_in_as({ email: user.email })}
              </p>
            )}
            <p role="alert" className="text-sm text-danger">
              {message}
            </p>
            <Button variant="outline" disabled={checking} onClick={() => void checkAgain()}>
              {m.limited_check_again()}
            </Button>
            <SignOutButton variant="link" onSignOut={signOut}>
              {m.limited_sign_out()}
            </SignOutButton>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
