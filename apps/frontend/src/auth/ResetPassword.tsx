import { useEffect, useId, useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Card, CardContent } from '@/components/ui/card'
import { APP_NAME } from '@capacitylens/shared/brand'
import {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  getPasswordLengthFailure,
} from '@capacitylens/shared/domain/password'
import { resolveResetPasswordFailureMessage } from './resetPasswordFailure'
import { m } from '@/i18n'
import { authApi } from './authApi'
import { readLinkToken } from './authEntryRoute'

// Password recovery must render before a session exists. The server enforces token consumption and password policy.

/**
 * `checking`: the link is being inspected; `invalid`: the server refused it or it has no token;
 * `unavailable`: it could not be inspected, which says nothing about the link itself.
 */
type State =
  | { kind: 'checking' }
  | { kind: 'invalid' }
  | { kind: 'unavailable' }
  | { kind: 'form' }
  | { kind: 'working' }
  | { kind: 'done' }
  | { kind: 'unknown' }

interface ResetPasswordViewProps {
  state: State
  password: string
  confirm: string
  error: string | null
  passwordId: string
  confirmId: string
  errorId: string
  setPassword: (value: string) => void
  setConfirm: (value: string) => void
  submit: (event: FormEvent) => void
  hasToken: boolean
  retryInspection: () => void
}

/** Inspects the link on load, and again on retry, so a spent link is reported before any typing. */
function useResetLinkInspection(token: string | undefined, setState: (state: State) => void) {
  const [inspection, setInspection] = useState(0)
  useEffect(() => {
    if (!token) return
    let current = true
    authApi
      .inspectPasswordReset(token)
      .then(({ data, error: failure }) => {
        // Only the server's answer about the link is authoritative; an outage is not an invalid link.
        // A refused link answers 400, or 422 when request validation rejects the token.
        const refused = failure && (failure.status === 400 || failure.status === 422)
        if (!current) return
        if (failure && !refused) setState({ kind: 'unavailable' })
        else setState({ kind: data?.valid ? 'form' : 'invalid' })
      })
      .catch((failure: unknown) => {
        console.warn('ResetPassword: link inspection failed', failure)
        if (current) setState({ kind: 'unavailable' })
      })
    return () => {
      current = false
    }
  }, [token, inspection, setState])
  return () => {
    setState({ kind: 'checking' })
    setInspection((count) => count + 1)
  }
}

function LinkStatus({ state, hasToken, retryInspection }: ResetPasswordViewProps) {
  if (state.kind === 'checking') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {m.reset_checking()}
      </p>
    )
  }
  if (state.kind === 'unavailable') {
    return (
      <div className="flex flex-col gap-3">
        <p role="alert" data-testid="reset-unavailable" className="text-sm">
          {m.reset_check_unavailable()}
        </p>
        <div className="flex justify-end">
          <Button size="sm" variant="outline" onClick={retryInspection}>
            {m.reset_retry()}
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <p role="alert" data-testid="reset-invalid" className="text-sm">
        {hasToken ? m.reset_err_invalid() : m.reset_err_missing_token()}
      </p>
      <div className="flex justify-end">
        <Button size="sm" render={<a href="/">{m.reset_go_signin()}</a>} />
      </div>
    </div>
  )
}

function useResetPasswordTitle() {
  useEffect(() => {
    document.title = `${m.reset_title()} · ${APP_NAME}`
  }, [])
}

function resolvePasswordValidationError(
  token: string | undefined,
  password: string,
  confirm: string
) {
  if (!token) return m.reset_err_missing_token()
  const lengthFailure = getPasswordLengthFailure(password)
  if (lengthFailure === 'too-short') return m.reset_err_short({ min: MIN_PASSWORD_LENGTH })
  if (lengthFailure === 'too-long') return m.reset_err_long({ max: MAX_PASSWORD_LENGTH })
  if (getPasswordLengthFailure(confirm) === 'too-long') {
    return m.reset_err_long({ max: MAX_PASSWORD_LENGTH })
  }
  if (password !== confirm) return m.reset_err_mismatch()
  return null
}

function ResetPasswordForm(props: ResetPasswordViewProps) {
  return (
    <form onSubmit={props.submit} noValidate>
      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel htmlFor={props.passwordId}>{m.reset_new_password()}</FieldLabel>
          <Input
            id={props.passwordId}
            data-testid="reset-new-password"
            type="password"
            autoComplete="new-password"
            value={props.password}
            onChange={(event) => props.setPassword(event.target.value)}
            aria-describedby={props.error ? props.errorId : undefined}
            autoFocus
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={props.confirmId}>{m.reset_confirm_password()}</FieldLabel>
          <Input
            id={props.confirmId}
            data-testid="reset-confirm-password"
            type="password"
            autoComplete="new-password"
            value={props.confirm}
            onChange={(event) => props.setConfirm(event.target.value)}
            aria-describedby={props.error ? props.errorId : undefined}
          />
        </Field>
        <FieldError id={props.errorId}>{props.error}</FieldError>
        <div className="flex justify-end">
          <Button
            size="sm"
            type="submit"
            data-testid="reset-submit"
            disabled={props.state.kind === 'working'}
          >
            {m.reset_submit()}
          </Button>
        </div>
        {props.state.kind === 'working' && (
          <p role="status" className="text-sm text-muted-foreground">
            {m.reset_working()}
          </p>
        )}
      </FieldGroup>
    </form>
  )
}

function ResetPasswordView(props: ResetPasswordViewProps) {
  const { state } = props
  return (
    <div className="flex min-h-full items-center justify-center bg-canvas p-6">
      <main className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mb-1 text-2xl font-bold text-brand">{APP_NAME}</div>
          <h1 className="text-lg font-semibold text-ink">{m.reset_title()}</h1>
          {state.kind !== 'done' && (
            <p className="text-sm text-muted-foreground">{m.reset_subtitle()}</p>
          )}
        </div>
        <Card className="gap-4 py-4">
          <CardContent className="px-4">
            {(state.kind === 'checking' ||
              state.kind === 'invalid' ||
              state.kind === 'unavailable') && <LinkStatus {...props} />}
            {(state.kind === 'form' || state.kind === 'working') && (
              <ResetPasswordForm {...props} />
            )}
            {(state.kind === 'done' || state.kind === 'unknown') && (
              <div className="flex flex-col gap-3">
                <p
                  role="status"
                  data-testid="reset-success"
                  className="text-sm font-medium text-ink"
                >
                  {state.kind === 'done' ? m.reset_success() : m.reset_unknown_outcome()}
                </p>
                <div className="flex justify-end">
                  <Button
                    size="sm"

                    render={<a href="/">{m.reset_go_signin()}</a>}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

/** Redeems a single-use password-reset token and shows the result. A successful reset returns to sign-in through a full reload so authentication is rechecked. */
export function ResetPassword() {
  const token = readLinkToken(useLocation().hash)
  return <ResetPasswordFlow key={token} token={token} />
}

function ResetPasswordFlow({ token }: { token: string | undefined }) {
  const [state, setState] = useState<State>(token ? { kind: 'checking' } : { kind: 'invalid' })
  const retryInspection = useResetLinkInspection(token, setState)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  // Stable ids so both inputs can point at the shared form-level error (WCAG 3.3.1), the
  // SignInScreen idiom: describedby re-announces the reason as the user navigates back.
  const passwordId = useId()
  const confirmId = useId()
  const errorId = useId()

  // Per-route document.title (WCAG 2.4.2). This route renders outside AppShell (see router.tsx),
  // so the shell's nav-driven title effect never covers it (the InviteAccept idiom).
  useResetPasswordTitle()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!token) {
      setError(m.reset_err_missing_token())
      return
    }
    const validationError = resolvePasswordValidationError(token, password, confirm)
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    setState({ kind: 'working' })
    try {
      const res = await authApi.resetPassword({ newPassword: password, token })
      if (!res.error) {
        setState({ kind: 'done' })
        return
      }
      // A proxy-generated timeout/5xx can arrive after the upstream consumed the one-use token and
      // changed the password. Do not reopen the form and invite a misleading retry; use the same
      // honest verification path as a transport failure.
      if (res.error.status === 408 || res.error.status >= 500) {
        setError(null)
        setState({ kind: 'unknown' })
        return
      }
      setError(
        resolveResetPasswordFailureMessage(
          res.error.code ? { code: res.error.code } : {},
          res.error.status
        )
      )
      setState({ kind: 'form' })
    } catch (cause) {
      // A pre-response transport error (server down, DNS, offline), surface a generic, actionable
      // message rather than a dead end, and log the real cause for debugging.
      console.error('ResetPassword: reset request failed', cause)
      setError(null)
      setState({ kind: 'unknown' })
    }
  }

  return (
    <ResetPasswordView
      state={state}
      password={password}
      confirm={confirm}
      error={error}
      passwordId={passwordId}
      confirmId={confirmId}
      errorId={errorId}
      setPassword={setPassword}
      setConfirm={setConfirm}
      submit={(event) => void submit(event)}
      hasToken={Boolean(token)}
      retryInspection={retryInspection}
    />
  )
}
