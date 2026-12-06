import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { APP_NAME } from '@capacitylens/shared/brand'
import { m } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { readInvitationPreview } from '@/account/invitationSignUpApi'
import { readInvitationToken, restoreInvitationLink, takeInvitationLink } from './authEntryRoute'
import { signOutAndReload } from './signOut'
import { SignOutButton } from './SignOutButton'

type LinkState = 'checking' | 'open' | 'spent'

/**
 * Whether the invitation can still be accepted. Only a link the server refuses as invalid is spent;
 * an outage still offers sign-out, which the invitation page then explains.
 */
function useInvitationLinkState(token: string | undefined): LinkState {
  const [state, setState] = useState<LinkState>(token ? 'checking' : 'spent')
  useEffect(() => {
    if (!token) return
    let current = true
    readInvitationPreview(token)
      .then((result) => {
        if (current) setState(result.kind === 'invalid' ? 'spent' : 'open')
      })
      .catch(() => {
        if (current) setState('open')
      })
    return () => {
      current = false
    }
  }, [token])
  return state
}

interface SignedInInvitationGateProps {
  email: string | null
  /** Reloads the page once the invitation link is back in the address bar. */
  reload?: () => void
}

/**
 * Shown instead of the app when a signed-in person opens an invitation link. An invitation creates
 * a new account, so it can only be accepted signed out: Sign out ends this session and reloads the
 * same link. A link that was already used or has expired offers only the way back to the app.
 * Another invitation link opened in the same tab replaces the one shown, as the signed-out page does.
 */
export function SignedInInvitationGate(props: SignedInInvitationGateProps) {
  const [token, setToken] = useState(readInvitationToken)
  useEffect(() => {
    const onHashChange = () => {
      const link = takeInvitationLink()
      // Replace the card at once, as the signed-out invitation page does.
      if (link) flushSync(() => setToken(link.token))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  return <SignedInInvitationCard key={token ?? ''} token={token} {...props} />
}

function SignedInInvitationCard({
  token,
  email,
  reload = () => window.location.reload(),
}: SignedInInvitationGateProps & { token: string | undefined }) {
  const linkState = useInvitationLinkState(token)
  useEffect(() => {
    document.title = `${m.signed_in_invitation_title()} · ${APP_NAME}`
  }, [])
  const signOut = () =>
    signOutAndReload({
      // The newest link taken in this tab, so a sign-out still in flight when another link opened
      // reloads that one, as the signed-out page would show it, even when it carries no token.
      reload: () => {
        const newest = readInvitationToken()
        if (newest) restoreInvitationLink(newest)
        reload()
      },
    })
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <main className="w-full max-w-md" data-testid="signed-in-invitation">
        <Card>
          <CardHeader className="text-center">
            <div className="text-2xl font-bold text-brand">{APP_NAME}</div>
            <CardTitle>
              <h1>
                {linkState === 'spent'
                  ? m.signed_in_invitation_spent_heading()
                  : m.signed_in_invitation_heading()}
              </h1>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {email && (
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {m.limited_signed_in_as({ email })}
              </p>
            )}
            {linkState === 'checking' && (
              <p role="status" className="text-sm text-muted-foreground">
                {m.signed_in_invitation_checking()}
              </p>
            )}
            {linkState === 'spent' && (
              <p role="status" className="text-sm">
                {m.signed_in_invitation_spent()}
              </p>
            )}
            {linkState === 'open' && (
              <>
                <p className="text-sm">{m.signed_in_invitation_body()}</p>
                <SignOutButton onSignOut={signOut}>{m.limited_sign_out()}</SignOutButton>
              </>
            )}
            <Button
              variant={linkState === 'spent' ? 'default' : 'link'}
              render={<a href="/">{m.signed_in_invitation_go_to_app({ app: APP_NAME })}</a>}
            />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
