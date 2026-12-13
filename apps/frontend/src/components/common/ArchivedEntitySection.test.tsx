import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, within, waitFor } from '@testing-library/react'
import { renderWithQueryClient } from '@/test/renderWithQueryClient'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createTuyauReactQueryClient } from '@tuyau/react-query'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import type { ArchiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import type { ReactNode } from 'react'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import {
  DEFAULT_COMPANY_ID,
  makeAppData,
  makeCompany,
  makeResource,
  resetStoreWithData,
  updatePlanningFixtureSource,
} from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { ArchivedEntitySection } from './ArchivedEntitySection'
import { permissionValue } from '@/test/permissionGrants'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'
import { readFetchCalls } from '@/test/fetchRequests'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('@/api/queryClient', async (original) => ({
  ...(await original<typeof import('@/api/queryClient')>()),
  client: { request },
  api: createTuyauReactQueryClient({ client: { request } as never }),
}))

let serverData = makeAppData()
const archivedRecovery = (
  companyId: string,
  role: 'owner' | 'admin' | 'editor' = 'editor'
): ArchiveRecovery => archiveRecovery(serverData, companyId, role)

const render = (ui: React.ReactElement, path = '/') =>
  renderWithQueryClient(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>)

async function openArchive() {
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Archived' }))
}

function authenticated(children: ReactNode, role: 'owner' | 'admin' | 'editor') {
  return (
    <AuthContext.Provider
      value={{
        user: { id: 'test-user' },
        refreshAuth: async () => {},
        signOut: async () => {},
      }}
    >
      <PermissionContext.Provider value={permissionValue(role, 'resolved')}>
        {children}
      </PermissionContext.Provider>
    </AuthContext.Provider>
  )
}

beforeEach(async () => {
  request.mockReset()
  const resource = makeResource({
    id: 'resource-archive',
    companyId: DEFAULT_COMPANY_ID,
    name: 'Diana Prince',
    jobTitle: 'Designer',
    avatarUrl: 'https://images.example/diana.png',
    archivedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  })
  serverData = makeAppData({
    clients: [buildInternalClient(DEFAULT_COMPANY_ID, '2026-01-01T00:00:00.000Z')],
    resources: [resource],
  })
  await resetStoreWithData(serverData, DEFAULT_COMPANY_ID)
  setPlanningRole('owner')
  request.mockImplementation(async (_name: string, args: { params: { companyId: string } }) => {
    const role = useStore.getState().planning.access?.role ?? 'owner'
    return {
      data: archivedRecovery(args.params.companyId, role === 'viewer' ? 'editor' : role),
    }
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((input instanceof Request ? input.method : init?.method) === 'POST') {
        serverData = {
          ...serverData,
          resources: serverData.resources.map((row) =>
            row.id === 'resource-archive'
              ? { ...row, name: 'Anonymised person', avatarUrl: null }
              : row
          ),
        }
        updatePlanningFixtureSource(serverData)
        return new Response(null, { status: 204 })
      }
      return Response.json({ data: serverData })
    })
  )
})
afterEach(() => vi.unstubAllGlobals())

function setPlanningRole(role: 'owner' | 'admin' | 'editor', companyId = DEFAULT_COMPANY_ID) {
  useStore.setState((state) => ({
    activeCompanyId: companyId,
    planning: {
      ...state.planning,
      phase: { kind: 'ready', lastWrite: null },
      context: { identity: 'test-user', companyId },
      access: makePlanningAccess({ role }),
    },
  }))
}

describe('archived resource actions', () => {
  it('renders job title and confirms anonymisation for an Owner from planning_archive without includeInactive', async () => {
    const user = userEvent.setup()
    render(authenticated(<ArchivedEntitySection entity="resources" title="Resources" />, 'owner'))
    await openArchive()
    const anonymiseButton = await screen.findByRole('button', { name: 'Anonymise Diana Prince' })
    expect(screen.getByText('Designer')).toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
      'api.planning_archive.show',
      expect.objectContaining({ params: { companyId: DEFAULT_COMPANY_ID } })
    )
    const callsBeforeClick = await readFetchCalls(vi.mocked(fetch))
    expect(callsBeforeClick.filter((call) => call.path.includes('includeInactive=1'))).toEqual([])

    await user.click(anonymiseButton)
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('This cannot be undone.')
    await user.click(within(dialog).getByRole('button', { name: 'Anonymise' }))
    await waitFor(() =>
      expect(useStore.getState().data.resources[0]?.name).toBe('Anonymised person')
    )
    const callsAfterClick = await readFetchCalls(vi.mocked(fetch))
    expect(callsAfterClick).toContainEqual(
      expect.objectContaining({
        path: '/api/v1/companies/acct-test/resources/resource-archive/anonymisation',
        method: 'POST',
      })
    )
    expect(callsAfterClick.filter((call) => call.path.includes('includeInactive=1'))).toEqual([])
    expect(useStore.getState().data.resources[0]?.avatarUrl).toBeNull()
  })

  it('renders job title and anonymisation controls for an Admin from planning_archive without includeInactive', async () => {
    setPlanningRole('admin')
    render(authenticated(<ArchivedEntitySection entity="resources" title="Resources" />, 'admin'))
    await openArchive()
    expect(
      await screen.findByRole('button', { name: 'Anonymise Diana Prince' })
    ).toBeInTheDocument()
    expect(screen.getByText('Designer')).toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
      'api.planning_archive.show',
      expect.objectContaining({ params: { companyId: DEFAULT_COMPANY_ID } })
    )
    const calls = await readFetchCalls(vi.mocked(fetch))
    expect(calls.filter((call) => call.path.includes('includeInactive=1'))).toEqual([])
  })

  it('clears an anonymisation confirmation when switching companies and back', async () => {
    const otherCompanyId = 'wayne-enterprises'
    const otherData = makeAppData({
      companies: [makeCompany({ id: otherCompanyId, name: 'Wayne Enterprises' })],
      resources: [
        makeResource({
          companyId: otherCompanyId,
          name: 'Bruce Wayne',
          jobTitle: 'Founder',
          archivedAt: '2026-01-01T00:00:00.000Z',
        }),
      ],
    })
    request.mockImplementation(async (_name: string, args: { params: { companyId: string } }) => ({
      data: archiveRecovery(
        args.params.companyId === otherCompanyId ? otherData : serverData,
        args.params.companyId,
        'owner'
      ),
    }))
    const user = userEvent.setup()
    render(authenticated(<ArchivedEntitySection entity="resources" title="Resources" />, 'owner'))
    await openArchive()
    await user.click(await screen.findByRole('button', { name: 'Anonymise Diana Prince' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    act(() => setPlanningRole('owner', otherCompanyId))
    await openArchive()
    expect(await screen.findByRole('button', { name: 'Anonymise Bruce Wayne' })).toBeVisible()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    act(() => setPlanningRole('owner', DEFAULT_COMPANY_ID))
    await openArchive()
    await screen.findByText('Diana Prince')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('lets an Editor recover an identity without inactive details or anonymisation', async () => {
    setPlanningRole('editor')
    request.mockResolvedValue({ data: archivedRecovery(DEFAULT_COMPANY_ID, 'editor') })
    render(
      <QueryClientProvider client={new QueryClient()}>
        {authenticated(<ArchivedEntitySection entity="resources" title="Resources" />, 'editor')}
      </QueryClientProvider>
    )
    await openArchive()
    expect(await screen.findByRole('button', { name: 'Restore Diana Prince' })).toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
      'api.planning_archive.show',
      expect.objectContaining({ params: { companyId: DEFAULT_COMPANY_ID } })
    )
    expect(screen.queryByText('Designer')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Anonymise/ })).not.toBeInTheDocument()
  })

  it('restores an Editor identity through the typed planning intent', async () => {
    await useStore.getState().refreshPlanning()
    setPlanningRole('editor')
    request
      .mockResolvedValueOnce({ data: archivedRecovery(DEFAULT_COMPANY_ID, 'editor') })
      .mockResolvedValue({ data: { companyId: DEFAULT_COMPANY_ID, rows: [] } })
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        {authenticated(
          <ArchivedEntitySection entity="resources" title="Resources">
            <h2>Active resources</h2>
          </ArchivedEntitySection>,
          'editor'
        )}
      </QueryClientProvider>
    )
    await openArchive()
    await user.click(await screen.findByRole('button', { name: 'Restore Diana Prince' }))
    await waitFor(() =>
      expect(screen.queryByTestId('archived-resources-section')).not.toBeInTheDocument()
    )
    expect(screen.getByRole('heading', { name: 'Active resources' }).parentElement).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Archived' })).not.toBeInTheDocument()
    expect(useStore.getState().data.resources[0]?.archivedAt).toBeNull()
    expect(request).toHaveBeenCalledWith(
      'api.planning_archive.show',
      expect.objectContaining({ params: { companyId: DEFAULT_COMPANY_ID } })
    )
  })
})

describe('archived paging and search', () => {
  it('pages and searches each archived resource group on its own', async () => {
    const user = userEvent.setup()
    const twoDigits = (index: number) => String(index + 1).padStart(2, '0')
    const archivedRow = (group: 'studio' | 'external', id: string, label: string) => ({
      entity: 'resources' as const,
      group,
      id,
      label,
      archived: true,
      parent: null,
    })
    request.mockResolvedValue({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        rows: [
          ...Array.from({ length: 30 }, (_, index) =>
            archivedRow('studio', `studio-${twoDigits(index)}`, `Arkham guard ${twoDigits(index)}`)
          ),
          ...Array.from({ length: 11 }, (_, index) =>
            archivedRow(
              'external',
              `external-${twoDigits(index)}`,
              index === 10 ? 'Lexcorp Printing' : `Ace Chemicals ${twoDigits(index)}`
            )
          ),
        ],
      },
    })
    setPlanningRole('editor')
    render(authenticated(<ArchivedEntitySection entity="resources" title="Resources" />, 'editor'))

    await openArchive()
    const studio = within(await screen.findByTestId('archived-resources-studio-group'))
    const external = within(screen.getByTestId('archived-resources-external-group'))
    expect(studio.getAllByTestId('archived-row')).toHaveLength(25)
    expect(studio.getByRole('navigation', { name: 'Archived Studio pages' })).toBeInTheDocument()
    expect(studio.getByRole('searchbox', { name: 'Search Archived Studio' })).toBeInTheDocument()
    expect(external.getAllByTestId('archived-row')).toHaveLength(11)
    expect(external.queryByTestId('list-pagination')).not.toBeInTheDocument()

    await user.click(studio.getByRole('button', { name: 'Next' }))
    expect(studio.getAllByTestId('archived-row')).toHaveLength(5)

    await user.type(external.getByRole('searchbox', { name: 'Search Archived External' }), 'lex')
    expect(external.getAllByTestId('archived-row').map((row) => row.textContent)).toEqual([
      expect.stringContaining('Lexcorp Printing'),
    ])
    expect(studio.getAllByTestId('archived-row')).toHaveLength(5)
  })

  it('shows the page holding the archived row a Restore parent link names', async () => {
    const twoDigits = (index: number) => String(index + 1).padStart(2, '0')
    request.mockResolvedValue({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        rows: Array.from({ length: 30 }, (_, index) => ({
          entity: 'clients' as const,
          id: `client-${twoDigits(index)}`,
          label: `Wayne Enterprises ${twoDigits(index)}`,
          archived: true,
          parent: null,
        })),
      },
    })
    setPlanningRole('editor')
    render(
      authenticated(<ArchivedEntitySection entity="clients" title="Clients" />, 'editor'),
      '/clients#archived-client-28'
    )

    const rows = await screen.findAllByTestId('archived-row')
    expect(rows).toHaveLength(5)
    expect(document.getElementById('archived-client-28')).toHaveFocus()
  })
})
