import { beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import type { Role } from '@capacitylens/shared/domain/access'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import { LocationProbe } from '@/test/LocationProbe'
import type { AuthContextValue } from '@/auth/authContext'
import { m } from '@/i18n'
import { SecuritySection } from './SecuritySection'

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
  passwordOpen?: boolean
  deleteOpen?: boolean
  /** The caller's role in the active company; `null` leaves no membership resolved. */
  role?: Role | null
}
function renderSecurity({
  overrides = {},
  passwordOpen = false,
  deleteOpen = false,
  role = null,
}: RenderSecurityOptions = {}) {
  const auth: AuthContextValue = { ...passwordAuth, ...overrides }
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthContext.Provider value={auth}>
        <PermissionContext.Provider value={permissionValue(role)}>
          <SecuritySection passwordOpen={passwordOpen} deleteOpen={deleteOpen} />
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
  renderSecurity({ overrides: {}, passwordOpen: true })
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
  renderSecurity({ passwordOpen: true })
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
  renderSecurity({ passwordOpen: true })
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
  renderSecurity({ passwordOpen: true })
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
    renderSecurity({ passwordOpen: true })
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
  renderSecurity({ passwordOpen: true })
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
  renderSecurity({ overrides: {}, passwordOpen: true })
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
  renderSecurity({ passwordOpen: true })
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

it('clears password values and errors when the dialog closes', async () => {
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open password dialog</button>
        <SecuritySection passwordOpen={open} onPasswordOpenChange={setOpen} />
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
        <SecuritySection passwordOpen={open} onPasswordOpenChange={setOpen} />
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
        <SecuritySection passwordOpen={open} onPasswordOpenChange={setOpen} />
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
          <SecuritySection passwordOpen={open} onPasswordOpenChange={setOpen} />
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
  renderSecurity({ deleteOpen: true })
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
  renderSecurity({ deleteOpen: true })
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
  renderSecurity({ deleteOpen: true })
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
  renderSecurity({ deleteOpen: true })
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
  const onDeleteOpenChange = vi.fn()
  render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthContext.Provider value={passwordAuth}>
        <PermissionContext.Provider value={permissionValue('owner')}>
          <SecuritySection deleteOpen onDeleteOpenChange={onDeleteOpenChange} />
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
  expect(onDeleteOpenChange).toHaveBeenCalledWith(false)
  expect(deleteAccount).not.toHaveBeenCalled()
})

it.each(['admin', 'editor', 'viewer'] as const)(
  'asks a %s for their password before deleting the account',
  (role) => {
    renderSecurity({ deleteOpen: true, role })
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
          <SecuritySection deleteOpen />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
  expect(screen.getByLabelText(m.settings_security_current_password())).toBeInTheDocument()
})
