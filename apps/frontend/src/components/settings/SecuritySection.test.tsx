import { beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import type { Role } from '@capacitylens/shared/domain/access'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import { createDeferred } from '@/test/createDeferred'
import { LocationProbe } from '@/test/LocationProbe'
import type { AuthContextValue } from '@/auth/authContext'
import { m } from '@/i18n'
import { SecuritySection } from './SecuritySection'
import type { SecurityDialog } from './SecuritySection'

const changePassword = vi.fn()
const deleteAccount = vi.fn()
vi.mock('@/auth/authApi', () => ({
  authApi: {
    changePassword: (...args: unknown[]) => changePassword(...args),
    deleteAccount: (...args: unknown[]) => deleteAccount(...args),
  },
}))
beforeEach(() => {
  changePassword.mockReset()
  deleteAccount.mockReset()
})

const passwordAuth: AuthContextValue = {
  user: { id: 'u1', email: 'diana@example.test' },
  refreshAuth: async () => {},
  signOut: async () => {},
}

type RenderSecurityOptions = {
  overrides?: Partial<AuthContextValue>
  activeDialog?: SecurityDialog
  /** The caller's role in the active company; `null` leaves no membership resolved. */
  role?: Role | null
}
function renderSecurity({
  overrides = {},
  activeDialog = 'none',
  role = null,
}: RenderSecurityOptions = {}) {
  const auth: AuthContextValue = { ...passwordAuth, ...overrides }
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthContext.Provider value={auth}>
        <PermissionContext.Provider value={permissionValue(role)}>
          <SecuritySection activeDialog={activeDialog} onClose={() => {}} />
        </PermissionContext.Provider>
      </AuthContext.Provider>
      <LocationProbe />
    </MemoryRouter>
  )
}

it('keeps password controls hidden until the password dialog is opened', () => {
  renderSecurity({})
  expect(screen.queryByLabelText(m.settings_security_current_password())).not.toBeInTheDocument()
})

it('changes a password, confirms it, and returns to sign-in only when asked', async () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  changePassword.mockResolvedValue({ data: { ok: true, signedOut: true }, error: null })
  renderSecurity({ overrides: {}, activeDialog: 'password' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  await waitFor(() =>
    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: 'current-password',
      newPassword: 'a-strong-new-password',
    })
  )
  expect(await screen.findByRole('status')).toHaveTextContent(
    m.settings_security_password_changed()
  )
  // The outcome stays readable: nothing reloads until the person continues.
  expect(assign).not.toHaveBeenCalled()
  expect(screen.queryByLabelText(m.settings_security_current_password())).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: m.reset_go_signin() }))
  expect(assign).toHaveBeenCalledWith('/')
  vi.unstubAllGlobals()
})

it('dismissing a completed password change also returns to sign-in', async () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  changePassword.mockResolvedValue({ data: { ok: true, signedOut: true }, error: null })
  renderSecurity({ activeDialog: 'password' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  await screen.findByTestId('security-completed')
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))
  vi.unstubAllGlobals()
})

it('clears obsolete inputs and reports a committed password change when follow-up cleanup fails', async () => {
  changePassword.mockResolvedValue({
    data: null,
    error: {
      code: 'E_CREDENTIAL_UPDATE_COMMITTED',
      message: 'Credential update completed, but a follow-up failed.',
      status: 503,
    },
  })
  renderSecurity({ activeDialog: 'password' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    m.settings_security_password_changed_warning()
  )
  // The obsolete inputs are gone with the form.
  expect(screen.queryByLabelText(m.settings_security_current_password())).not.toBeInTheDocument()
  expect(screen.queryByLabelText(m.settings_security_new_password())).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('keeps an unconfirmed transport outcome explicit and does not call it a password change', async () => {
  changePassword.mockRejectedValue(new TypeError('fetch failed'))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  renderSecurity({ activeDialog: 'password' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    m.settings_security_err_password_outcome_unknown()
  )
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.getByLabelText(m.settings_security_new_password())).toHaveValue(
    'a-strong-new-password'
  )
  error.mockRestore()
})

it.each(['p'.repeat(257), '𠀀'.repeat(129)])(
  'rejects an oversized current password without altering or sending it',
  async (value) => {
    renderSecurity({ activeDialog: 'password' })
    const current = screen.getByLabelText(m.settings_security_current_password())
    fireEvent.change(current, { target: { value } })
    expect(current).toHaveValue(value)
    fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
      target: { value: 'a-strong-new-password' },
    })
    fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
      target: { value: 'a-strong-new-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
    expect(await screen.findByRole('alert')).toHaveTextContent(m.sign_in_password_input_too_long())
    expect(changePassword).not.toHaveBeenCalled()
  }
)

it('accepts an exact 128-code-point astral new password without changing its bytes', async () => {
  changePassword.mockResolvedValue({ data: { status: true }, error: null })
  renderSecurity({ activeDialog: 'password' })
  const next = '𠀀'.repeat(128)
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: next },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: next },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  await waitFor(() =>
    expect(changePassword).toHaveBeenCalledWith(expect.objectContaining({ newPassword: next }))
  )
})

it('keeps password mismatch validation in the dialog', async () => {
  renderSecurity({ overrides: {}, activeDialog: 'password' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'different-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    m.settings_security_err_password_mismatch()
  )
  expect(changePassword).not.toHaveBeenCalled()
})

it('shows a screened-out new password against the new password field', async () => {
  changePassword.mockResolvedValue({
    data: null,
    error: {
      code: 'E_ACCOUNT_KIT_COMMON_PASSWORD',
      message: 'Choose a less common password.',
      status: 422,
    },
  })
  renderSecurity({ activeDialog: 'password' })
  const current = screen.getByLabelText(m.settings_security_current_password())
  const next = screen.getByLabelText(m.settings_security_new_password())
  fireEvent.change(current, { target: { value: 'current-password-2026' } })
  fireEvent.change(next, { target: { value: '1qaz2wsx3edc4rfv' } })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: '1qaz2wsx3edc4rfv' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  expect(await screen.findByRole('alert')).toHaveTextContent(m.password_err_common())
  expect(next).toHaveAttribute('aria-invalid', 'true')
  expect(current).not.toHaveAttribute('aria-invalid', 'true')
})

it('keeps deletion busy when a dismissed password request settles', async () => {
  const passwordResponse = createDeferred<unknown>()
  const deleteResponse = createDeferred<unknown>()
  changePassword.mockReturnValue(passwordResponse.promise)
  deleteAccount.mockReturnValue(deleteResponse.promise)

  function Harness() {
    const [activeDialog, setActiveDialog] = useState<SecurityDialog>('password')
    return (
      <>
        <button onClick={() => setActiveDialog('delete')}>Open account deletion</button>
        <SecuritySection activeDialog={activeDialog} onClose={() => setActiveDialog('none')} />
      </>
    )
  }
  render(<Harness />)
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  expect(changePassword).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: m.form_cancel() }))

  fireEvent.click(screen.getByRole('button', { name: 'Open account deletion' }))
  const password = screen.getByLabelText(m.settings_security_current_password())
  fireEvent.change(password, { target: { value: 'current-password' } })
  const form = password.closest('form')
  if (!form) throw new Error('Deletion form is missing')
  fireEvent.submit(form)
  expect(deleteAccount).toHaveBeenCalledOnce()
  const submit = screen.getByRole('button', { name: m.settings_security_delete_account() })
  expect(submit).toBeDisabled()

  await act(async () =>
    passwordResponse.resolve({
      data: null,
      error: { code: 'INVALID_CREDENTIALS', message: 'Refused password.', status: 401 },
    })
  )
  expect(submit).toBeDisabled()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()

  await act(async () =>
    deleteResponse.resolve({
      data: null,
      error: { code: 'INVALID_CREDENTIALS', message: 'Refused deletion.', status: 401 },
    })
  )
  expect(submit).toBeEnabled()
  expect(screen.getByRole('alert')).toHaveTextContent('Refused deletion.')
})

it.each(['password', 'delete'] as const)(
  'ignores duplicate %s form submissions before React disables the controls',
  async (activeDialog) => {
    const response = createDeferred<unknown>()
    const request = activeDialog === 'password' ? changePassword : deleteAccount
    request.mockReturnValue(response.promise)
    renderSecurity({ activeDialog })
    const password = screen.getByLabelText(m.settings_security_current_password())
    fireEvent.change(password, { target: { value: 'current-password' } })
    if (activeDialog === 'password') {
      fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
        target: { value: 'a-strong-new-password' },
      })
      fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
        target: { value: 'a-strong-new-password' },
      })
    }
    const form = password.closest('form')
    if (!form) throw new Error('Security form is missing')
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(request).toHaveBeenCalledOnce()

    await act(async () =>
      response.resolve({
        data: null,
        error: { code: 'INVALID_CREDENTIALS', message: 'Refused password.', status: 401 },
      })
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Refused password.')
  }
)

it('clears password values and errors when the dialog closes', async () => {
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open password dialog</button>
        <SecuritySection activeDialog={open ? 'password' : 'none'} onClose={() => setOpen(false)} />
      </>
    )
  }
  render(
    <AuthContext.Provider value={passwordAuth}>
      <Harness />
    </AuthContext.Provider>
  )
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'different-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    m.settings_security_err_password_mismatch()
  )
  fireEvent.click(screen.getByRole('button', { name: m.form_cancel() }))
  fireEvent.click(screen.getByRole('button', { name: 'Open password dialog' }))
  expect(screen.getByLabelText(m.settings_security_current_password())).toHaveValue('')
  expect(screen.getByLabelText(m.settings_security_new_password())).toHaveValue('')
  expect(screen.getByLabelText(m.settings_security_confirm_password())).toHaveValue('')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('does not restore stale values or feedback after a pending password request finishes', async () => {
  let finish: ((value: unknown) => void) | undefined
  changePassword.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open password dialog</button>
        <SecuritySection activeDialog={open ? 'password' : 'none'} onClose={() => setOpen(false)} />
      </>
    )
  }
  render(
    <AuthContext.Provider value={passwordAuth}>
      <Harness />
    </AuthContext.Provider>
  )
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  await waitFor(() => expect(changePassword).toHaveBeenCalledOnce())
  fireEvent.click(screen.getByRole('button', { name: m.form_cancel() }))
  fireEvent.click(screen.getByRole('button', { name: 'Open password dialog' }))
  expect(screen.getByLabelText(m.settings_security_current_password())).toHaveValue('')
  const finishRequest = finish
  if (!finishRequest) throw new Error('Password request was not started')
  await act(async () => finishRequest({ data: { status: true }, error: null }))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(screen.getByLabelText(m.settings_security_current_password())).toHaveValue('')
})

it.each([
  ['normal success', { data: { status: true }, error: null }],
  [
    'committed success with a follow-up warning',
    {
      data: null,
      error: { code: 'E_CREDENTIAL_UPDATE_COMMITTED', message: 'Cleanup failed.', status: 503 },
    },
  ],
])('navigates after %s even when its dialog was dismissed', async (_label, response) => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  let finish: ((value: unknown) => void) | undefined
  changePassword.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open password dialog</button>
        <SecuritySection activeDialog={open ? 'password' : 'none'} onClose={() => setOpen(false)} />
      </>
    )
  }
  render(
    <AuthContext.Provider value={passwordAuth}>
      <Harness />
    </AuthContext.Provider>
  )
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
    target: { value: 'a-strong-new-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
  await waitFor(() => expect(changePassword).toHaveBeenCalledOnce())
  fireEvent.click(screen.getByRole('button', { name: m.form_cancel() }))
  fireEvent.click(screen.getByRole('button', { name: 'Open password dialog' }))
  expect(screen.getByLabelText(m.settings_security_current_password())).toHaveValue('')
  const finishRequest = finish
  if (!finishRequest) throw new Error('Password request was not started')
  await act(async () => finishRequest(response))
  expect(assign).toHaveBeenCalledTimes(1)
  expect(assign).toHaveBeenCalledWith('/')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  vi.unstubAllGlobals()
})

it.each(['Escape', 'backdrop'] as const)(
  'navigates after committed password completion dismissed by %s',
  async (gesture) => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    let finish: ((value: unknown) => void) | undefined
    changePassword.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open password dialog</button>
          <SecuritySection
            activeDialog={open ? 'password' : 'none'}
            onClose={() => setOpen(false)}
          />
        </>
      )
    }
    render(
      <AuthContext.Provider value={passwordAuth}>
        <Harness />
      </AuthContext.Provider>
    )
    fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
      target: { value: 'current-password' },
    })
    fireEvent.change(screen.getByLabelText(m.settings_security_new_password()), {
      target: { value: 'a-strong-new-password' },
    })
    fireEvent.change(screen.getByLabelText(m.settings_security_confirm_password()), {
      target: { value: 'a-strong-new-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: m.settings_security_change_password() }))
    await waitFor(() => expect(changePassword).toHaveBeenCalledOnce())
    if (gesture === 'Escape') {
      fireEvent.keyDown(document, { key: 'Escape' })
    } else {
      const overlay = document.querySelector('[data-slot="dialog-overlay"]')
      if (!overlay) throw new Error('Password dialog backdrop was not rendered')
      await userEvent.setup().click(overlay)
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Open password dialog' }))
    expect(screen.getByLabelText(m.settings_security_current_password())).toHaveValue('')
    const finishRequest = finish
    if (!finishRequest) throw new Error('Password request was not started')
    await act(async () =>
      finishRequest({
        data: null,
        error: { code: 'E_CREDENTIAL_UPDATE_COMMITTED', message: 'Cleanup failed.', status: 503 },
      })
    )
    expect(assign).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledWith('/')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  }
)

it('deletes the account, confirms it, and returns to sign-in only when asked', async () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  deleteAccount.mockResolvedValue({ data: { ok: true, signedOut: true }, error: null })
  renderSecurity({ activeDialog: 'delete' })
  expect(screen.getByRole('dialog')).toHaveTextContent(
    m.settings_security_delete_account_description()
  )
  const submit = screen.getByRole('button', { name: m.settings_security_delete_account() })
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.click(submit)
  await waitFor(() =>
    expect(deleteAccount).toHaveBeenCalledWith({ currentPassword: 'current-password' })
  )
  expect(await screen.findByRole('status')).toHaveTextContent(m.settings_security_account_deleted())
  expect(assign).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: m.reset_go_signin() }))
  expect(assign).toHaveBeenCalledWith('/')
  expect(changePassword).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

it('keeps an Owner signed in and explains the ownership transfer', async () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  deleteAccount.mockResolvedValue({
    data: null,
    error: {
      code: 'E_ACCESS_CONTROL_LAST_OWNER',
      message: 'Transfer ownership first.',
      status: 409,
    },
  })
  renderSecurity({ activeDialog: 'delete' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_delete_account() }))
  expect(await screen.findByRole('alert')).toHaveTextContent(m.settings_security_err_delete_owner())
  expect(assign).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

it('shows a wrong deletion password against the field and sends nothing else', async () => {
  deleteAccount.mockResolvedValue({
    data: null,
    error: {
      code: 'E_CURRENT_PASSWORD_INCORRECT',
      message: 'Current password is incorrect.',
      status: 403,
    },
  })
  renderSecurity({ activeDialog: 'delete' })
  const current = screen.getByLabelText(m.settings_security_current_password())
  fireEvent.change(current, { target: { value: 'wrong-password' } })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_delete_account() }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect.')
  expect(current).toHaveAttribute('aria-invalid', 'true')
  expect(deleteAccount).toHaveBeenCalledOnce()
})

it('returns to sign-in after a committed deletion whose follow-up failed', async () => {
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  deleteAccount.mockResolvedValue({
    data: null,
    error: {
      code: 'E_ACCOUNT_DELETION_COMMITTED',
      message: 'Your account was deleted, but a follow-up step failed.',
      status: 503,
    },
  })
  renderSecurity({ activeDialog: 'delete' })
  fireEvent.change(screen.getByLabelText(m.settings_security_current_password()), {
    target: { value: 'current-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: m.settings_security_delete_account() }))
  expect(await screen.findByRole('status')).toHaveTextContent(m.settings_security_account_deleted())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))
  vi.unstubAllGlobals()
})

it('shows an Owner the transfer step and a link to Team & access instead of the password form', async () => {
  const onClose = vi.fn()
  render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthContext.Provider value={passwordAuth}>
        <PermissionContext.Provider value={permissionValue('owner')}>
          <SecuritySection activeDialog="delete" onClose={onClose} />
        </PermissionContext.Provider>
      </AuthContext.Provider>
      <LocationProbe />
    </MemoryRouter>
  )
  const dialog = screen.getByRole('dialog', { name: m.settings_security_delete_account() })
  expect(dialog).toHaveTextContent(m.settings_security_err_delete_owner())
  expect(screen.queryByLabelText(m.settings_security_current_password())).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: m.settings_security_delete_account() })
  ).not.toBeInTheDocument()

  const teamLink = screen.getByRole('link', { name: m.settings_security_go_to_team() })
  expect(teamLink.closest('button')).toBeNull()
  await userEvent.click(teamLink)
  expect(screen.getByTestId('location-probe')).toHaveTextContent(/^\/team$/)
  expect(onClose).toHaveBeenCalledOnce()
  expect(deleteAccount).not.toHaveBeenCalled()
})

it.each(['admin', 'editor', 'viewer'] as const)(
  'asks a %s for their password before deleting the account',
  (role) => {
    renderSecurity({ activeDialog: 'delete', role })
    expect(screen.getByLabelText(m.settings_security_current_password())).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: m.settings_security_delete_account() })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('security-delete-owner')).not.toBeInTheDocument()
  }
)

it('asks an Owner for the password while their role is still pending', () => {
  render(
    <MemoryRouter>
      <AuthContext.Provider value={passwordAuth}>
        <PermissionContext.Provider value={permissionValue('owner', 'pending')}>
          <SecuritySection activeDialog="delete" onClose={() => {}} />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
  expect(screen.getByLabelText(m.settings_security_current_password())).toBeInTheDocument()
})
