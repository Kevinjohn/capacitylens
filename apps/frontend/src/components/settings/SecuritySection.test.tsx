import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { Role } from '@capacitylens/shared/domain/access'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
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

function renderSecurity({
  activeDialog = 'none',
  role = null,
}: {
  activeDialog?: SecurityDialog
  role?: Role | null
} = {}) {
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthContext.Provider value={passwordAuth}>
        <PermissionContext.Provider value={permissionValue(role)}>
          <SecuritySection activeDialog={activeDialog} onClose={() => {}} />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

it('keeps password controls hidden until the password dialog is opened', () => {
  renderSecurity({})
  expect(screen.queryByLabelText(m.settings_security_current_password())).not.toBeInTheDocument()
})

it('changes password, shows confirmation, and navigates to sign-in when requested', async () => {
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

  await waitFor(() =>
    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: 'current-password',
      newPassword: 'a-strong-new-password',
    })
  )
  expect(await screen.findByRole('status')).toHaveTextContent(
    m.settings_security_password_changed()
  )
  expect(assign).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: m.reset_go_signin() }))
  expect(assign).toHaveBeenCalledWith('/')
  vi.unstubAllGlobals()
})

it('reports a committed password change warning when post-commit follow-up fails', async () => {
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
})
