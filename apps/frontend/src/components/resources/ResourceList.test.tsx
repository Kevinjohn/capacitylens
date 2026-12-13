import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { requireCreated } from '@/test/requireCreated'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import {
  waitFor,
  fireEvent,
  render as renderTestingLibrary,
  screen,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { ResourceList } from './ResourceList'
import { useStore } from '@/store/useStore'
import {
  DEFAULT_COMPANY_ID,
  WORKDAYS,
  loadPlanningData,
  makeResource,
  resetStoreWithCompany,
  requireValue,
  setExternalEnabled,
  setPlaceholdersEnabled,
} from '@/test/fixtures'
import { PermissionContext } from '@/auth/permissionContext'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { AuthContext } from '@/auth/authContext'
import { queuePlanningPatch } from '@/test/planning/queuePlanningPatch'
import { permissionValue } from '@/test/permissionGrants'
import { readFetchCalls } from '@/test/fetchRequests'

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
  // Enable placeholders for this suite because the management cases require their otherwise-hidden section.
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

const freelancerDraft = (name: string) => ({
  kind: 'person' as const,
  name,
  jobTitle: 'Designer',
  employmentType: 'freelancer' as const,
  engagement: 'studio' as const,
  workingHoursPerDay: 8,
  workingDays: WORKDAYS,
  halfDays: [],
  color: '#ed841b',
})

describe('ResourceList display', () => {
  it('reveals Supplementary when the first Supplementary person creates the split', async () => {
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

  it('reveals External after a successful external-party creation', async () => {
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

  it('keeps the Placeholders group on cancel and reveals it after a placeholder is saved', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    render(<ResourceList />)

    await user.click(screen.getByRole('tab', { name: 'Placeholders' }))
    await user.click(screen.getByRole('button', { name: 'Add placeholder' }))
    const dialog = screen.getByRole('dialog', { name: 'Add placeholder' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('tab', { name: 'Placeholders' })).toHaveAttribute(
      'aria-selected',
      'true'
    )

    await user.click(screen.getByRole('button', { name: 'Add placeholder' }))
    const reopened = screen.getByRole('dialog', { name: 'Add placeholder' })
    await user.type(within(reopened).getByLabelText('Job title'), 'Design lead')
    fireEvent.keyDown(within(reopened).getByLabelText('Bound project'), { key: 'ArrowDown' })
    await user.click(screen.getByRole('option', { name: 'Ferris / Lightning' }))
    await user.click(within(reopened).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Placeholders' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(screen.getByText('Design lead')).toBeVisible()
  })

  it('does not direct resource management to Team & access', () => {
    render(
      <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
        <ResourceList />
      </PermissionContext.Provider>
    )

    expect(screen.queryByTestId('resource-team-link')).not.toBeInTheDocument()
    expect(screen.queryByText(/manage team links/i)).not.toBeInTheDocument()
  })

  it('sorts each visible section by displayed name without changing stored resource order', async () => {
    await setExternalEnabled({ on: true })
    await useStore.getState().addResource(personDraft('Zulu'))
    await useStore.getState().addResource(personDraft('alpha'))
    await useStore.getState().addResource(personDraft('Bravo'))
    await useStore.getState().addResource({
      ...personDraft('Zeta Partners'),
      kind: 'external',
      jobTitle: 'Partner studio',
    })
    await useStore
      .getState()
      .addResource({ ...personDraft('Ferris Print'), kind: 'external', jobTitle: 'Print partner' })
    const storedIds = useStore.getState().data.resources.map((resource) => resource.id)

    render(<ResourceList />)

    expect(
      screen
        .getAllByTestId('resource-row')
        .map((row) => row.querySelector('.font-medium')?.textContent)
    ).toEqual(['alpha', 'Bravo', 'Zulu'])
    expect(
      screen
        .getAllByTestId('external-row')
        .map((row) => row.querySelector('.font-medium')?.textContent)
    ).toEqual(['Ferris Print', 'Zeta Partners'])
    expect(useStore.getState().data.resources.map((resource) => resource.id)).toEqual(storedIds)
  })

  it('puts favourites first within People and External and toggles them accessibly', async () => {
    const user = userEvent.setup()
    await setExternalEnabled({ on: true })
    await useStore.getState().addResource(personDraft('Alpha'))
    await useStore.getState().addResource({ ...personDraft('Zulu'), isFavourite: true })
    await useStore
      .getState()
      .addResource({ ...personDraft('Ferris'), kind: 'external', jobTitle: 'Print partner' })
    await useStore.getState().addResource({
      ...personDraft('Zeta'),
      kind: 'external',
      jobTitle: 'Partner studio',
      isFavourite: true,
    })

    render(<ResourceList />)

    expect(
      screen
        .getAllByTestId('resource-row')
        .map((row) => row.querySelector('.font-medium')?.textContent)
    ).toEqual(['Zulu', 'Alpha'])
    expect(
      screen
        .getAllByTestId('external-row')
        .map((row) => row.querySelector('.font-medium')?.textContent)
    ).toEqual(['Zeta', 'Ferris'])

    const favouriteAlpha = screen.getByRole('button', { name: 'Add Alpha to favourites' })
    expect(favouriteAlpha).toHaveAttribute('aria-pressed', 'false')
    await user.click(favouriteAlpha)

    expect(screen.getByRole('button', { name: 'Remove Alpha from favourites' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(
      screen
        .getAllByTestId('resource-row')
        .map((row) => row.querySelector('.font-medium')?.textContent)
    ).toEqual(['Alpha', 'Zulu'])
  })

  it('separates Studio and Supplementary once a Supplementary person exists, with favourites first inside each', async () => {
    await useStore.getState().addResource(personDraft('Studio Zulu'))
    await useStore.getState().addResource({ ...personDraft('Studio Alpha'), isFavourite: true })
    await useStore.getState().addResource({
      ...personDraft('Supplementary Alpha'),
      engagement: 'supplementary',
    })
    await useStore.getState().addResource({
      ...personDraft('Supplementary Zulu'),
      engagement: 'supplementary',
      isFavourite: true,
    })

    render(<ResourceList />)

    const studio = screen.getByRole('heading', { name: 'Studio' }).closest('section')
    if (!studio) throw new Error('Studio section missing')
    const supplementary = screen.getByRole('heading', { name: 'Supplementary' }).closest('section')
    if (!supplementary) throw new Error('Supplementary section missing')
    expect(
      within(studio)
        .getAllByTestId('resource-row')
        .map((row) => row.textContent)
    ).toEqual([expect.stringContaining('Studio Alpha'), expect.stringContaining('Studio Zulu')])
    expect(
      within(supplementary)
        .getAllByTestId('resource-row')
        .map((row) => row.textContent)
    ).toEqual([
      expect.stringContaining('Supplementary Zulu'),
      expect.stringContaining('Supplementary Alpha'),
    ])
  })

  it('hides direct section create actions from viewers', async () => {
    await useStore.getState().addResource(personDraft('Alice'))
    render(
      <PermissionContext.Provider value={permissionValue('viewer')}>
        <ResourceList />
      </PermissionContext.Provider>
    )

    expect(screen.queryByRole('button', { name: 'Add resource' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add placeholder' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Add Alice to favourites' })
    ).not.toBeInTheDocument()
  })

  it('shows an empty state when no resources exist', () => {
    render(<ResourceList />)
    expect(screen.getByText(/No resources yet/i)).toBeInTheDocument()
  })

  it('omits both fixed hours text and dangling metadata separators', async () => {
    await useStore.getState().updateCompany(DEFAULT_COMPANY_ID, { disciplinesEnabled: false })
    await useStore.getState().addResource({ ...personDraft('Alice'), jobTitle: '' })
    render(<ResourceList />)

    const row = screen.getByTestId('resource-row')
    expect(row).not.toHaveTextContent(/\d+h\/day/)
    expect(row).not.toHaveTextContent('·')
  })

  it('omits missing and dangling disciplines without losing valid job title or discipline metadata', async () => {
    const discipline = await requireCreated(
      useStore.getState().addDiscipline({ name: 'Design', color: '#1b4f98' })
    )
    await useStore.getState().addResource(personDraft('Role only'))
    await useStore.getState().addResource({
      ...personDraft('Discipline only'),
      jobTitle: '',
      disciplineId: discipline.id,
    })
    await useStore.getState().addResource({ ...personDraft('No metadata'), jobTitle: '' })
    const dangling = await requireCreated(
      useStore
        .getState()
        .addResource({ ...personDraft('Dangling discipline'), jobTitle: 'Researcher' })
    )
    // Ordinary writes reject dangling references. Inject one at the view boundary to prove a
    // malformed/legacy set still renders safely rather than exposing a placeholder glyph.
    useStore.setState((state) => ({
      data: {
        ...state.data,
        resources: state.data.resources.map((resource) =>
          resource.id === dangling.id
            ? { ...resource, disciplineId: 'deleted-discipline' }
            : resource
        ),
      },
    }))

    render(<ResourceList />)

    const rows = new Map(
      screen
        .getAllByTestId('resource-row')
        .map((row) => [
          row.querySelector('.font-medium')?.textContent,
          row.querySelector('span.text-sm.text-muted-foreground')?.textContent,
        ])
    )
    expect(rows.get('Role only')).toBe('Developer')
    expect(rows.get('Discipline only')).toBe('Design')
    expect(rows.get('No metadata')).toBeUndefined()
    expect(rows.get('Dangling discipline')).toBe('Researcher')
    expect(
      screen.getAllByTestId('resource-row').every((row) => !row.textContent.includes('—'))
    ).toBe(true)
  })

  it('gives repeated external-party edit controls distinct contextual names', async () => {
    await setExternalEnabled({ on: true })
    await useStore.getState().addResource({
      ...personDraft('Kord Industries'),
      kind: 'external',
      jobTitle: 'Partner studio',
    })
    await useStore
      .getState()
      .addResource({ ...personDraft('Pixel Forge'), kind: 'external', jobTitle: 'Print partner' })
    render(<ResourceList />)

    expect(screen.getByRole('button', { name: 'Edit Kord Industries' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Pixel Forge' })).toBeInTheDocument()
  })

  it('does not show a "placeholder" tag or "Temp" tag for a permanent person', async () => {
    await useStore.getState().addResource(personDraft('Alice'))
    render(<ResourceList />)
    const rows = screen.getAllByTestId('resource-row')
    expect(rows).toHaveLength(1)
    const row = requireValue(rows[0], 'resource row')
    expect(within(row).queryByText('placeholder')).not.toBeInTheDocument()
    expect(within(row).queryByText('Temp')).not.toBeInTheDocument()
  })

  it('renders a freelancer with no employment-type badge', async () => {
    await useStore.getState().addResource(freelancerDraft('Bob'))
    render(<ResourceList />)
    const rows = screen.getAllByTestId('resource-row')
    expect(rows).toHaveLength(1)
    const row = requireValue(rows[0], 'resource row')
    expect(within(row).queryByText('Temp')).not.toBeInTheDocument()
    expect(within(row).queryByText('placeholder')).not.toBeInTheDocument()
  })

  it('shows a "placeholder" tag for a placeholder resource and its job title as its label', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'ProjectX', clientId: client.id, color: '#76a5e7' })
    )
    await useStore.getState().addResource({
      kind: 'placeholder',
      jobTitle: 'Senior Designer',
      employmentType: 'permanent' as const,
      engagement: 'studio' as const,
      workingHoursPerDay: 8,
      workingDays: WORKDAYS,
      halfDays: [],
      color: '#9c3ace',
      projectId: project.id,
    })
    render(<ResourceList />)
    const rows = screen.getAllByTestId('resource-row')
    expect(rows).toHaveLength(1)
    const row = requireValue(rows[0], 'resource row')
    expect(within(row).getByText('placeholder')).toBeInTheDocument()

    expect(within(row).getByText('Placeholder')).toBeInTheDocument()
    expect(within(row).getByText(/Senior Designer/)).toBeInTheDocument()

    expect(within(row).queryByText('Temp')).not.toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /favourites/i })).not.toBeInTheDocument()
  })

  it('does not show global first-resource getting-started guidance when only a visible later section has rows', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'ProjectX', clientId: client.id, color: '#76a5e7' })
    )
    await useStore.getState().addResource({
      kind: 'placeholder',
      jobTitle: 'Senior Designer',
      employmentType: 'permanent',
      engagement: 'studio' as const,
      workingHoursPerDay: 8,
      workingDays: WORKDAYS,
      halfDays: [],
      color: '#9c3ace',
      projectId: project.id,
    })

    render(<ResourceList />)

    expect(screen.getByText('Placeholder')).toBeInTheDocument()
    expect(screen.getByText(/No resources yet/i)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Add your first resource' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('Resources are the people you schedule work for.')
    ).not.toBeInTheDocument()
  })

  it('renders all three resource types together', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'ProjectX', clientId: client.id, color: '#76a5e7' })
    )

    await useStore.getState().addResource(personDraft('Alice'))
    await useStore.getState().addResource(freelancerDraft('Bob'))
    await useStore.getState().addResource({
      kind: 'placeholder',
      jobTitle: 'Senior Designer',
      employmentType: 'permanent' as const,
      engagement: 'studio' as const,
      workingHoursPerDay: 8,
      workingDays: WORKDAYS,
      halfDays: [],
      color: '#9c3ace',
      projectId: project.id,
    })

    render(<ResourceList />)

    const rows = screen.getAllByTestId('resource-row')
    expect(rows).toHaveLength(3)

    const aliceRow = requireValue(
      rows.find((r) => within(r).queryByText('Alice')),
      'Alice row'
    )
    expect(aliceRow).toBeDefined()
    expect(within(aliceRow).queryByText('placeholder')).not.toBeInTheDocument()
    expect(within(aliceRow).queryByText('Temp')).not.toBeInTheDocument()

    const bobRow = requireValue(
      rows.find((r) => within(r).queryByText('Bob')),
      'Bob row'
    )
    expect(bobRow).toBeDefined()
    expect(within(bobRow).queryByText('Temp')).not.toBeInTheDocument()
    expect(within(bobRow).queryByText('placeholder')).not.toBeInTheDocument()

    const slotRow = requireValue(
      rows.find((r) => within(r).queryByText(/Senior Designer/)),
      'placeholder row'
    )
    expect(slotRow).toBeDefined()
    expect(within(slotRow).getByText('placeholder')).toBeInTheDocument()
    expect(within(slotRow).getByText('Placeholder')).toBeInTheDocument()
    expect(within(slotRow).queryByText('Temp')).not.toBeInTheDocument()
  })
})

// Active resources and the server-shaped inactive set are read from separate fixture paths.
describe('ResourceList archive flow', () => {
  it('shows an Archive confirm dialog and cancelling keeps the resource visible', async () => {
    const user = userEvent.setup()
    await useStore.getState().addResource(personDraft('Alice'))
    render(<ResourceList />)

    expect(screen.getByText('Alice')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Archive Alice' }))

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Archive resource\?/i)
    expect(dialog).toHaveTextContent(/Alice/i)

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(useStore.getState().data.resources).toHaveLength(1)
    expect(requireValue(useStore.getState().data.resources[0], 'active resource')).toHaveProperty(
      'archivedAt',
      null
    )
    expect(screen.getByText('Alice')).toBeInTheDocument()
  })

  it('archives the correct resource when multiple exist', async () => {
    const user = userEvent.setup()
    await useStore.getState().addResource(personDraft('Alice'))
    const bobResource = await requireCreated(useStore.getState().addResource(personDraft('Bob')))
    render(<ResourceList />)

    const rows = screen.getAllByTestId('resource-row')
    const bobRow = requireValue(
      rows.find((r) => within(r).queryByText('Bob')),
      'Bob row'
    )
    await user.click(within(bobRow).getByRole('button', { name: 'Archive Bob' }))

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Bob/i)
    queuePlanningPatch(() => ({
      upserts: [
        { entity: 'resources', row: { ...bobResource, archivedAt: '2026-01-01T00:00:00.000Z' } },
      ],
      removed: [],
    }))
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }))

    const bob = requireValue(
      useStore.getState().data.resources.find((r) => r.name === 'Bob'),
      'Bob resource'
    )
    expect(bob.archivedAt).toBeTruthy()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getAllByTestId('resource-row')).toHaveLength(1)
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    expect(
      within(await screen.findByTestId('archived-resources-section')).getByText('Bob')
    ).toBeInTheDocument()
  })

  it('archives a placeholder resource', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'ProjectX', clientId: client.id, color: '#76a5e7' })
    )
    const placeholder = await requireCreated(
      useStore.getState().addResource({
        kind: 'placeholder',
        jobTitle: 'Senior Designer',
        employmentType: 'permanent' as const,
        engagement: 'studio' as const,
        workingHoursPerDay: 8,
        workingDays: WORKDAYS,
        halfDays: [],
        color: '#9c3ace',
        projectId: project.id,
      })
    )
    render(<ResourceList />)

    // Match the secondary job title label separately from the fixed Placeholder display name.
    expect(screen.getByText('Placeholder')).toBeInTheDocument()
    expect(screen.getByText(/Senior Designer/)).toBeInTheDocument()
    expect(screen.getByText('placeholder')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Archive Placeholder' }))
    const dialog = screen.getByRole('alertdialog')
    // The confirmation uses the same Placeholder display identity as the row so the target remains recognizable.
    expect(dialog).toHaveTextContent(/Archive "Placeholder"/i)
    queuePlanningPatch(() => ({
      upserts: [
        { entity: 'resources', row: { ...placeholder, archivedAt: '2026-01-01T00:00:00.000Z' } },
      ],
      removed: [],
    }))
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }))

    expect(useStore.getState().data.resources[0]?.archivedAt).toBeTruthy()
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    const archived = await screen.findByTestId('archived-resources-section')
    expect(
      within(archived).getByTestId('archived-row').querySelector('.font-medium')
    ).toHaveTextContent('Senior Designer')
    expect(screen.queryByText('placeholder')).not.toBeInTheDocument()
  })
})

describe('ResourceList archived grouping', () => {
  it('groups archived resources by kind and engagement, hides empty groups, and preserves placeholders', async () => {
    const studio = await requireCreated(useStore.getState().addResource(personDraft('Bruce Wayne')))
    const supplementary = await requireCreated(
      useStore
        .getState()
        .addResource({ ...personDraft('Barry Allen'), engagement: 'supplementary' })
    )
    const external = await requireCreated(
      useStore
        .getState()
        .addResource({ ...personDraft('Kord Industries'), kind: 'external', engagement: 'studio' })
    )
    const placeholder = await requireCreated(
      useStore.getState().addResource({
        kind: 'placeholder',
        jobTitle: 'Senior Designer',
        employmentType: 'permanent' as const,
        engagement: 'studio' as const,
        workingHoursPerDay: 8,
        workingDays: WORKDAYS,
        halfDays: [],
        color: '#9c3ace',
      })
    )
    const data = useStore.getState().data
    const archivedIds = new Set([studio.id, supplementary.id, external.id, placeholder.id])
    loadPlanningData({
      ...data,
      resources: data.resources.map((resource) =>
        archivedIds.has(resource.id)
          ? { ...resource, archivedAt: '2026-01-01T00:00:00.000Z' }
          : resource
      ),
    })

    render(<ResourceList />)

    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    const archived = await screen.findByTestId('archived-resources-section')
    const requests = await readFetchCalls(vi.mocked(fetch))
    expect(requests.filter((request) => request.path.includes('includeInactive=1'))).toEqual([])
    const archiveReads = requests.filter((request) =>
      request.path.includes(`/api/v1/companies/${DEFAULT_COMPANY_ID}/planning/archive`)
    )
    expect(archiveReads).not.toHaveLength(0)
    expect(archiveReads.map((request) => request.credentials)).toContain('include')
    const headings = within(archived)
      .getAllByRole('heading')
      .map((heading) => heading.textContent)
    expect(headings).toEqual([
      'Archived Studio (1)',
      'Archived Supplementary (1)',
      'Archived External (1)',
      'Archived placeholders (1)',
    ])
    expect(
      within(screen.getByTestId('archived-resources-studio-group')).getByText('Bruce Wayne')
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('archived-resources-supplementary-group')).getByText('Barry Allen')
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('archived-resources-external-group')).getByText('Kord Industries')
    ).toBeInTheDocument()
    const placeholders = screen.getByTestId('archived-resources-placeholders-group')
    expect(
      within(placeholders).getByTestId('archived-row').querySelector('.font-medium')
    ).toHaveTextContent('Senior Designer')
  })

  it('omits empty archived resource groups', async () => {
    const studio = await requireCreated(useStore.getState().addResource(personDraft('Bruce Wayne')))
    const data = useStore.getState().data
    loadPlanningData({
      ...data,
      resources: data.resources.map((resource) =>
        resource.id === studio.id
          ? { ...resource, archivedAt: '2026-01-01T00:00:00.000Z' }
          : resource
      ),
    })

    render(<ResourceList />)

    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    const archived = await screen.findByTestId('archived-resources-section')
    expect(
      within(archived).getByRole('heading', { name: 'Archived Studio (1)' })
    ).toBeInTheDocument()
    expect(
      within(archived).queryByRole('heading', { name: 'Archived Supplementary (0)' })
    ).not.toBeInTheDocument()
    expect(
      within(archived).queryByRole('heading', { name: 'Archived External (0)' })
    ).not.toBeInTheDocument()
    expect(
      within(archived).queryByRole('heading', { name: 'Archived placeholders (0)' })
    ).not.toBeInTheDocument()
  })
})

describe('ResourceList paging and search', () => {
  it('pages and searches people and placeholders as separate sections', async () => {
    const user = userEvent.setup()
    const twoDigits = (index: number) => String(index + 1).padStart(2, '0')
    loadPlanningData({
      ...useStore.getState().data,
      resources: [
        ...Array.from({ length: 30 }, (_, index) =>
          makeResource({
            id: `person-${twoDigits(index)}`,
            companyId: DEFAULT_COMPANY_ID,
            name: index === 29 ? 'Selina Kyle' : `Gotham officer ${twoDigits(index)}`,
          })
        ),
        ...Array.from({ length: 11 }, (_, index) =>
          makeResource({
            id: `placeholder-${twoDigits(index)}`,
            companyId: DEFAULT_COMPANY_ID,
            kind: 'placeholder',
            jobTitle: index === 10 ? 'Cartographer' : `Analyst ${twoDigits(index)}`,
          })
        ),
      ],
    })
    render(<ResourceList />)

    // One page of people and every placeholder; only the people need a footer.
    expect(screen.getAllByTestId('resource-row')).toHaveLength(36)
    expect(screen.getByTestId('list-pagination')).toHaveTextContent('Showing 1–25 of 30')

    await user.type(screen.getByRole('searchbox', { name: 'Search Placeholders' }), 'carto')
    expect(screen.getAllByTestId('resource-row')).toHaveLength(26)
    expect(screen.getByText(/Cartographer/)).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox', { name: 'Search Resources' }), 'kyle')
    expect(
      screen
        .getAllByTestId('resource-row')
        .map((row) => row.querySelector('.font-medium')?.textContent)
    ).toEqual(['Selina Kyle', 'Placeholder'])
    expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument()
  })
})
