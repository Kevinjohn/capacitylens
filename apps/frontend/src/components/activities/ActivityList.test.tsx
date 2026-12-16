import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { AuthContext } from '@/auth/authContext'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { render as renderTestingLibrary, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ActivityList } from './ActivityList'
import { useStore } from '@/store/useStore'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { MemoryRouter } from 'react-router'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { useState } from 'react'
import type { ReactNode } from 'react'

function TestProviders({
  children,
  initialEntry = '/',
}: {
  children: ReactNode
  initialEntry?: string
}) {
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
          <MemoryRouter initialEntries={[initialEntry]}>{children}</MemoryRouter>
        </OwnerPermissions>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}

const render = (ui: Parameters<typeof renderTestingLibrary>[0], initialEntry = '/') =>
  renderTestingLibrary(ui, {
    wrapper: ({ children }) => (
      <TestProviders initialEntry={initialEntry}>{children}</TestProviders>
    ),
  })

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
  mockInactiveRead()
})

describe('ActivityList', () => {
  it('orders activity kinds and defaults Add activity to project-specific', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)

    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual(['Internal activities', 'All-projects activities', 'Project-specific activities'])

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })
    expect(within(dialog).getByRole('radio', { name: 'Project-specific' })).toBeChecked()
    expect(within(dialog).getByLabelText('Project')).toBeInTheDocument()
  })

  it('creates an all-projects activity and reveals its tab', async () => {
    const user = userEvent.setup()
    render(<ActivityList />, '/activities#activities-internal')

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })
    await user.type(within(dialog).getByLabelText('Name'), 'Internal guide')
    await user.click(within(dialog).getByRole('radio', { name: 'All projects' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'All-projects activities' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
    expect(screen.getByText('Internal guide')).toBeVisible()
  })
})
