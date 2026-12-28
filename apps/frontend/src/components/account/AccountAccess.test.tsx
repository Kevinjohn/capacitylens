import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { MemoryRouter } from 'react-router'
import type { PermissionContextValue } from '@/auth/permissionContext'
import { PermissionContext } from '@/auth/permissionContext'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { useStore } from '@/store/useStore'
import { permissionValue, masqueradeGrantFor } from '@/test/permissionGrants'

import { AccountView } from './AccountView'

const auth: AuthContextValue = {
  user: { id: 'me', email: 'me@example.com' },
  refreshAuth: async () => {},
  signOut: async () => {},
}

function renderView(permission: PermissionContextValue) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <PermissionContext.Provider value={permission}>
          <AccountView />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

function showPermissions(): void {
  fireEvent.click(screen.getByTestId('permissions-toggle'))
}

beforeEach(() => {
  useStore.setState({ masquerade: { kind: 'inactive' } })
})

afterEach(() => vi.restoreAllMocks())

describe('Account access presentation', () => {
  it('keeps the permission list collapsed until it is asked for', () => {
    renderView(permissionValue('viewer'))
    const toggle = screen.getByTestId('permissions-toggle')
    const target = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(target).toBeInTheDocument()
    expect(target).not.toBeVisible()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('View the schedule')).not.toBeInTheDocument()

    showPermissions()
    expect(screen.getByTestId('permissions-toggle')).toHaveAttribute('aria-expanded', 'true')
    expect(target).toBeVisible()
    expect(screen.getByText('View the schedule')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('permissions-toggle'))
    expect(target).not.toBeVisible()
    expect(screen.queryByText('View the schedule')).not.toBeInTheDocument()
  })

  it('does not present a persisted server as open access', () => {
    renderView(permissionValue(null, 'unavailable'))

    expect(screen.getByTestId('current-access')).toHaveTextContent('Your access')
    expect(screen.getByTestId('current-access')).not.toHaveTextContent('Open access')
    expect(
      screen.queryByText(/Anyone who can reach this installation can view and edit/i)
    ).not.toBeInTheDocument()
  })

  it('does not ask someone without a company to select one', () => {
    renderView(permissionValue(null, 'not-applicable'))

    expect(screen.getByTestId('current-access')).toHaveTextContent('No company open')
    expect(screen.getByTestId('current-access')).toHaveTextContent(
      'ask an Owner or Admin to check your membership'
    )
    expect(screen.getByTestId('current-access')).not.toHaveTextContent('Select a company')
  })

  it('shows the Owner role and company permissions on Account', () => {
    renderView(permissionValue('owner'))
    expect(screen.getByTestId('current-access')).toHaveTextContent('single Owner')
    showPermissions()
    expect(screen.getByText('Transfer ownership').closest('li')).toHaveTextContent('Allowed:')
  })

  it('shows Viewer permissions', () => {
    renderView(permissionValue('viewer'))
    expect(screen.getByTestId('current-access')).toHaveTextContent('Viewer')
    showPermissions()
    expect(screen.getByText('View the schedule')).toBeInTheDocument()
    expect(screen.getByText('Edit scheduling data')).toHaveClass('text-muted-foreground')
    expect(screen.getByText('View the schedule').closest('li')).toHaveTextContent('Allowed:')
    expect(screen.getByText('Edit scheduling data').closest('li')).toHaveTextContent('Not allowed:')
  })

  it('lists permissions from the grant, so viewing as an Editor shows editing as not allowed', () => {
    renderView({ role: 'editor', status: 'resolved', grant: masqueradeGrantFor('editor') })
    expect(screen.getByTestId('current-access')).toHaveTextContent('Editor')
    showPermissions()
    expect(screen.getByText('View the schedule').closest('li')).toHaveTextContent('Allowed:')
    expect(screen.getByText('Edit scheduling data').closest('li')).toHaveTextContent('Not allowed:')
  })

  it('summarises a view-as as read-only instead of describing the viewed role', () => {
    useStore.setState({
      masquerade: {
        kind: 'active',
        state: {
          companyId: 'a-studio',
          targetUserId: 'target-user',
          targetName: 'Kara Danvers',
          effectiveRole: 'admin',
          ...masqueradeGrantFor('admin'),
          startedAt: '2026-09-01T10:00:00.000Z',
          expiresAt: '2999-09-01T10:15:00.000Z',
          token: 'session-token',
        },
      },
    })
    renderView({ role: 'admin', status: 'resolved', grant: masqueradeGrantFor('admin') })

    const card = screen.getByTestId('current-access')
    expect(card).toHaveTextContent('Admin')
    expect(card).toHaveTextContent('View as member is read-only.')
    expect(card).not.toHaveTextContent(/Can edit the schedule/)
  })
})

describe('Account access status', () => {
  it.each([
    ['pending', 'Checking access'],
    ['unavailable', 'Access unavailable'],
  ] as const)(
    'does not present Viewer as authoritative while membership is %s',
    (status, label) => {
      renderView(permissionValue('viewer', status))

      expect(screen.getByTestId('current-access')).toHaveTextContent(label)
      expect(screen.getByTestId('current-access')).not.toHaveTextContent('Viewer')
    }
  )
})
