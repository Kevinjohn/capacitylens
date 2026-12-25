import { ForgotPassword } from './ForgotPassword'
import { m, useLocale } from '@/i18n'
import { APP_NAME } from '@capacitylens/shared/brand'
import { useEffect, useId, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SignInForm } from './SignInForm'
import { SignUpForm } from './SignUpForm'
import { usePasswordSignIn } from './usePasswordSignIn'

type SignInScreenProps = {
  needsSetup?: boolean
  passwordResetEmail?: boolean
  /** The server offers open sign-up; ignored while setup is needed. */
  allowOpenSignUp?: boolean
  degraded?: boolean
  hadUnsavedChanges?: boolean
  onSignedIn: () => void
}

function useSignInIds() {
  return { email: useId(), password: useId(), error: useId() }
}

/** Renders the public password sign-in screen. */
export function SignInScreen({
  needsSetup = false,
  passwordResetEmail = false,
  allowOpenSignUp = false,
  degraded = false,
  hadUnsavedChanges = false,
  onSignedIn,
}: SignInScreenProps) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<Mode>('signIn')
  const [signUpSent, setSignUpSent] = useState(false)
  const passwordSignIn = usePasswordSignIn({
    setError,
    setBusy,
    onSignedIn,
  })
  const ids = useSignInIds()

  const activeLocale = useLocale()
  useEffect(() => {
    void activeLocale
    document.title = `${m.sign_in_button()} · ${APP_NAME}`
  }, [activeLocale])

  return (
    <SignInView
      needsSetup={needsSetup}
      passwordResetEmail={passwordResetEmail}
      signUpOffered={allowOpenSignUp && !needsSetup}
      mode={
        (mode === 'recovery' && !passwordResetEmail) ||
        (mode === 'signUp' && !(allowOpenSignUp && !needsSetup))
          ? 'signIn'
          : mode
      }
      setMode={(next) => {
        setError(null)
        setMode(next)
      }}
      signUpSent={signUpSent}
      onSignUpSentChange={setSignUpSent}
      degraded={degraded}
      hadUnsavedChanges={hadUnsavedChanges}
      busy={busy}
      error={error}
      setError={setError}
      ids={ids}
      passwordSignIn={passwordSignIn}
    />
  )
}

type Mode = 'signIn' | 'signUp' | 'recovery'

type SignInViewProps = {
  needsSetup: boolean
  passwordResetEmail: boolean
  signUpOffered: boolean
  mode: Mode
  setMode: (mode: Mode) => void
  signUpSent: boolean
  onSignUpSentChange: (sent: boolean) => void
  degraded: boolean
  hadUnsavedChanges: boolean
  busy: boolean
  error: string | null
  setError: Dispatch<SetStateAction<string | null>>
  ids: { email: string; password: string; error: string }
  passwordSignIn: ReturnType<typeof usePasswordSignIn>
}

function SignInView(props: SignInViewProps) {
  const recovering = props.mode === 'recovery' && props.passwordResetEmail
  return (
    <div className="flex min-h-full items-center justify-center bg-canvas p-6">
      <main className="w-full max-w-md">
        <SignInHeading
          needsSetup={props.needsSetup}
          signingUp={props.signUpOffered && props.mode === 'signUp'}
          recovering={recovering}
        />
        <Card className="gap-0 rounded-lg py-0">
          <CardContent className="px-6 py-6 sm:px-8 sm:py-7">
            <SignInNotices
              degraded={props.degraded}
              hadUnsavedChanges={props.hadUnsavedChanges}
              needsSetup={props.needsSetup}
            />
            {/* With no identity yet nobody can sign in; the setup link is the only way forward. */}
            {!props.needsSetup && props.signUpOffered && props.mode === 'signUp' && (
              <SignUpForm
                onBackToSignIn={() => props.setMode('signIn')}
                onSentChange={props.onSignUpSentChange}
              />
            )}
            {!props.needsSetup && props.mode === 'recovery' && props.passwordResetEmail && (
              <ForgotPassword
                email={props.passwordSignIn.email}
                onEmailChange={props.passwordSignIn.setEmail}
                onBackToSignIn={() => props.setMode('signIn')}
              />
            )}
            {!props.needsSetup && props.mode === 'signIn' && (
              <>
                <SignInForm
                  passwordAutoFocus
                  busy={props.busy}
                  error={props.error}
                  ids={props.ids}
                  passwordSignIn={props.passwordSignIn}
                />
                {props.passwordResetEmail && (
                  <Button
                    className="mt-3"
                    variant="link"
                    type="button"
                    data-testid="forgot-password"
                    onClick={() => props.setMode('recovery')}
                  >
                    {m.sign_in_forgot_password()}
                  </Button>
                )}
              </>
            )}
            {props.signUpOffered && !props.signUpSent && props.mode !== 'recovery' && (
              <ModeToggle mode={props.mode} setMode={props.setMode} />
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

function SignInHeading({
  signingUp,
  recovering,
  needsSetup,
}: {
  signingUp: boolean
  recovering: boolean
  needsSetup: boolean
}) {
  return (
    <div className="mb-5 text-left">
      <div className="mb-2 text-sm font-semibold tracking-wide text-brand">{APP_NAME}</div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">
        {signingUp
          ? m.sign_up_heading()
          : recovering
            ? m.sign_in_recovery_heading()
            : m.sign_in_button()}
      </h1>
      {!needsSetup && !signingUp && !recovering && (
        <p className="mt-1 text-sm text-muted-foreground">{m.sign_in_subtitle()}</p>
      )}
    </div>
  )
}

/** Switches between signing in and creating an account when the server offers open sign-up. */
function ModeToggle({ mode, setMode }: { mode: Mode; setMode: (mode: Mode) => void }) {
  const signingUp = mode === 'signUp'
  return (
    <p className="mt-4 text-center text-sm text-muted-foreground">
      {signingUp ? m.sign_in_toggle_prompt() : m.sign_up_toggle_prompt()}{' '}
      <Button
        type="button"
        variant="link"
        className="h-auto p-0"
        data-testid={signingUp ? 'sign-in-mode' : 'sign-up-mode'}
        onClick={() => setMode(signingUp ? 'signIn' : 'signUp')}
      >
        {signingUp ? m.sign_in_toggle_action() : m.sign_up_toggle_action()}
      </Button>
    </p>
  )
}

type SignInNoticesProps = { degraded: boolean; hadUnsavedChanges: boolean; needsSetup: boolean }

function SignInNotices({ degraded, hadUnsavedChanges, needsSetup }: SignInNoticesProps) {
  return (
    <>
      {needsSetup && (
        <div className="mb-4">
          <Alert role="status" data-testid="sign-in-setup-needed">
            <AlertDescription>{m.sign_in_setup_link_needed({ app: APP_NAME })}</AlertDescription>
          </Alert>
        </div>
      )}
      {degraded && (
        <div className="mb-4">
          <Alert variant="warn" role="status">
            <AlertDescription>{m.sign_in_degraded_notice()}</AlertDescription>
          </Alert>
        </div>
      )}
      {hadUnsavedChanges && (
        <div className="mb-4">
          <Alert variant="destructive" role="alert">
            <AlertDescription>{m.sign_in_unsaved_changes_notice()}</AlertDescription>
          </Alert>
        </div>
      )}
    </>
  )
}
