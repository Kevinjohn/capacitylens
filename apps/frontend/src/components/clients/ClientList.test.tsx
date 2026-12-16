import { MemoryRouter } from 'react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { requireCreated } from '@/test/requireCreated'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { render as renderTestingLibrary, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ClientList } from './ClientList'
import { useStore } from '@/store/useStore'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { AuthContext } from '@/auth/authContext'
import { OwnerPermissions } from '@/test/ownerPermissions'

const { archiveRequest } = vi.hoisted(() => ({ archiveRequest: vi.fn() }))
vi.mock('@/api/queryClient', async (original) => {
  const { createTuyauReactQueryClient } = await import('@tuyau/react-query')
  return {
    ...(await original<typeof import('@/api/queryClient')>()),
    client: { request: archiveRequest },
    api: createTuyauReactQueryClient({ client: { request: archiveRequest } as never }),
  }
})

function TestProviders({ children }: { children: ReactNode }) {
  const [cache] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={cache}>
      <AuthContext.Provider
        value={{
          user: { id: 'test-user' },
          refreshAuth: async () => {},
          signOut: async () => {},
        }}
      >
        <OwnerPermissions>
          <MemoryRouter>{children}</MemoryRouter>
        </OwnerPermissions>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}

const render = (ui: Parameters<typeof renderTestingLibrary>[0]) =>
  renderTestingLibrary(ui, { wrapper: TestProviders })

afterEach(() => vi.unstubAllGlobals())

beforeEach(async () => {
  await resetStoreWithCompany()
  archiveRequest.mockReset().mockImplementation(async () => {
    const data = structuredClone(useStore.getState().data)
    const internal = buildInternalClient(DEFAULT_COMPANY_ID, '2026-01-01T00:00:00.000Z')
    const fullData = {
      ...data,
      clients: [...data.clients.filter((client) => client.id !== internal.id), internal],
    }
    return { data: archiveRecovery(fullData, DEFAULT_COMPANY_ID, 'owner') }
  })
})

describe('ClientList', () => {
  it('shows empty state and opens the create dialog', async () => {
    const user = userEvent.setup()
    render(<ClientList />)
    expect(screen.getByText('No clients yet.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add your first client' }))
    expect(screen.getByRole('dialog', { name: 'Add client' })).toBeInTheDocument()
  })

  it('sorts visible clients alphabetically, hides Internal, and opens schedule filtered to a client', async () => {
    await useStore.getState().addClient({ name: 'Zulu', color: '#2d75da' })
    const alpha = await requireCreated(
      useStore.getState().addClient({ name: 'alpha', color: '#76a5e7' })
    )
    useStore.getState().setFilters({ search: 'old search', disciplineId: 'stale-discipline' })

    const user = userEvent.setup()
    render(<ClientList />)

    expect(screen.getAllByTestId('client-row').map((row) => row.textContent)).toEqual([
      'alpha',
      'Zulu',
    ])
    expect(screen.queryByText('Internal')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'View alpha in the schedule' }))
    expect(useStore.getState().ui.filters).toMatchObject({
      lens: 'clientProject',
      clientId: alpha.id,
      projectId: null,
      search: '',
      disciplineId: null,
    })
  })
})
