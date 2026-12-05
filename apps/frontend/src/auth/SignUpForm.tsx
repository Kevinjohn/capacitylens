import { useId, useLayoutEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { isAccountEmail, normalizeAccountEmail } from '@capacitylens/shared/account/validation'
import {
  MAX_NAME_LENGTH,
  countUnicodeCharacters,
  normalizeUserText,
  parseUserName,
} from '@capacitylens/shared/lib/strings'
import { m } from '@/i18n'
import { Button } from '@/components/ui/button'
import { FieldError, FieldGroup } from '@/components/ui/field'
import { authApi } from './authApi'
import { SignInField } from './SignInField'

type State =
  | { kind: 'form'; error: string | null; busy: boolean }
  | { kind: 'sent'; email: string; verificationSent: boolean }

/** The browser's own checks before a request; the server validates again. */
function describeSignUpError(name: string, email: string): string | null {
  if (parseUserName(name) === null) {
    if (!name.trim()) return m.invite_err_name_required()
    if (countUnicodeCharacters(normalizeUserText(name)) > MAX_NAME_LENGTH) {
      return m.validation_text_too_long()
    }
    return m.validation_text_invalid()
  }
  if (!isAccountEmail(email)) return m.identity_err_email()
  return null
}

/**
 * Open sign-up with a name and an address only. The password is chosen on the confirmation page
 * the emailed link opens, so this form never asks for one and never signs anyone in.
 */
export function SignUpForm({
  onBackToSignIn,
  onSentChange,
}: {
  onBackToSignIn: () => void
  /** Told when the confirmation shows, and again when it goes, including when the form closes. */
  onSentChange?: (sent: boolean) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [state, setState] = useState<State>({ kind: 'form', error: null, busy: false })
  const ids = { name: useId(), email: useId(), error: useId() }
  const sent = state.kind === 'sent'
  // Before paint, so the mode toggle never shows beside the confirmation. A reply that lands after
  // the form closed changes no state, so it reports nothing.
  useLayoutEffect(() => {
    if (!sent) return
    onSentChange?.(true)
    return () => onSentChange?.(false)
  }, [sent, onSentChange])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (state.kind !== 'form' || state.busy) return
    const invalid = describeSignUpError(name, email)
    if (invalid) {
      setState({ kind: 'form', error: invalid, busy: false })
      return
    }
    const canonicalName = parseUserName(name)
    if (canonicalName === null) {
      setState({ kind: 'form', error: describeSignUpError(name, email), busy: false })
      return
    }
    const address = normalizeAccountEmail(email)
    setState({ kind: 'form', error: null, busy: true })
    try {
      const result = await authApi.signUp({ name: canonicalName, email: address })
      if (result.error) {
        setState({
          kind: 'form',
          error: result.error.message || m.sign_up_err_failed(),
          busy: false,
        })
        return
      }
      setState({
        kind: 'sent',
        email: address,
        verificationSent: result.data?.verificationSent !== false,
      })
    } catch (cause) {
      console.error('SignUpForm: sign-up failed', cause)
      setState({ kind: 'form', error: m.sign_up_err_failed(), busy: false })
    }
  }

  if (state.kind === 'sent') {
    return (
      <div className="flex flex-col gap-3" data-testid="sign-up-sent">
        <p role="status" className="text-sm font-medium text-ink [overflow-wrap:anywhere]">
          {state.verificationSent
            ? m.sign_up_check_email({ email: state.email })
            : m.sign_up_email_not_sent()}
        </p>
        <div className="flex justify-end">
          <Button size="sm" type="button" onClick={onBackToSignIn}>
            {m.sign_up_back_to_sign_in()}
          </Button>
        </div>
      </div>
    )
  }

  const describedBy = state.error ? ids.error : undefined
  return (
    <form onSubmit={(event) => void submit(event)} noValidate data-testid="sign-up-form">
      <FieldGroup className="gap-3">
        <SignInField
          id={ids.name}
          label={m.sign_up_name()}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-describedby={describedBy}
          autoFocus
        />
        <SignInField
          id={ids.email}
          label={m.sign_in_email()}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-describedby={describedBy}
        />
        <FieldError id={ids.error}>{state.error}</FieldError>
        <div className="flex justify-end">
          <Button size="sm" type="submit" disabled={state.busy}>
            {m.sign_up_submit()}
          </Button>
        </div>
        {state.busy && (
          <p role="status" className="text-sm text-muted-foreground">
            {m.sign_up_working()}
          </p>
        )}
      </FieldGroup>
    </form>
  )
}
