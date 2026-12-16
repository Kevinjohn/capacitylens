import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import type { TeamMember } from '@/account/teamAccessTypes'
import { resetStoreWithCompany } from '@/test/fixtures'
import { OwnershipTransferCard } from './OwnershipTransferCard'
import { permissionValue } from '@/test/permissionGrants'
import { makeTeamPageFields } from '@/test/teamPageFields'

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

function stubTeamServer(members: TeamMember[]) {
  const teamCalls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost')
      const method = (
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      ).toUpperCase()
      if (method === 'GET' && url.pathname.endsWith('/team')) {
        teamCalls.push(url.pathname)
        return Response.json({ data: { ...makeTeamPageFields(members), resourceCandidates: [] } })
      }
      return new Response(null, { status: 404 })
    })
  )
  return { teamCalls }
}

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
    const server = stubTeamServer([OWNER, ADMIN])
    const { container } = renderAs('admin')
    expect(container).toBeEmptyDOMElement()
    expect(server.teamCalls).toHaveLength(0)
  })

  it('opens transfer dialog for the owner with eligible active admins', async () => {
    stubTeamServer([OWNER, ADMIN])

    renderAs('owner')
    fireEvent.click(await screen.findByTestId('ownership-transfer-open'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    const select = screen.getByRole('combobox')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: /Selina Kyle/ })).toBeInTheDocument()
  })
})
