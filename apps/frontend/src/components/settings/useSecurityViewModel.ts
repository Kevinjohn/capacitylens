import { useLayoutEffect, useRef, useState } from 'react'
import {
  MAX_PASSWORD_INPUT_CODE_UNITS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  getPasswordLengthFailure,
} from '@capacitylens/shared/domain/password'
import { authApi } from '@/auth/authApi'
import { resolvePasswordScreeningMessage } from '@/lib/errorMessage'
import { useFieldError } from '@/hooks/useFieldError'
import { m } from '@/i18n'

type Fail = ReturnType<typeof useFieldError>['fail']

/** A committed password change or account deletion; the session it ran in has ended. */
export type Completion = { kind: 'password' | 'deletion'; message: string }

/** Reloads into the sign-in wall once the person has read the outcome. */
function continueToSignIn() {
  window.location.assign('/')
}

function useSecurityOperation() {
  const [busy, setBusy] = useState(false)
  const currentRequest = useRef<symbol | null>(null)
  useLayoutEffect(
    () => () => {
      currentRequest.current = null
    },
    []
  )

  const start = () => {
    const request = Symbol()
    currentRequest.current = request
    setBusy(true)
    const isCurrent = () => currentRequest.current === request
    return {
      isCurrent,
      finish: () => {
        if (!isCurrent()) return
        currentRequest.current = null
        setBusy(false)
      },
    }
  }

  return { busy, start, locked: () => currentRequest.current !== null }
}

interface PasswordChangeInput {
  fail: Fail
  clear: () => void
  setCompleted: (completed: Completion | null) => void
  operation: ReturnType<typeof useSecurityOperation>
}

function usePasswordChange({ fail, clear, setCompleted, operation }: PasswordChangeInput) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const submit = async () => {
    if (operation.locked()) return
    clear()
    setCompleted(null)
    if (currentPassword.length > MAX_PASSWORD_INPUT_CODE_UNITS) {
      fail('current', m.sign_in_password_input_too_long())
      return
    }
    if (getPasswordLengthFailure(newPassword)) {
      fail(
        'new',
        m.settings_security_err_password_length({
          min: MIN_PASSWORD_LENGTH,
          max: MAX_PASSWORD_LENGTH,
        })
      )
      return
    }
    if (getPasswordLengthFailure(confirmPassword) === 'too-long') {
      fail(
        'confirm',
        m.settings_security_err_password_length({
          min: MIN_PASSWORD_LENGTH,
          max: MAX_PASSWORD_LENGTH,
        })
      )
      return
    }
    if (newPassword !== confirmPassword) {
      return fail('confirm', m.settings_security_err_password_mismatch())
    }
    const request = operation.start()
    try {
      const result = await authApi.changePassword({ currentPassword, newPassword })
      // A committed update whose follow-up failed still changed the password, so the old inputs are obsolete.
      const committedWithWarning = result.error?.code === 'E_CREDENTIAL_UPDATE_COMMITTED'
      if (result.error && !committedWithWarning) {
        // A screened-out new password is reported on the new password; every other refusal on the current one.
        const screened = resolvePasswordScreeningMessage(result.error.code)
        if (request.isCurrent()) {
          if (screened) fail('new', screened)
          else fail('current', result.error.message)
        }
        return
      }
      // The change ended every sign-in, this one included. The open dialog shows the outcome until
      // the person continues to sign in; a dismissed one has nobody to tell, so it reloads now.
      if (!request.isCurrent()) {
        continueToSignIn()
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setCompleted({
        kind: 'password',
        message: committedWithWarning
          ? m.settings_security_password_changed_warning()
          : m.settings_security_password_changed(),
      })
    } catch (cause) {
      // Log authentication-service failure, but publish it only while the password-change request owns the form.
      console.error('SecuritySection: password change failed', cause)
      if (request.isCurrent()) {
        fail('current', m.settings_security_err_password_outcome_unknown())
      }
    } finally {
      request.finish()
    }
  }

  return {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    submit,
  }
}

function useAccountDeletion({ fail, clear, setCompleted, operation }: PasswordChangeInput) {
  const [currentPassword, setCurrentPassword] = useState('')

  const submit = async () => {
    if (operation.locked()) return
    clear()
    setCompleted(null)
    if (currentPassword.length > MAX_PASSWORD_INPUT_CODE_UNITS) {
      fail('current', m.sign_in_password_input_too_long())
      return
    }
    const request = operation.start()
    try {
      const result = await authApi.deleteAccount({ currentPassword })
      // A committed deletion whose follow-up failed still removed the account and ended the sign-in.
      if (result.error && result.error.code !== 'E_ACCOUNT_DELETION_COMMITTED') {
        if (!request.isCurrent()) return
        if (result.error.code === 'E_ACCESS_CONTROL_LAST_OWNER') {
          fail(null, m.settings_security_err_delete_owner())
        } else {
          fail('current', result.error.message)
        }
        return
      }
      // The identity is gone and the server ended this sign-in. The open dialog confirms it until
      // the person continues to sign in; a dismissed one reloads now.
      if (!request.isCurrent()) {
        continueToSignIn()
        return
      }
      setCurrentPassword('')
      setCompleted({ kind: 'deletion', message: m.settings_security_account_deleted() })
    } catch (cause) {
      console.error('SecuritySection: account deletion failed', cause)
      if (request.isCurrent()) {
        fail('current', m.settings_security_err_delete_outcome_unknown())
      }
    } finally {
      request.finish()
    }
  }

  return { currentPassword, setCurrentPassword, submit }
}

/** Coordinates credentials, request state and feedback over one security dialog lifetime. */
export function useSecurityViewModel() {
  const operation = useSecurityOperation()
  const [completed, setCompleted] = useState<Completion | null>(null)
  const fieldError = useFieldError()
  const password = usePasswordChange({
    fail: fieldError.fail,
    clear: fieldError.clear,
    setCompleted,
    operation,
  })

  const deletion = useAccountDeletion({
    fail: fieldError.fail,
    clear: fieldError.clear,
    setCompleted,
    operation,
  })

  return { busy: operation.busy, completed, continueToSignIn, fieldError, password, deletion }
}
