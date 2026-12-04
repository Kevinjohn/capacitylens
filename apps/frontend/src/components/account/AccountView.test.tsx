import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_NAME_LENGTH } from '@capacitylens/shared/lib/strings'
import { AUTH_INVALIDATION_STORAGE_KEY, signOutAndReload } from '@/auth/signOut'
import { authApi } from '@/auth/authApi'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { useStore } from '@/store/useStore'

vi.mock('@/components/settings/SecuritySection', () => ({
  SecuritySection: ({ activeDialog }: { activeDialog: string }) => (
    <section>
      {activeDialog === 'password'
        ? 'Password dialog open'
        : activeDialog === 'delete'
          ? 'Delete dialog open'
          : 'Personal security'}
    </section>
  ),
}))

import { AccountView } from './AccountView'

const signOut = vi.fn()
const refreshAuth = vi.fn(async () => {})
afterEach(() => {
  vi.restoreAllMocks()
  signOut.mockReset()
  refreshAuth.mockReset()
  refreshAuth.mockResolvedValue(undefined)
  useStore.getState().setNotice(null)
  localStorage.removeItem(AUTH_INVALIDATION_STORAGE_KEY)
})

function auth(): AuthContextValue {
  return {
    user: { id: 'u1', name: 'Diana Prince', email: 'diana@example.test' },
    refreshAuth,
    signOut,
  }
}

function renderAccount() {
  return render(
    <AuthContext.Provider value={auth()}>
      <AccountView />
    </AuthContext.Provider>
  )
}

describe('AccountView', () => {
  it('uses separate single-line table cells and reveals the full truncated email on focus', async () => {
    const user = userEvent.setup()
    renderAccount()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Account' }).parentElement?.parentElement
    ).toHaveClass('max-w-4xl')
    const row = screen.getByTestId('account-identity-row')
    expect(row).toHaveTextContent('Diana Prince')
    expect(row.querySelectorAll('td')).toHaveLength(4)
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Avatar',
      'Name',
      'Email',
      'Actions',
    ])
    expect(screen.getByRole('columnheader', { name: 'Avatar' }).firstElementChild).toHaveClass(
      'sr-only'
    )
    expect(row.querySelectorAll('td')[0]).not.toHaveTextContent('Diana Prince')
    expect(row.querySelectorAll('td')[1]).toHaveTextContent('Diana Prince')
    expect(row.querySelectorAll('td')[3]).toContainElement(
      screen.getByRole('button', { name: 'Change password' })
    )
    expect(row.querySelectorAll('td')[3]).toContainElement(
      screen.getByRole('button', { name: 'Sign out' })
    )
    expect(screen.getByRole('table').parentElement).toHaveClass('overflow-x-auto')
    expect(screen.getByRole('table')).toHaveClass('min-w-[47rem]')
    expect(screen.getByRole('table').querySelector('colgroup')).not.toBeInTheDocument()
    const email = screen.getByLabelText('diana@example.test')
    expect(email).toHaveAttribute('tabindex', '0')
    expect(email).toHaveClass('truncate')
    await user.tab()
    expect(screen.getByRole('button', { name: 'About Your identity' })).toHaveFocus()
    await user.tab()
    expect(email).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('diana@example.test')
    expect(screen.queryByText('Signed in')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(screen.getByText('Password dialog open')).toBeInTheDocument()
  })

  it('opens the account deletion dialog from the identity row', () => {
    renderAccount()
    const actions = screen.getByTestId('account-identity-row').querySelectorAll('td')[3]
    const remove = screen.getByRole('button', { name: 'Delete account' })
    expect(actions).toContainElement(remove)
    fireEvent.click(remove)
    expect(screen.getByText('Delete dialog open')).toBeInTheDocument()
  })

  it('signs out immediately', () => {
    renderAccount()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('shows a sign-out failure beside the action and allows another attempt', async () => {
    const request = vi
      .spyOn(authApi, 'signOut')
      .mockRejectedValueOnce(new Error('Connection lost.'))
      .mockResolvedValueOnce({ data: null, error: null })
    signOut.mockImplementation(() => signOutAndReload({ reload: () => {} }))
    renderAccount()
    const button = screen.getByRole('button', { name: 'Sign out' })

    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection lost.')
    expect(button).toBeEnabled()

    fireEvent.click(button)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('shows email in its own cell when the displayed name falls back to email', () => {
    render(
      <AuthContext.Provider value={{ ...auth(), user: { id: 'u1', email: 'diana@example.test' } }}>
        <AccountView />
      </AuthContext.Provider>
    )
    const cells = screen.getByTestId('account-identity-row').querySelectorAll('td')
    expect(cells[1]).toHaveTextContent('diana@example.test')
    expect(cells[2]).toHaveTextContent('diana@example.test')
    expect(screen.getByLabelText('diana@example.test')).toHaveClass('truncate')
  })

  it('edits the display name, validates input, refreshes auth, closes the dialog, and shows a notice', async () => {
    const user = userEvent.setup()
    const updateAccount = vi.spyOn(authApi, 'updateAccount').mockResolvedValue({
      data: { ok: true, name: 'Wonder Woman', changed: true, emailed: true },
      error: null,
    })

    renderAccount()
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit display name' })
    const input = screen.getByLabelText(/Display name/)
    const save = screen.getByRole('button', { name: 'Save name' })
    expect(input).toHaveValue('Diana Prince')
    expect(save).toBeDisabled()

    await user.clear(input)
    expect(screen.getByRole('alert')).toHaveTextContent('Name is required.')
    expect(save).toBeDisabled()

    fireEvent.change(input, { target: { value: 'A'.repeat(MAX_NAME_LENGTH + 1) } })
    expect(screen.getByRole('alert')).toHaveTextContent('This is too long.')
    expect(save).toBeDisabled()

    fireEvent.change(input, { target: { value: '  Wonder Woman  ' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(save).toBeEnabled()

    await user.click(save)

    await waitFor(() => {
      expect(updateAccount).toHaveBeenCalledWith({ name: 'Wonder Woman' })
      expect(refreshAuth).toHaveBeenCalledOnce()
      expect(dialog).not.toBeInTheDocument()
    })
    expect(useStore.getState().notice?.message).toBe('Display name updated.')
  })

  it('shows an API error inside the edit-name dialog and keeps it open', async () => {
    const user = userEvent.setup()
    vi.spyOn(authApi, 'updateAccount').mockResolvedValue({
      data: null,
      error: { status: 422, message: 'Invalid name.' },
    })

    renderAccount()
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const input = screen.getByLabelText(/Display name/)
    fireEvent.change(input, { target: { value: 'Wonder Woman' } })
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid name.')
    expect(screen.getByRole('dialog', { name: 'Edit display name' })).toBeInTheDocument()
    expect(refreshAuth).not.toHaveBeenCalled()
  })

  it('prevents dismissal and editing while a display-name save is in flight', async () => {
    const user = userEvent.setup()
    let resolveUpdate!: (value: {
      data: { ok: boolean; name: string; changed: boolean; emailed: boolean }
      error: null
    }) => void
    vi.spyOn(authApi, 'updateAccount').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve
        })
    )

    renderAccount()
    await user.click(screen.getByRole('button', { name: 'Edit name' }))

    const input = screen.getByLabelText(/Display name/)
    fireEvent.change(input, { target: { value: 'Wonder Woman' } })
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(input).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('dialog', { name: 'Edit display name' })).toBeInTheDocument()

    resolveUpdate({
      data: { ok: true, name: 'Wonder Woman', changed: true, emailed: true },
      error: null,
    })

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit display name' })).not.toBeInTheDocument()
    })
  })
})
