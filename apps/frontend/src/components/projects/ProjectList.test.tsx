import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { requireCreated } from '@/test/requireCreated'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { render as renderTestingLibrary, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ProjectList } from './ProjectList'
import { useStore } from '@/store/useStore'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { MemoryRouter } from 'react-router'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { AuthContext } from '@/auth/authContext'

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

function mockInactiveRead() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const data = structuredClone(useStore.getState().data)
      const internal = buildInternalClient(DEFAULT_COMPANY_ID, '2026-01-01T00:00:00.000Z')
      const fullData = {
        ...data,
        clients: [...data.clients.filter((client) => client.id !== internal.id), internal],
      }
      return Response.json({
        data: archiveRecovery(fullData, DEFAULT_COMPANY_ID, 'owner'),
      })
    })
  )
}

afterEach(() => vi.unstubAllGlobals())

beforeEach(async () => {
  await resetStoreWithCompany()
  useStore.getState().clearFilters()
  mockInactiveRead()
})

describe('ProjectList', () => {
  it('opens the schedule on one project and clears stale filters', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Wayne Enterprises', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore
        .getState()
        .addProject({ name: 'Batcave refit', clientId: client.id, color: '#da2d92' })
    )
    useStore.getState().setFilters({ search: 'old search', disciplineId: 'stale-discipline' })
    const user = userEvent.setup()
    render(<ProjectList />)

    await user.click(screen.getByRole('button', { name: 'View Batcave refit in the schedule' }))

    expect(useStore.getState().ui.filters).toMatchObject({
      lens: 'clientProject',
      clientId: client.id,
      projectId: project.id,
      search: '',
      disciplineId: null,
    })
  })
})
