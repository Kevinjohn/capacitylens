import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import type { TeamMember } from '@/account/teamAccessTypes'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { mockApi } from '@/test/MembersSectionTestKit'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { OwnershipTransferCard } from './OwnershipTransferCard'
import { permissionValue } from '@/test/permissionGrants'

const reproject = vi.hoisted(() => vi.fn(async () => true))

vi.mock('@/auth/reprojectAccess', () => ({ reprojectAccess: reproject }))

function member({
  userId,
  role,
  name,
  status = 'active',
  ownershipCandidate = role === 'admin' && status === 'active',
}: {
  userId: string
  role: TeamMember['role']
  name: string
  status?: TeamMember['status']
  ownershipCandidate?: boolean
}): TeamMember {
  return {
    userId,
    role,
    status,
    manage: false,
    mayMasquerade: false,
    createdAt: '2026-09-01T00:00:00.000Z',
    name,
    email: `${userId}@wayne.test`,
    isSelf: userId === 'bruce',
    ownershipCandidate,
    needsApproval: false,
    resourceLink: null,
  }
}

const OWNER = member({ userId: 'bruce', role: 'owner', name: 'Bruce Wayne' })
const ADMIN = member({ userId: 'selina', role: 'admin', name: 'Selina Kyle' })

function renderAs(role: 'owner' | 'admin' = 'owner') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const auth: AuthContextValue = {
    user: { id: 'bruce', email: 'bruce@wayne.test' },
    refreshAuth: async () => {},
    signOut: async () => {},
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <PermissionContext.Provider value={permissionValue(role, 'resolved')}>
          <OwnershipTransferCard />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}

beforeEach(async () => {
  await resetStoreWithCompany()
  reproject.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OwnershipTransferCard', () => {
  it('renders nothing for non-owners', () => {
    const server = mockApi([OWNER, ADMIN])
    vi.stubGlobal('fetch', server)
    const { container } = renderAs('admin')
    expect(container).toBeEmptyDOMElement()
    expect(server).not.toHaveBeenCalled()
  })

  it.each([
    { refreshed: true, tone: 'warning', message: m.ownership_transfer_uncertain },
    { refreshed: false, tone: 'error', message: m.settings_members_access_refresh_failed },
  ])(
    'shows the $tone after an interrupted transfer when access refresh returns $refreshed',
    async ({ refreshed, tone, message }) => {
      const transfer = vi.fn(() => new Response(null, { status: 502 }))
      vi.stubGlobal(
        'fetch',
        mockApi([OWNER, ADMIN], {
          'POST /password-confirmation': () =>
            Response.json({ data: { confirmationId: 'confirmation-1' } }),
          'POST /ownership-transfer': transfer,
        })
      )
      reproject.mockResolvedValueOnce(refreshed)
      renderAs()
      fireEvent.click(await screen.findByTestId('ownership-transfer-open'))
      fireEvent.keyDown(await screen.findByRole('combobox'), { key: 'ArrowDown' })
      fireEvent.click(await screen.findByRole('option', { name: /Selina Kyle/ }))
      fireEvent.click(screen.getByTestId('ownership-transfer-complete'))
      fireEvent.change(await screen.findByLabelText(m.sign_in_password()), {
        target: { value: 'current-password' },
      })
      fireEvent.click(screen.getByTestId('password-confirmation-submit'))

      await waitFor(() =>
        expect(useStore.getState().notice).toMatchObject({ tone, message: message() })
      )
      expect(transfer).toHaveBeenCalledOnce()
      expect(reproject).toHaveBeenCalledExactlyOnceWith(DEFAULT_COMPANY_ID)
      expect(useStore.getState().activeCompanyId).toBe(refreshed ? DEFAULT_COMPANY_ID : null)
    }
  )

  it('opens transfer dialog for the owner with eligible active admins', async () => {
    vi.stubGlobal('fetch', mockApi([OWNER, ADMIN]))

    renderAs('owner')
    fireEvent.click(await screen.findByTestId('ownership-transfer-open'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    const select = screen.getByRole('combobox')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: /Selina Kyle/ })).toBeInTheDocument()
  })
})
