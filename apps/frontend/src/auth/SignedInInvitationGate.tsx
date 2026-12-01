import { useEffect } from 'react'
import { APP_NAME } from '@capacitylens/shared/brand'
import { m } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SignOutButton } from './SignOutButton'

type SignedInInvitationGateProps = {
  email: string | null
  /** Ends the session and reloads this same invitation URL, so the link opens signed out. */
  onSignOut: () => Promise<void> | void
}

/**
 * Shown instead of the app when a signed-in person opens an invitation link. An invitation creates
 * a new account, so it can only be accepted signed out; the link's fragment stays in the address
 * bar until then.
 */
export function SignedInInvitationGate({ email, onSignOut }: SignedInInvitationGateProps) {
  useEffect(() => {
    document.title = `${m.signed_in_invitation_heading()} · ${APP_NAME}`
  }, [])
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <main className="w-full max-w-md" data-testid="signed-in-invitation">
        <Card>
          <CardHeader className="text-center">
            <div className="text-2xl font-bold text-brand">{APP_NAME}</div>
            <CardTitle>
              <h1>{m.signed_in_invitation_heading()}</h1>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {email && (
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {m.limited_signed_in_as({ email })}
              </p>
            )}
            <p className="text-sm">{m.signed_in_invitation_body()}</p>
            <SignOutButton onSignOut={onSignOut}>{m.limited_sign_out()}</SignOutButton>
            <Button asChild variant="link">
              <a href="/">{m.signed_in_invitation_go_to_app({ app: APP_NAME })}</a>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
