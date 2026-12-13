import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { m } from '@/i18n'
import { isAccountEmail, normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { authApi } from './authApi'

type ForgotPasswordProps = {
  email: string
  onEmailChange: (email: string) => void
  onBackToSignIn: () => void
}

/** Optional self-service recovery; success never reveals whether an address is registered. */
export function ForgotPassword({ email, onEmailChange, onBackToSignIn }: ForgotPasswordProps) {
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const emailId = useId()
  const errorId = useId()
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const normalizedEmail = normalizeAccountEmail(email)
    if (!isAccountEmail(normalizedEmail)) {
      setError(m.identity_err_email())
      return
    }
    setBusy(true)
    setError(null)
    try {
      const response = await authApi.requestPasswordReset(normalizedEmail)
      if (!response.error) setSent(true)
      else setError(m.sign_in_reset_request_failed())
    } catch {
      // Surface a transport failure inline so password recovery remains retryable without reporting whether the address exists.
      setError(m.sign_in_network_error())
    } finally {
      setBusy(false)
    }
  }
  if (sent) {
    return (
      <div className="mt-3 flex flex-col items-start gap-3">
        <p className="text-sm" role="status" data-testid="forgot-password-confirmation">
          {m.sign_in_reset_confirmation()}
        </p>
        <Button type="button" variant="link" className="h-auto p-0" onClick={onBackToSignIn}>
          {m.sign_in_back_to_sign_in()}
        </Button>
      </div>
    )
  }
  return (
    <form className="mt-3 flex flex-col gap-3" onSubmit={(event) => void submit(event)} noValidate>
      <Field>
        <FieldLabel htmlFor={emailId}>{m.sign_in_email()}</FieldLabel>
        <Input
          id={emailId}
          data-testid="forgot-password-email"
          type="email"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          aria-describedby={error ? errorId : undefined}
        />
      </Field>
      {error && (
        <FieldError id={errorId} role="alert">
          {error}
        </FieldError>
      )}
      <Button type="submit" data-testid="forgot-password-submit" disabled={busy}>
        {m.sign_in_send_reset_link()}
      </Button>
      <Button type="button" variant="link" className="self-start" onClick={onBackToSignIn}>
        {m.sign_in_back_to_sign_in()}
      </Button>
    </form>
  )
}
