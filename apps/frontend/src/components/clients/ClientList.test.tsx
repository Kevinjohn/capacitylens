import { MemoryRouter } from 'react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { requireCreated } from '@/test/requireCreated'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { render as renderTestingLibrary, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ClientList } from './ClientList'
import { useStore } from '@/store/useStore'
import {
  DEFAULT_COMPANY_ID,
  loadPlanningData,
  makeClient,
  resetStoreWithCompany,
  requireValue,
} from '@/test/fixtures'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { queuePlanningPatch } from '@/test/planning/queuePlanningPatch'
import { permissionValue } from '@/test/permissionGrants'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'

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

function mockArchiveRead() {
  archiveRequest.mockImplementation(async () => {
    const data = structuredClone(useStore.getState().data)
    const internal = buildInternalClient(DEFAULT_COMPANY_ID, '2026-01-01T00:00:00.000Z')
    const fullData = {
      ...data,
      clients: [...data.clients.filter((client) => client.id !== internal.id), internal],
    }
    const role = useStore.getState().planning.access?.role ?? 'owner'
    return { data: archiveRecovery(fullData, DEFAULT_COMPANY_ID, role) }
  })
}

function setPlanningRole(role: 'owner' | 'editor') {
  useStore.setState((state) => ({
    planning: {
      ...state.planning,
      phase: { kind: 'ready', lastWrite: null },
      context: { identity: 'test-user', companyId: DEFAULT_COMPANY_ID },
      access: makePlanningAccess({ role }),
    },
  }))
}

function markClientArchived(clientId: string) {
  const data = useStore.getState().data
  loadPlanningData({
    ...data,
    clients: data.clients.map((client) =>
      client.id === clientId ? { ...client, archivedAt: '2026-01-01T00:00:00.000Z' } : client
    ),
  })
}

afterEach(() => vi.unstubAllGlobals())

beforeEach(async () => {
  await resetStoreWithCompany()
  archiveRequest.mockReset()
  mockArchiveRead()
})

describe('ClientList empty state', () => {
  it('opens the schedule on one client and clears stale filters', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Wayne Enterprises', color: '#2d75da' })
    )
    useStore.getState().setFilters({ search: 'old search', disciplineId: 'stale-discipline' })
    const user = userEvent.setup()
    render(<ClientList />)

    await user.click(screen.getByRole('button', { name: 'View Wayne Enterprises in the schedule' }))

    expect(useStore.getState().ui.filters).toMatchObject({
      lens: 'clientProject',
      clientId: client.id,
      projectId: null,
      search: '',
      disciplineId: null,
    })
  })

  it('shows the enriched empty state with a CTA distinct from the top Add button', () => {
    render(<ClientList />)
    expect(screen.getByText('No clients yet.')).toBeInTheDocument()
    // The empty-state CTA and the page's top button have distinct accessible names, so
    // getByRole stays unambiguous for each (no duplicate-name collision).
    expect(screen.getByRole('button', { name: 'Add client' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add your first client' })).toBeInTheDocument()
  })

  it('CTA opens the same create form as the top Add button', async () => {
    const user = userEvent.setup()
    render(<ClientList />)
    await user.click(screen.getByRole('button', { name: 'Add your first client' }))
    expect(screen.getByRole('dialog', { name: 'Add client' })).toBeInTheDocument()
  })
})

it('sorts visible clients alphabetically after hiding Internal without changing stored order', async () => {
  await useStore.getState().addClient({ name: 'Zulu', color: '#2d75da' })
  await useStore.getState().addClient({ name: 'alpha', color: '#76a5e7' })
  await useStore.getState().addClient({ name: 'Bravo', color: '#da2d92' })
  const storedIds = useStore.getState().data.clients.map((client) => client.id)

  render(<ClientList />)

  expect(screen.getAllByTestId('client-row').map((row) => row.textContent)).toEqual([
    'alpha',
    'Bravo',
    'Zulu',
  ])
  expect(screen.queryByText('Internal')).not.toBeInTheDocument()
  expect(useStore.getState().data.clients.map((client) => client.id)).toEqual(storedIds)
})

it('gives repeated client edit controls distinct contextual names', async () => {
  await useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
  await useStore.getState().addClient({ name: 'Globex', color: '#76a5e7' })
  render(<ClientList />)

  expect(screen.getByRole('button', { name: 'Edit Ferris' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Edit Globex' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
})

// Archiving hides a client and its descendants from active views while retaining them for restoration.
describe('ClientList archive flow', () => {
  it('confirms before archiving and keeps the client + its children in the data', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'P', clientId: client.id, color: '#76a5e7' })
    )
    await useStore.getState().addPhase({ name: 'Discovery', projectId: project.id })
    await useStore.getState().addActivity({ name: 'T', kind: 'project', projectId: project.id })
    render(<ClientList />)

    expect(screen.getByText('Ferris')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Archive Ferris' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Archive client\?/i)
    expect(dialog).not.toHaveTextContent('also hid')

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(requireValue(useStore.getState().data.clients[0], 'active client')).toHaveProperty(
      'archivedAt',
      null
    )

    await user.click(screen.getByRole('button', { name: 'Archive Ferris' }))
    queuePlanningPatch(() => ({
      upserts: [{ entity: 'clients', row: { ...client, archivedAt: '2026-01-01T00:00:00.000Z' } }],
      removed: [],
    }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Archive',
      })
    )

    expect(useStore.getState().data.clients).toHaveLength(1)
    expect(useStore.getState().data.clients[0]?.archivedAt).toBeTruthy()
    expect(useStore.getState().data.projects).toHaveLength(1)
    expect(useStore.getState().data.phases).toHaveLength(1)
    expect(useStore.getState().data.activities).toHaveLength(1)
    expect(screen.queryByTestId('client-row')).not.toBeInTheDocument()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Archived' }))
    expect(
      within(await screen.findByTestId('archived-clients-section')).getByText('Ferris')
    ).toBeInTheDocument()
  })

  it('tells Editors they can recover the archived client inline', async () => {
    const user = userEvent.setup()
    await useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
          <ClientList />
        </PermissionContext.Provider>
      </QueryClientProvider>
    )

    await user.click(screen.getByRole('button', { name: 'Archive Ferris' }))

    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Editors, Admins and Owners can restore it by selecting Archived on Clients.'
    )
  })

  it('keeps exactly one quote pair around a redacted private code name in confirmation copy', async () => {
    const user = userEvent.setup()
    const created = await requireCreated(
      useStore.getState().addClient({ name: 'Real client', color: '#2d75da' })
    )
    const client = { ...created, name: '"Nightwing"', isPrivate: true }
    loadPlanningData({ ...useStore.getState().data, clients: [client] })
    render(<ClientList />)

    await user.click(screen.getByRole('button', { name: 'Archive "Nightwing"' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Archive client?' })
    expect(dialog).toHaveTextContent('Archive "Nightwing"?')
    expect(dialog).not.toHaveTextContent('""Nightwing""')
  })

  it('lets an Editor restore an archived identity without inactive management details', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    markClientArchived(client.id)
    setPlanningRole('editor')
    archiveRequest.mockResolvedValueOnce({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        rows: [{ entity: 'clients', id: client.id, label: 'Ferris', archived: true, parent: null }],
      },
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
          <ClientList />
        </PermissionContext.Provider>
      </QueryClientProvider>
    )
    expect(screen.queryByTestId('client-row')).not.toBeInTheDocument()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Archived' }))
    const archive = within(await screen.findByTestId('archived-clients-section'))
    expect(archive.getByText('Ferris')).toBeInTheDocument()
    expect(archive.queryByRole('button', { name: /Edit|Anonymise/ })).not.toBeInTheDocument()
    queuePlanningPatch(() => ({
      upserts: [{ entity: 'clients', row: { ...client, archivedAt: null } }],
      removed: [],
    }))
    archiveRequest.mockResolvedValueOnce({ data: { companyId: DEFAULT_COMPANY_ID, rows: [] } })
    await user.click(archive.getByRole('button', { name: 'Restore Ferris' }))
    expect(screen.getByTestId('client-row')).toHaveTextContent('Ferris')
    await waitFor(() =>
      expect(screen.queryByTestId('archived-clients-section')).not.toBeInTheDocument()
    )
  })

  it('hides archived clients from a Viewer', async () => {
    const role = 'viewer'
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    markClientArchived(client.id)

    render(
      <PermissionContext.Provider value={permissionValue(role, 'resolved')}>
        <ClientList />
      </PermissionContext.Provider>
    )

    expect(screen.queryByText('Ferris')).not.toBeInTheDocument()
    expect(screen.queryByTestId('archived-clients-section')).not.toBeInTheDocument()
  })

  it('restores an archived client from the Archived view', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    markClientArchived(client.id)
    render(<ClientList />)

    queuePlanningPatch(() => ({
      upserts: [{ entity: 'clients', row: { ...client, archivedAt: null } }],
      removed: [],
    }))
    await user.click(await screen.findByRole('button', { name: 'Archived' }))
    await user.click(screen.getByRole('button', { name: 'Restore Ferris' }))

    expect(useStore.getState().data.clients[0]).toHaveProperty('archivedAt', null)
    expect(screen.getByTestId('client-row')).toHaveTextContent('Ferris')
    await waitFor(() =>
      expect(screen.queryByTestId('archived-clients-section')).not.toBeInTheDocument()
    )
  })
})

// The built-in Internal client is a persisted project bucket, so ordinary client management must neither list nor archive it.
describe('ClientList withholds the Archive affordance for the built-in Internal client', () => {
  it('renders no row and no Archive control for the Internal client (only normal clients show)', async () => {
    const internal = buildInternalClient(DEFAULT_COMPANY_ID, '2026-05-01T00:00:00.000Z')
    loadPlanningData({
      ...useStore.getState().data,
      clients: [
        internal,
        makeClient({ id: 'normal-client', companyId: DEFAULT_COMPANY_ID, name: 'Globex' }),
      ],
    })
    await useStore.getState().refreshPlanning()

    render(<ClientList />)

    expect(screen.getByText('Globex')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Archive Globex' })).toBeInTheDocument()

    expect(screen.queryByText(internal.name)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: `Archive ${internal.name}` })
    ).not.toBeInTheDocument()
  })
})

describe('ClientList paging and search', () => {
  const twoDigits = (index: number) => String(index + 1).padStart(2, '0')

  beforeEach(() => {
    loadPlanningData({
      ...useStore.getState().data,
      clients: [
        ...Array.from({ length: 30 }, (_, index) =>
          makeClient({
            id: `client-${twoDigits(index)}`,
            companyId: DEFAULT_COMPANY_ID,
            name: `Daily Planet ${twoDigits(index)}`,
          })
        ),
        makeClient({ id: 'wayne', companyId: DEFAULT_COMPANY_ID, name: 'Wayne Enterprises' }),
      ],
    })
  })

  it('pages 25 clients at a time and filters them by name', async () => {
    const user = userEvent.setup()
    render(<ClientList />)

    expect(screen.getAllByTestId('client-row')).toHaveLength(25)
    const footer = screen.getByTestId('list-pagination')
    expect(footer).toHaveTextContent('Showing 1–25 of 31')
    await user.click(within(footer).getByRole('button', { name: 'Page 2' }))
    expect(screen.getAllByTestId('client-row').map((row) => row.textContent)).toEqual([
      'Daily Planet 26',
      'Daily Planet 27',
      'Daily Planet 28',
      'Daily Planet 29',
      'Daily Planet 30',
      'Wayne Enterprises',
    ])

    await user.type(screen.getByRole('searchbox', { name: 'Search Clients' }), 'wAYNE')
    expect(screen.getAllByTestId('client-row').map((row) => row.textContent)).toEqual([
      'Wayne Enterprises',
    ])
    expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument()
  })

  it('keeps a search without matches apart from the empty state and clears it back to the field', async () => {
    const user = userEvent.setup()
    render(<ClientList />)
    const search = screen.getByRole('searchbox', { name: 'Search Clients' })

    await user.type(search, 'Stark')
    const noMatches = screen.getByTestId('list-search-no-matches')
    expect(noMatches).toHaveTextContent('Nothing matches “Stark”.')
    expect(screen.queryByText('No clients yet.')).not.toBeInTheDocument()

    await user.click(within(noMatches).getByRole('button', { name: 'Clear search' }))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(screen.getAllByTestId('client-row')).toHaveLength(25)
  })
})
