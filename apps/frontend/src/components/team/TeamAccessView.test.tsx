import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { MemoryRouter } from 'react-router'
import type { Role } from '@capacitylens/shared/domain/access'
import { PermissionContext } from '@/auth/permissionContext'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import type { AdmissionRequest } from '@/account/teamAccessTypes'
import { TeamAccessView } from './TeamAccessView'
import { useStore } from '@/store/useStore'
import { permissionValue } from '@/test/permissionGrants'

vi.mock('./MembersSection', () => ({
  MembersSection: () => <div data-testid="member-management">Member controls</div>,
}))
vi.mock('./OwnershipTransferCard', () => ({
  OwnershipTransferCard: () => <div data-testid="ownership-transfer-card">Ownership controls</div>,
}))

const auth = (userId = 'me'): AuthContextValue => ({
  user: { id: userId, email: 'me@example.com' },
  refreshAuth: async () => {},
  signOut: async () => {},
})

interface RenderViewOptions {
  role: Role | null
  status?: 'not-applicable' | 'pending' | 'resolved' | 'unavailable'
  userId?: string
}

function renderView({
  role,
  status = role ? 'resolved' : 'not-applicable',
  userId = 'me',
}: RenderViewOptions) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={auth(userId)}>
        <PermissionContext.Provider value={permissionValue(role, status)}>
          <TeamAccessView />
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  useStore.setState({ masquerade: { kind: 'inactive' } })
})

afterEach(() => vi.restoreAllMocks())

describe('TeamAccessView member management', () => {
  it('shows management controls to the single Owner', () => {
    renderView({ role: 'owner' })
    expect(screen.queryByTestId('current-access')).not.toBeInTheDocument()
    expect(screen.getByTestId('member-management')).toBeVisible()
    expect(screen.queryByTestId('ownership-transfer-card')).not.toBeInTheDocument()
    const transfer = screen.getByRole('tab', { name: 'Transfer ownership' })
    fireEvent.click(transfer)
    expect(transfer).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('ownership-transfer-card')).toBeVisible()
    fireEvent.click(screen.getByRole('tab', { name: 'Members' }))
    expect(screen.queryByTestId('ownership-transfer-card')).not.toBeInTheDocument()
  })

  it.each(['admin', 'editor', 'viewer'] as const)('hides the ownership tab from an %s', (role) => {
    renderView({ role })
    expect(screen.queryByRole('tab', { name: 'Transfer ownership' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('ownership-transfer-card')).not.toBeInTheDocument()
    if (role !== 'admin') {
      expect(screen.getByText(/An Owner or Admin manages invitations/)).toBeVisible()
      expect(screen.queryByTestId('member-management')).not.toBeInTheDocument()
    }
  })

  it('returns to Members when the selected panel becomes unavailable', () => {
    const permission = permissionValue('admin', 'resolved')
    function view(mayInvite: boolean) {
      return (
        <MemoryRouter>
          <AuthContext.Provider value={auth()}>
            <PermissionContext.Provider
              value={{
                ...permission,
                grant: {
                  ...permission.grant,
                  permissions: permission.grant.permissions.filter(
                    (key) => key !== 'invitations:manage' || mayInvite
                  ),
                },
              }}
            >
              <TeamAccessView />
            </PermissionContext.Provider>
          </AuthContext.Provider>
        </MemoryRouter>
      )
    }
    const invitationButton = () => screen.queryByRole('tab', { name: 'Invitations' })
    const screenView = render(view(true))
    const initialInvitations = screen.getByRole('tab', { name: 'Invitations' })
    initialInvitations.focus()
    fireEvent.click(initialInvitations)
    expect(initialInvitations).toHaveAttribute('aria-selected', 'true')

    screenView.rerender(view(false))
    expect(invitationButton()).not.toBeInTheDocument()
    const members = screen.getByRole('tab', { name: 'Members' })
    expect(members).toHaveAttribute('aria-selected', 'true')
    expect(members).toHaveFocus()

    screenView.rerender(view(true))
    expect(invitationButton()).toHaveAttribute('aria-selected', 'false')

    fireEvent.click(screen.getByRole('tab', { name: 'Invitations' }))
    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()
    screenView.rerender(view(false))
    expect(outside).toHaveFocus()
    outside.remove()
    expect(members).toHaveAttribute('aria-selected', 'true')
  })

  it('unmounts member management while a membership recheck fails closed', () => {
    const view = renderView({ role: 'owner', status: 'resolved' })
    const controls = screen.getByTestId('member-management')
    expect(controls).toBeVisible()

    view.rerender(
      <MemoryRouter>
        <AuthContext.Provider value={auth('password-only')}>
          <PermissionContext.Provider value={permissionValue('viewer', 'pending')}>
            <TeamAccessView />
          </PermissionContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>
    )

    expect(controls).not.toBeInTheDocument()
    expect(screen.queryByTestId('member-management')).not.toBeInTheDocument()
  })

  it.each(['user', 'company'] as const)(
    'replaces admission requests when the %s context changes and ignores the old decision',
    async (changedContext) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const oldRequest: AdmissionRequest = {
        userId: 'u1',
        email: 'diana.prince@example.com',
        requestedAt: null,
        invitedRole: 'viewer',
        approval: 'pending',
      }
      const successorRequest: AdmissionRequest = {
        ...oldRequest,
        userId: 'u2',
        email: 'barbara.gordon@example.com',
      }
      let finishDecision!: (value: Response) => void
      let failDecision!: (failure: Error) => void
      const oldDecision = new Promise<Response>((resolve, reject) => {
        finishDecision = resolve
        failDecision = reject
      })
      let shown = oldRequest
      let pendingReadCount = 0
      let decisionCount = 0
      vi.stubGlobal(
        'fetch',
        vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(
            input instanceof Request ? input.url : String(input),
            'http://localhost'
          )
          const method = (
            init?.method ?? (input instanceof Request ? input.method : 'GET')
          ).toUpperCase()
          if (url.pathname === '/api/v1/admission/requests') {
            const status = url.searchParams.get('status')
            if (status === 'pending') pendingReadCount += 1
            return Promise.resolve(
              Response.json({
                data:
                  status === 'pending'
                    ? [
                        {
                          userId: shown.userId,
                          email: shown.email,
                          requestedAt: shown.requestedAt,
                          invitation: { role: shown.invitedRole },
                        },
                      ]
                    : [],
                metadata: { nextCursor: null },
              })
            )
          }
          if (method === 'POST' && url.pathname.includes('/admission/requests/')) {
            decisionCount += 1
            if (decisionCount === 1) return oldDecision
            return Promise.resolve(
              Response.json({ errors: [{ message: 'Approval is unavailable.' }] }, { status: 403 })
            )
          }
          if (url.pathname.endsWith('/team')) {
            return Promise.resolve(
              Response.json({
                data: {
                  viewerRole: 'admin',
                  linkedResourceIds: [],
                  ownershipCandidates: [],
                  signInTrackingEnabled: false,
                  resourceCandidates: [],
                },
              })
            )
          }
          return Promise.resolve(
            Response.json({ data: [], metadata: { currentPage: 1, perPage: 25, total: 0 } })
          )
        })
      )
      const pendingReads = () => pendingReadCount

      useStore.setState({ activeCompanyId: 'a-studio' })
      const view = renderView({ role: 'admin' })
      await screen.findByText(oldRequest.email)
      fireEvent.click(screen.getByRole('tab', { name: 'Waiting for approval' }))
      fireEvent.click(screen.getByTestId('admission-approve'))
      const listingCountBeforeContextChange = pendingReads()
      shown = successorRequest

      if (changedContext === 'user') {
        view.rerender(
          <MemoryRouter>
            <AuthContext.Provider value={auth('next-user')}>
              <PermissionContext.Provider value={permissionValue('admin', 'resolved')}>
                <TeamAccessView />
              </PermissionContext.Provider>
            </AuthContext.Provider>
          </MemoryRouter>
        )
      } else {
        act(() => useStore.setState({ activeCompanyId: 'a-loft' }))
      }

      await waitFor(() => expect(pendingReads()).toBe(listingCountBeforeContextChange + 1))
      const successorListingCount = listingCountBeforeContextChange + 1
      expect(await screen.findByText(successorRequest.email)).not.toBeVisible()
      fireEvent.click(screen.getByRole('tab', { name: 'Waiting for approval' }))

      await act(async () => {
        if (changedContext === 'user') {
          finishDecision(
            Response.json({ errors: [{ message: 'Old user refusal.' }] }, { status: 403 })
          )
        } else {
          failDecision(new Error('Old company decision failed.'))
        }
      })

      expect(pendingReads()).toBe(successorListingCount)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(warn).not.toHaveBeenCalled()
      expect(screen.getByText(successorRequest.email)).toBeInTheDocument()

      const decisionCountBeforeCurrentAction = decisionCount
      fireEvent.click(screen.getByTestId('admission-approve'))
      expect(await screen.findByRole('alert')).toHaveTextContent('Approval is unavailable.')
      expect(decisionCount).toBe(decisionCountBeforeCurrentAction + 1)
      await waitFor(() => expect(pendingReads()).toBe(successorListingCount + 1))
    }
  )
})
