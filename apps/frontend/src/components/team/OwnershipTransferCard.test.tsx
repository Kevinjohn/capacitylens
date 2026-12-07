import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { m } from '@/i18n'
import { AuthContext } from '@/auth/authContext'
import type { AuthContextValue } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import type { TeamMember } from '@/account/teamAccessApi'
import { createDeferred } from '@/test/createDeferred'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { publishBootstrapCompanySummaries } from '@/auth/useCompanySummaries'
import { OwnershipTransferCard } from './OwnershipTransferCard'
import { grantFor, permissionValue, masqueradeGrantFor } from '@/test/permissionGrants'
import { makeTeamPageFields } from '@/test/teamPageFields'

const client = vi.hoisted(() => ({ getTeam: vi.fn(), transferOwnership: vi.fn() }))
const reproject = vi.hoisted(() => vi.fn(async () => true))
const confirmOwnership = vi.hoisted(() => vi.fn<() => Promise<string>>())

vi.mock('@/account/teamAccessApi', () => ({ teamAccessApi: client }))
vi.mock('@/auth/reprojectAccess', () => ({ reprojectAccess: reproject }))
vi.mock('@/auth/PasswordConfirmationDialog', () => ({
  PasswordConfirmationDialog: ({
    onConfirmed,
  }: {
    onConfirmed: (confirmationId: string) => void
  }) => (
    <button type="button" onClick={() => void confirmOwnership().then(onConfirmed)}>
      Confirm action
    </button>
  ),
}))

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
const INACTIVE_ADMIN = member({
  userId: 'alfred',
  role: 'admin',
  name: 'Alfred Pennyworth',
  status: 'suspended',
})
// An active Admin whose admission an Owner revoked: the server reports them ineligible.
const REVOKED_ADMIN = member({
  userId: 'harvey',
  role: 'admin',
  name: 'Harvey Dent',
  ownershipCandidate: false,
})

function renderAs({
  role = 'owner',
  refreshAuth = vi.fn(async () => {}),
}: {
  role?: 'owner' | 'admin' | 'editor' | 'viewer'
  refreshAuth?: () => Promise<void>
} = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const auth: AuthContextValue = {
    user: { id: 'bruce', email: 'bruce@wayne.test' },
    refreshAuth,
    signOut: async () => {},
  }
  return {
    refreshAuth,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={auth}>
          <PermissionContext.Provider value={permissionValue(role, 'resolved')}>
            <OwnershipTransferCard />
          </PermissionContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    ),
  }
}

async function openOwnershipDialog(): Promise<void> {
  fireEvent.click(await screen.findByTestId('ownership-transfer-open'))
  await screen.findByRole('dialog', { name: m.ownership_transfer_heading() })
}

async function selectNextOwner(): Promise<void> {
  await userEvent.click(
    await screen.findByRole('combobox', { name: m.ownership_transfer_nominee_label() })
  )
  await userEvent.click(await screen.findByRole('option', { name: ADMIN.name ?? '' }))
}

beforeEach(async () => {
  useStore.setState({ masquerade: { kind: 'inactive' } })
  vi.clearAllMocks()
  confirmOwnership.mockReset().mockResolvedValue('proof-1')
  client.getTeam.mockResolvedValue({
    kind: 'ok',
    status: 200,
    value: {
      members: [OWNER, ADMIN, INACTIVE_ADMIN],
      ...makeTeamPageFields([OWNER, ADMIN, INACTIVE_ADMIN]),
      signInTrackingEnabled: false,
      resourceCandidates: [],
      invites: [],
      admissionRequests: [],
    },
  })
  client.transferOwnership.mockResolvedValue({
    kind: 'ok',
    status: 200,
    value: { fromUserId: OWNER.userId, toUserId: ADMIN.userId },
  })
  reproject.mockResolvedValue(true)
  await resetStoreWithCompany(DEFAULT_COMPANY_ID)
})

describe('OwnershipTransferCard', () => {
  it('lets the Owner confirm an immediate transfer to an active Admin', async () => {
    const refreshAuth = vi.fn(async () => {})
    renderAs({ refreshAuth })
    await openOwnershipDialog()
    await selectNextOwner()

    expect(screen.getByTestId('ownership-transfer-confirmation')).toHaveTextContent(
      m.ownership_transfer_confirmation()
    )
    const transfer = screen.getByTestId('ownership-transfer-complete')
    expect(transfer).toHaveTextContent(m.ownership_transfer_submit())
    fireEvent.click(transfer)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm action' }))

    await waitFor(() => {
      expect(client.transferOwnership).toHaveBeenCalledWith(expect.any(Function), {
        companyId: DEFAULT_COMPANY_ID,
        targetUserId: ADMIN.userId,
        confirmationId: 'proof-1',
      })
    })
    await waitFor(() => expect(reproject).toHaveBeenCalledWith(DEFAULT_COMPANY_ID))
    expect(refreshAuth).toHaveBeenCalledOnce()
  })

  it('skips re-reading company summaries when refreshAuth seeds a fresh bootstrap directory', async () => {
    const refreshAuth = vi.fn(async () => {
      publishBootstrapCompanySummaries(
        {
          ambiguous: false,
          items: [
            {
              id: DEFAULT_COMPANY_ID,
              name: 'Wayne Enterprises',
              role: 'admin',
              ...grantFor('admin'),
            },
          ],
        },
        OWNER.userId,
        () => true
      )
    })
    renderAs({ refreshAuth })
    await openOwnershipDialog()
    await selectNextOwner()

    fireEvent.click(screen.getByTestId('ownership-transfer-complete'))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm action' }))

    await waitFor(() =>
      expect(reproject).toHaveBeenCalledWith(DEFAULT_COMPANY_ID, {
        includeCompanySummaries: false,
      })
    )
    expect(refreshAuth).toHaveBeenCalledOnce()
  })

  it.each(['picking', 'proving'] as const)(
    'closes the transfer dialog on a company switch while %s',
    async (stage) => {
      renderAs()
      await openOwnershipDialog()
      await selectNextOwner()
      if (stage === 'proving') {
        fireEvent.click(screen.getByTestId('ownership-transfer-complete'))
        expect(screen.getByRole('button', { name: 'Confirm action' })).toBeInTheDocument()
      }

      act(() => useStore.setState({ activeCompanyId: 'wayne-enterprises' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Confirm action' })).not.toBeInTheDocument()
      expect(client.transferOwnership).not.toHaveBeenCalled()

      await openOwnershipDialog()
      expect(await screen.findByTestId('ownership-transfer-complete')).toBeDisabled()
    }
  )

  it.each([false, true])(
    'ignores a pending proof after switching companies (return to original: %s)',
    async (returnToOriginal) => {
      const proof = createDeferred<string>()
      confirmOwnership.mockReturnValueOnce(proof.promise)
      renderAs()
      await openOwnershipDialog()
      await selectNextOwner()
      fireEvent.click(screen.getByTestId('ownership-transfer-complete'))
      fireEvent.click(await screen.findByRole('button', { name: 'Confirm action' }))
      expect(confirmOwnership).toHaveBeenCalledOnce()

      act(() => useStore.setState({ activeCompanyId: 'wayne-enterprises' }))
      expect(screen.queryByRole('button', { name: 'Confirm action' })).not.toBeInTheDocument()
      if (returnToOriginal) {
        act(() => useStore.setState({ activeCompanyId: DEFAULT_COMPANY_ID }))
      }

      await act(async () => proof.resolve('proof-1'))

      expect(client.transferOwnership).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }
  )

  it('excludes suspended Admins', async () => {
    renderAs()
    await openOwnershipDialog()
    fireEvent.click(screen.getByRole('combobox', { name: m.ownership_transfer_nominee_label() }))

    expect(await screen.findByRole('option', { name: ADMIN.name ?? '' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: INACTIVE_ADMIN.name ?? '' })).toBeNull()
  })

  it('excludes an active Admin the server reports ineligible', async () => {
    client.getTeam.mockResolvedValue({
      kind: 'ok',
      status: 200,
      value: {
        members: [OWNER, ADMIN, REVOKED_ADMIN],
        ...makeTeamPageFields([OWNER, ADMIN, REVOKED_ADMIN]),
        signInTrackingEnabled: false,
        resourceCandidates: [],
        invites: [],
        admissionRequests: [],
      },
    })
    renderAs()
    await openOwnershipDialog()
    fireEvent.click(screen.getByRole('combobox', { name: m.ownership_transfer_nominee_label() }))

    expect(await screen.findByRole('option', { name: ADMIN.name ?? '' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: REVOKED_ADMIN.name ?? '' })).toBeNull()
  })

  it('shows a clear empty state when there are no eligible Admins', async () => {
    client.getTeam.mockResolvedValue({
      kind: 'ok',
      status: 200,
      value: {
        members: [OWNER, INACTIVE_ADMIN, REVOKED_ADMIN],
        ...makeTeamPageFields([OWNER, INACTIVE_ADMIN, REVOKED_ADMIN]),
        signInTrackingEnabled: false,
        resourceCandidates: [],
        invites: [],
        admissionRequests: [],
      },
    })
    renderAs()
    await openOwnershipDialog()

    expect(await screen.findByTestId('ownership-transfer-no-candidates')).toHaveTextContent(
      m.ownership_transfer_no_candidates()
    )
    expect(screen.queryByTestId('ownership-transfer-complete')).toBeNull()
  })

  it('retains the same target after an uncertain response and refreshes access', async () => {
    client.transferOwnership
      .mockResolvedValueOnce({ kind: 'unknown', status: 503, message: null })
      .mockResolvedValueOnce({
        kind: 'ok',
        status: 200,
        value: { fromUserId: 'bruce', toUserId: 'selina' },
      })
    renderAs()
    await openOwnershipDialog()
    await selectNextOwner()

    fireEvent.click(await screen.findByTestId('ownership-transfer-complete'))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm action' }))
    expect(await screen.findByText(m.ownership_transfer_uncertain())).toBeInTheDocument()
    await waitFor(() => expect(reproject).toHaveBeenCalledOnce())

    fireEvent.click(await screen.findByTestId('ownership-transfer-complete'))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm action' }))
    await waitFor(() => expect(client.transferOwnership).toHaveBeenCalledTimes(2))
    expect(client.transferOwnership.mock.calls).toEqual([
      [
        expect.any(Function),
        {
          companyId: DEFAULT_COMPANY_ID,
          targetUserId: ADMIN.userId,
          confirmationId: 'proof-1',
        },
      ],
      [
        expect.any(Function),
        {
          companyId: DEFAULT_COMPANY_ID,
          targetUserId: ADMIN.userId,
          confirmationId: 'proof-1',
        },
      ],
    ])
  })

  it('closes the active company if authoritative access cannot be reconciled', async () => {
    reproject.mockResolvedValue(false)
    renderAs()
    await openOwnershipDialog()
    await selectNextOwner()
    fireEvent.click(screen.getByTestId('ownership-transfer-complete'))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm action' }))

    await waitFor(() => expect(useStore.getState().activeCompanyId).toBeNull())
    expect(useStore.getState().notice?.message).toBe(m.settings_members_access_refresh_failed())
  })

  it('does not render transfer controls for a non-Owner or masqueraded view', () => {
    const nonOwner = renderAs({ role: 'admin' })
    expect(screen.queryByTestId('ownership-transfer-card')).toBeNull()
    expect(client.getTeam).not.toHaveBeenCalled()
    nonOwner.unmount()

    useStore.setState({
      masquerade: {
        kind: 'active',
        projection: 'warm',
        state: {
          companyId: DEFAULT_COMPANY_ID,
          targetUserId: 'selina',
          targetName: 'Selina Kyle',
          effectiveRole: 'owner',
          ...masqueradeGrantFor('owner'),
          startedAt: '2026-09-01T00:00:00.000Z',
          expiresAt: '2999-09-01T00:15:00.000Z',
          token: 'masquerade-token',
        },
        generation: 1,
      },
    })
    renderAs()
    expect(screen.queryByTestId('ownership-transfer-card')).toBeNull()
    expect(client.getTeam).not.toHaveBeenCalled()
  })
})
