import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { waitFor, render as renderTestingLibrary, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { ResourceList } from './ResourceList'
import { useStore } from '@/store/useStore'
import {
  DEFAULT_COMPANY_ID,
  WORKDAYS,
  resetStoreWithCompany,
  setExternalEnabled,
  setPlaceholdersEnabled,
} from '@/test/fixtures'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { AuthContext } from '@/auth/authContext'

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
  useStore.getState().clearFilters()
  await setPlaceholdersEnabled({ on: true })
  mockInactiveRead()
})

const personDraft = (name: string) => ({
  kind: 'person' as const,
  name,
  jobTitle: 'Developer',
  employmentType: 'permanent' as const,
  engagement: 'studio' as const,
  workingHoursPerDay: 8,
  workingDays: WORKDAYS,
  halfDays: [],
  color: '#1b4f98',
})

describe('ResourceList', () => {
  it('adds a supplementary person and reveals the Supplementary tab', async () => {
    const user = userEvent.setup()
    await useStore.getState().addResource(personDraft('Bruce Wayne'))
    render(<ResourceList />, '/resources#people-resources')

    await user.click(screen.getByRole('button', { name: 'Add resource' }))
    const dialog = screen.getByRole('dialog', { name: 'Add resource' })
    await user.type(within(dialog).getByLabelText('Name'), 'Barry Allen')
    const engagement = within(dialog).getByRole('radiogroup', { name: 'Engagement' })
    await user.click(within(engagement).getByRole('radio', { name: 'Supplementary' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Supplementary' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
    expect(screen.getByText('Barry Allen')).toBeVisible()
  })

  it('adds an external party when external parties are enabled', async () => {
    const user = userEvent.setup()
    await setExternalEnabled({ on: true })
    render(<ResourceList />, '/resources#external-heading')

    await user.click(screen.getByRole('button', { name: 'Add external party' }))
    const dialog = screen.getByRole('dialog', { name: 'Add external party' })
    await user.type(within(dialog).getByLabelText('Company'), 'Ferris Air')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('tab', { name: 'External' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Ferris Air')).toBeVisible()
  })
})
