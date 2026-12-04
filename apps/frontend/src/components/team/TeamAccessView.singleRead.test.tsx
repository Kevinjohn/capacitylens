import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import { DEFAULT_COMPANY_ID, jsonResponse, resetStoreWithCompany } from '@/test/fixtures'
import { fakeApiFetch, makeAuthValue, makeRawMember } from '@/test/MembersSectionTestKit'
import { TeamAccessView } from './TeamAccessView'

beforeEach(async () => {
  await resetStoreWithCompany(DEFAULT_COMPANY_ID)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('TeamAccessView single-read boot', () => {
  it('loads members, invitations, admission requests and transfer candidates in one HTTP request', async () => {
    const fetchMock = fakeApiFetch((path, request) => {
      if (request.method === 'GET' && path === `/api/v1/companies/${DEFAULT_COMPANY_ID}/team`) {
        return jsonResponse({
          data: {
            signInTrackingEnabled: false,
            members: [
              makeRawMember({ userId: 'me', role: 'owner', name: 'Bruce Wayne', isSelf: true }),
              makeRawMember({ userId: 'selina', role: 'admin', name: 'Selina Kyle' }),
            ],
            resourceCandidates: [],
            invites: [
              {
                id: 1,
                role: 'editor',
                preauthEmail: 'tim@wayne.test',
                expiresAt: '2099-01-01T00:00:00.000Z',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            admissionRequests: [
              {
                userId: 'stephanie',
                email: 'stephanie@wayne.test',
                requestedAt: null,
                invitedRole: 'viewer',
                approval: 'pending',
              },
            ],
          },
        })
      }
      throw new Error(`Unexpected request: ${request.method} ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthValue()}>
          <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
            <MemoryRouter>
              <TeamAccessView />
            </MemoryRouter>
          </PermissionContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    )

    expect(await screen.findByText('Selina Kyle')).toBeInTheDocument()
    expect(await screen.findByText(/tim@wayne\.test/)).toBeInTheDocument()
    expect(await screen.findByText('stephanie@wayne.test')).toBeInTheDocument()
    expect(screen.getByTestId('ownership-transfer-card')).toBeInTheDocument()

    expect(fetchMock.requests.map((req) => `${req.method} ${req.path}`)).toEqual([
      `GET /api/v1/companies/${DEFAULT_COMPANY_ID}/team`,
    ])
  })
})
