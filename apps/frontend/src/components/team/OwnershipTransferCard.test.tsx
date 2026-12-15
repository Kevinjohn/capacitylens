import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import type { TeamMember } from '@/account/teamAccessApi'
import { resetStoreWithCompany } from '@/test/fixtures'
import { OwnershipTransferCard } from './OwnershipTransferCard'
import { permissionValue } from '@/test/permissionGrants'
import { makeTeamPageFields } from '@/test/teamPageFields'

const client = vi.hoisted(() => ({ getTeam: vi.fn(), transferOwnership: vi.fn() }))
const reproject = vi.hoisted(() => vi.fn(async () => true))

vi.mock('@/account/teamAccessApi', () => ({ teamAccessApi: client }))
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
    signInConfirmed: null,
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
  client.getTeam.mockReset()
  client.transferOwnership.mockReset()
  reproject.mockClear()
})

describe('OwnershipTransferCard', () => {
  it('renders nothing for non-owners', () => {
    const { container } = renderAs('admin')
    expect(container).toBeEmptyDOMElement()
    expect(client.getTeam).not.toHaveBeenCalled()
  })

  it('opens transfer dialog for the owner with eligible active admins', async () => {
    client.getTeam.mockResolvedValue({
      kind: 'ok',
      status: 200,
      value: {
        members: [OWNER, ADMIN],
        signInTrackingEnabled: false,
        resourceCandidates: [],
        ...makeTeamPageFields([OWNER, ADMIN]),
      },
    })

    renderAs('owner')
    fireEvent.click(await screen.findByTestId('ownership-transfer-open'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    const select = screen.getByRole('combobox')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: /Selina Kyle/ })).toBeInTheDocument()
  })
})
