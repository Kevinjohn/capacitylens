import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { archiveRecovery } from '@capacitylens/shared/domain/lifecycle'
import { AuthContext } from '@/auth/authContext'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { requireCreated } from '@/test/requireCreated'
import { afterEach, describe, it, expect, beforeEach, expectTypeOf, vi } from 'vitest'
import {
  act,
  fireEvent,
  render as renderTestingLibrary,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { ActivityList } from './ActivityList'
import { useStore } from '@/store/useStore'
import {
  loadPlanningData,
  DEFAULT_COMPANY_ID,
  makeActivity,
  makeAppData,
  makeClient,
  makeProject,
  resetStoreWithCompany,
  requireValue,
} from '@/test/fixtures'
import { MemoryRouter } from 'react-router'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { archiveForTest } from '@/test/fixtures'
import { queuePlanningPatch } from '@/test/planning/queuePlanningPatch'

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
  it('uses omission for an absent activity selection', async () => {
    expectTypeOf<ComponentProps<typeof ActivityList>>().toEqualTypeOf<{
      selectedActivityId?: string
    }>()

    await useStore.getState().addActivity({ name: 'Unselected planning', kind: 'internal' })

    render(<ActivityList />)

    expect(screen.getByTestId('activity-row')).not.toHaveAttribute('aria-current')
  })

  it('orders activity kinds from internal through project-specific while keeping the project default', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)

    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual(['Internal activities', 'All-projects activities', 'Project-specific activities'])

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })

    expect(
      within(dialog)
        .getAllByRole('radio')
        .map((radio) => radio.textContent)
    ).toEqual(['Internal', 'All projects', 'Project-specific'])
    expect(within(dialog).getByRole('radio', { name: 'Project-specific' })).toBeChecked()
    expect(within(dialog).getByLabelText('Project')).toBeInTheDocument()
  })

  it('keeps the selected group on cancel and reveals the saved activity kind', async () => {
    const user = userEvent.setup()
    render(<ActivityList />, '/activities#activities-internal')

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })
    expect(within(dialog).getByRole('radio', { name: 'Internal' })).toBeChecked()
    expect(within(dialog).queryByLabelText('Project')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Internal activities' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(screen.getByRole('tab', { name: 'Project-specific activities' })).toHaveAttribute(
      'aria-selected',
      'false'
    )

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Internal activities' })).toHaveAttribute(
      'aria-selected',
      'true'
    )

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const reopened = screen.getByRole('dialog', { name: 'Add activity' })
    await user.type(within(reopened).getByLabelText('Name'), 'Internal guide')
    await user.click(within(reopened).getByRole('radio', { name: 'All projects' }))
    await user.click(within(reopened).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'All-projects activities' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
    expect(
      within(screen.getByTestId('cross-project-activities')).getByTestId('activity-row')
    ).toHaveTextContent('Internal guide')
  })

  it('focuses the activity selected by a command-palette deep link', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    const selected = await requireCreated(
      useStore.getState().addActivity({
        name: 'Selected kickoff',
        kind: 'project',
        projectId: project.id,
      })
    )
    await useStore
      .getState()
      .addActivity({ name: 'Other work', kind: 'project', projectId: project.id })

    render(<ActivityList selectedActivityId={selected.id} />)

    const row = screen.getByText('Selected kickoff').closest('[data-testid="activity-row"]')
    expect(row).toHaveAttribute('aria-current', 'location')
    expect(row).toHaveFocus()
    expect(
      screen.getByText('Other work').closest('[data-testid="activity-row"]')
    ).not.toHaveAttribute('aria-current')
  })

  it('saves an internal activity under the Internal activities section', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })

    await user.type(within(dialog).getByLabelText('Name'), 'Internal sync')

    await user.click(within(dialog).getByRole('radio', { name: 'Internal' }))
    expect(within(dialog).queryByLabelText('Project')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useStore.getState().data.activities).toHaveLength(1)
    expect(useStore.getState().data.activities[0]?.kind).toBe('internal')
    expect(requireValue(useStore.getState().data.activities[0], 'created activity')).toHaveProperty(
      'projectId',
      null
    )

    expect(screen.getByRole('heading', { name: 'Internal activities' })).toBeInTheDocument()
    const row = within(screen.getByTestId('internal-activities')).getByTestId('activity-row')
    expect(row).toHaveTextContent('Internal sync')
    expect(screen.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true')
  })

  it('saves an all-projects activity under the All-projects activities section', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })

    await user.type(within(dialog).getByLabelText('Name'), 'Design')
    await user.click(within(dialog).getByRole('radio', { name: 'All projects' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useStore.getState().data.activities[0]?.kind).toBe('allProjects')
    expect(screen.getByRole('heading', { name: 'All-projects activities' })).toBeInTheDocument()
    const row = within(screen.getByTestId('cross-project-activities')).getByTestId('activity-row')
    expect(row).toHaveTextContent('Design')
  })

  it('does not show global first-activity getting-started guidance when only a later section has rows', async () => {
    await useStore.getState().addActivity({ name: 'Design system', kind: 'allProjects' })

    render(<ActivityList />)

    expect(screen.getByText('Design system')).toBeInTheDocument()
    expect(screen.getByText('No internal activities yet.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Add your first activity' })
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Activities are the work you allocate/)).not.toBeInTheDocument()
  })

  it('explains the purpose of every empty activity category', () => {
    render(<ActivityList />)

    expect(
      screen.getByText('These activities cover internal work that is not assigned to a project.')
    ).toBeInTheDocument()
    expect(screen.getByText('These activities can be used on any project.')).toBeInTheDocument()
    expect(
      screen.getByText('These activities can only be used on the project they are assigned to.')
    ).toBeInTheDocument()
  })

  it('gives repeated row action controls distinct contextual names', async () => {
    await useStore.getState().addActivity({ name: 'Planning', kind: 'internal' })
    await useStore.getState().addActivity({ name: 'Operations', kind: 'internal' })

    render(<ActivityList />)

    expect(screen.getByRole('button', { name: 'Edit Planning' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Operations' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Archive Planning' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Archive Operations' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('adds a project-specific activity under one client and project heading', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    render(<ActivityList />)

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })

    await user.type(within(dialog).getByLabelText('Name'), 'My Activity')
    fireEvent.keyDown(within(dialog).getByLabelText('Project'), { key: 'ArrowDown' })
    await userEvent.click(screen.getByRole('option', { name: 'Ferris / Lightning' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useStore.getState().data.activities[0]?.kind).toBe('project')
    expect(useStore.getState().data.activities[0]?.projectId).toBe(project.id)

    const row = within(screen.getByTestId('project-specific-activities')).getByTestId(
      'activity-row'
    )
    expect(row).toHaveTextContent('My Activity')
    expect(row).not.toHaveTextContent('Ferris')
    expect(row).not.toHaveTextContent('Lightning')
    expect(screen.getByRole('heading', { name: 'Ferris', level: 3 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lightning', level: 4 })).toBeInTheDocument()
  })

  it('groups and sorts project activities by client, project, then activity', async () => {
    const zuluClient = await requireCreated(
      useStore.getState().addClient({ name: 'Zulu Client', color: '#2d75da' })
    )
    const alphaClient = await requireCreated(
      useStore.getState().addClient({ name: 'Alpha Client', color: '#76a5e7' })
    )
    const zuluProject = await requireCreated(
      useStore
        .getState()
        .addProject({ name: 'Zulu Project', clientId: alphaClient.id, color: '#da2d92' })
    )
    const alphaProject = await requireCreated(
      useStore
        .getState()
        .addProject({ name: 'Alpha Project', clientId: alphaClient.id, color: '#5c34d4' })
    )
    const otherProject = await requireCreated(
      useStore
        .getState()
        .addProject({ name: 'Other Project', clientId: zuluClient.id, color: '#9c3ace' })
    )
    await useStore
      .getState()
      .addActivity({ name: 'Zulu task', kind: 'project', projectId: alphaProject.id })
    await useStore
      .getState()
      .addActivity({ name: 'Alpha task', kind: 'project', projectId: alphaProject.id })
    await useStore
      .getState()
      .addActivity({ name: 'Other project task', kind: 'project', projectId: zuluProject.id })
    await useStore
      .getState()
      .addActivity({ name: 'Other client task', kind: 'project', projectId: otherProject.id })

    render(<ActivityList />)

    const section = within(screen.getByTestId('project-specific-activities'))
    expect(
      section.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent)
    ).toEqual(['Alpha Client', 'Zulu Client'])
    expect(
      section.getAllByRole('heading', { level: 4 }).map(({ textContent }) => textContent)
    ).toEqual(['Alpha Project', 'Zulu Project', 'Other Project'])
    expect(section.getAllByTestId('activity-row').map(({ textContent }) => textContent)).toEqual([
      'Alpha task',
      'Zulu task',
      'Other project task',
      'Other client task',
    ])
    expect(section.getAllByText('Alpha Client', { exact: true })).toHaveLength(1)
    expect(section.getAllByText('Alpha Project', { exact: true })).toHaveLength(1)
  })

  it('rejects a project-specific activity with no project chosen', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    await useStore
      .getState()
      .addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    render(<ActivityList />)

    await user.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Add activity' })

    await user.type(within(dialog).getByLabelText('Name'), 'Orphan')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('dialog', { name: 'Add activity' })).toBeInTheDocument()
    expect(
      within(dialog).getByText('A project-specific activity must be assigned to a project.')
    ).toBeInTheDocument()
    expect(useStore.getState().data.activities).toHaveLength(0)
  })

  it('hides an activity under an archived project', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    await useStore
      .getState()
      .addActivity({ name: 'My Activity', kind: 'project', projectId: project.id })
    loadPlanningData({
      ...useStore.getState().data,
      projects: useStore
        .getState()
        .data.projects.map((row) =>
          row.id === project.id ? { ...row, archivedAt: '2026-01-01T00:00:00.000Z' } : row
        ),
    })

    render(<ActivityList />)

    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    expect(
      within(await screen.findByTestId('archived-activities-section')).getByText('My Activity')
    ).toBeInTheDocument()
    expect(screen.getByText('Hidden because Project Lightning is archived.')).toBeInTheDocument()
    expect(screen.queryByTestId('project-specific-activities')).not.toBeInTheDocument()
  })

  it('hides an activity whose project belongs to an archived client', async () => {
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    await useStore
      .getState()
      .addActivity({ name: 'My Activity', kind: 'project', projectId: project.id })
    loadPlanningData({
      ...useStore.getState().data,
      clients: useStore
        .getState()
        .data.clients.map((row) =>
          row.id === client.id ? { ...row, archivedAt: '2026-01-01T00:00:00.000Z' } : row
        ),
    })

    render(<ActivityList />)

    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    expect(
      within(await screen.findByTestId('archived-activities-section')).getByText('My Activity')
    ).toBeInTheDocument()
    expect(screen.getByText('Hidden because Client Ferris is archived.')).toBeInTheDocument()
  })

  // An unresolved project ID remains visible as unavailable planning data.
  const createOrphanActivity = () => {
    loadPlanningData(
      makeAppData({
        activities: [
          {
            ...NULLABLE_FIELDS.activities,
            id: 'act-orphan',
            companyId: DEFAULT_COMPANY_ID,
            createdAt: 't',
            updatedAt: 't',
            name: 'Orphan Activity',
            kind: 'project',
            projectId: 'nonexistent-project',
          },
        ],
      })
    )
    useStore.getState().setActiveCompany(DEFAULT_COMPANY_ID)
  }

  it('retains an activity whose project resolves nowhere', () => {
    createOrphanActivity()

    render(<ActivityList />)

    expect(screen.getByText('Orphan Activity')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Unavailable client', level: 3 })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Unavailable project', level: 4 })
    ).toBeInTheDocument()
  })

  it('confirms before archiving and shows the activity in its archive section', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    const activity = await requireCreated(
      useStore
        .getState()
        .addActivity({ name: 'My Activity', kind: 'project', projectId: project.id })
    )
    render(<ActivityList />)

    expect(screen.getByTestId('activity-row')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Archive My Activity' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Archive activity\?/i)

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(useStore.getState().data.activities).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Archive My Activity' }))
    queuePlanningPatch(() => ({
      upserts: [
        { entity: 'activities', row: { ...activity, archivedAt: '2026-01-01T00:00:00.000Z' } },
      ],
      removed: [],
    }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Archive' })
    )

    expect(useStore.getState().data.activities).toHaveLength(1)
    expect(useStore.getState().data.activities[0]?.archivedAt).toBeTruthy()
    expect(screen.queryByTestId('activity-row')).not.toBeInTheDocument()
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Archived' }))
    expect(
      within(await screen.findByTestId('archived-activities-section')).getByText('My Activity')
    ).toBeInTheDocument()
  })

  it('reports the allocations the server says the archive hid, not a count in the dialog', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    const activity = await requireCreated(
      useStore
        .getState()
        .addActivity({ name: 'My Activity', kind: 'project', projectId: project.id })
    )
    const resource = await requireCreated(
      useStore.getState().addResource({
        kind: 'person',
        name: 'Barbara Gordon',
        jobTitle: 'Designer',
        employmentType: 'permanent',
        engagement: 'studio',
        workingHoursPerDay: 8,
        workingDays: [1, 2, 3, 4, 5],
        halfDays: [],
        color: '#da2d92',
      })
    )
    await useStore.getState().addAllocation({
      resourceId: resource.id,
      activityId: activity.id,
      startDate: '2026-06-01',
      endDate: '2026-06-05',
      hoursPerDay: 8,
      status: 'confirmed',
    })
    await useStore.getState().addAllocation({
      resourceId: resource.id,
      activityId: activity.id,
      startDate: '2026-06-08',
      endDate: '2026-06-12',
      hoursPerDay: 8,
      status: 'confirmed',
    })
    const originalSend = useStore.getState().sendPlanningIntent
    useStore.setState({
      sendPlanningIntent: async (intentRequest) => {
        void intentRequest
        return {
          status: 'committed',
          mutationId: 'm-archive',
          revision: 1,
          restoration: { consumedGroupId: null, replacementGroupId: null },
          changes: { upserts: [], removed: [] },
          archived: { projects: 0, phases: 0, activities: 0, allocations: 2, timeOff: 0 },
        }
      },
    })
    try {
      render(<ActivityList />)

      await user.click(screen.getByRole('button', { name: 'Archive My Activity' }))
      const dialog = screen.getByRole('alertdialog')
      expect(dialog).not.toHaveTextContent('also hid')

      await user.click(within(dialog).getByRole('button', { name: 'Archive' }))

      await vi.waitFor(() =>
        expect(useStore.getState().notice).toMatchObject({
          message:
            'Archiving the activity also hid 2 allocations from the schedule; restore it to bring them back.',
          tone: 'info',
        })
      )
    } finally {
      useStore.setState({ sendPlanningIntent: originalSend })
    }
  })

  it('shows the base archive message instead of throwing when the row is archived while the dialog is open', async () => {
    const user = userEvent.setup()
    const activity = await requireCreated(
      useStore.getState().addActivity({ name: 'My Activity', kind: 'internal' })
    )
    render(<ActivityList />)

    await user.click(screen.getByRole('button', { name: 'Archive My Activity' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/Archive activity\?/i)

    // A record can become inactive while its archive dialog is open. Rendering the confirmation must then show the base message rather than throw an already-inactive error.
    queuePlanningPatch(() => ({
      upserts: [
        { entity: 'activities', row: { ...activity, archivedAt: '2026-01-01T00:00:00.000Z' } },
      ],
      removed: [],
    }))
    await act(async () => archiveForTest('activities', activity.id))

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      'Archive "My Activity"? This hides it from scheduling while keeping its history.'
    )
  })

  it('surfaces an archive integrity failure without removing the activity', async () => {
    const user = userEvent.setup()
    const activity = await requireCreated(
      useStore.getState().addActivity({ name: 'Internal sync', kind: 'internal' })
    )
    const originalSend = useStore.getState().sendPlanningIntent
    useStore.setState({
      sendPlanningIntent: async () => {
        throw new Error('Stored activity is inconsistent.')
      },
    })
    try {
      render(<ActivityList />)
      await user.click(
        within(screen.getByTestId('activity-row')).getByRole('button', {
          name: 'Archive Internal sync',
        })
      )
      const dialog = screen.getByRole('alertdialog')

      await user.click(within(dialog).getByRole('button', { name: 'Archive' }))

      expect(useStore.getState().data.activities).toContainEqual(activity)
      await vi.waitFor(() =>
        expect(useStore.getState().notice).toMatchObject({
          message: 'Stored activity is inconsistent.',
          tone: 'error',
        })
      )
    } finally {
      useStore.setState({ sendPlanningIntent: originalSend })
    }
  })

  it('keeps the edit form open when its activity vanished during editing', async () => {
    const user = userEvent.setup()
    const client = await requireCreated(
      useStore.getState().addClient({ name: 'Ferris', color: '#2d75da' })
    )
    const project = await requireCreated(
      useStore.getState().addProject({ name: 'Lightning', clientId: client.id, color: '#76a5e7' })
    )
    const activity = await requireCreated(
      useStore.getState().addActivity({ name: 'A1', kind: 'project', projectId: project.id })
    )
    render(<ActivityList />)

    await user.click(
      within(screen.getByTestId('activity-row')).getByRole('button', { name: 'Edit A1' })
    )
    const dialog = screen.getByRole('dialog', { name: 'Edit activity' })
    act(() => {
      const data = useStore.getState().data
      loadPlanningData({
        ...data,
        activities: data.activities.filter((row) => row.id !== activity.id),
      })
    })
    await user.clear(within(dialog).getByLabelText('Name'))
    await user.type(within(dialog).getByLabelText('Name'), 'Renamed')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('dialog', { name: 'Edit activity' })).toBeInTheDocument()
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/changed while you were editing/i)
    expect(useStore.getState().data.activities).toHaveLength(0)
  })
})

it('clears the old phase when moving an activity to another project', async () => {
  const user = userEvent.setup()
  const client = await requireCreated(
    useStore.getState().addClient({ name: 'Wayne Enterprises', color: '#2d75da' })
  )
  const project = await requireCreated(
    useStore.getState().addProject({ name: 'Watchtower', clientId: client.id, color: '#2d75da' })
  )
  const next = await requireCreated(
    useStore.getState().addProject({ name: 'Batmobile', clientId: client.id, color: '#2d75da' })
  )
  const phase = await requireCreated(
    useStore.getState().addPhase({ name: 'Discovery', projectId: project.id })
  )
  const activity = await requireCreated(
    useStore
      .getState()
      .addActivity({ name: 'Design', kind: 'project', projectId: project.id, phaseId: phase.id })
  )
  render(<ActivityList />)
  await user.click(screen.getByRole('button', { name: 'Edit Design' }))
  const dialog = screen.getByRole('dialog', { name: 'Edit activity' })
  fireEvent.keyDown(within(dialog).getByLabelText('Project'), { key: 'ArrowDown' })
  await userEvent.click(screen.getByRole('option', { name: 'Wayne Enterprises / Batmobile' }))
  await user.click(within(dialog).getByRole('button', { name: 'Save' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(useStore.getState().data.activities.find((row) => row.id === activity.id)).toMatchObject({
    projectId: next.id,
    phaseId: null,
  })
})

describe('ActivityList paging and search', () => {
  const twoDigits = (index: number) => String(index + 1).padStart(2, '0')
  const rowNames = (container: HTMLElement) =>
    within(container)
      .getAllByTestId('activity-row')
      .map((row) => row.textContent)

  beforeEach(() => {
    loadPlanningData({
      ...useStore.getState().data,
      clients: [
        makeClient({ id: 'wayne', companyId: DEFAULT_COMPANY_ID, name: 'Wayne Enterprises' }),
      ],
      projects: [
        makeProject({
          id: 'watchtower',
          companyId: DEFAULT_COMPANY_ID,
          clientId: 'wayne',
          name: 'Watchtower',
        }),
        makeProject({
          id: 'batcave',
          companyId: DEFAULT_COMPANY_ID,
          clientId: 'wayne',
          name: 'Batcave',
        }),
      ],
      activities: [
        ...Array.from({ length: 30 }, (_, index) =>
          makeActivity({
            id: `patrol-${twoDigits(index)}`,
            companyId: DEFAULT_COMPANY_ID,
            name: `Patrol ${twoDigits(index)}`,
            kind: 'internal',
          })
        ),
        makeActivity({
          id: 'briefing',
          companyId: DEFAULT_COMPANY_ID,
          name: 'Briefing',
          kind: 'allProjects',
        }),
        ...Array.from({ length: 10 }, (_, index) =>
          makeActivity({
            id: `cave-${twoDigits(index)}`,
            companyId: DEFAULT_COMPANY_ID,
            name: `Cave survey ${twoDigits(index)}`,
            projectId: 'batcave',
          })
        ),
        ...Array.from({ length: 20 }, (_, index) =>
          makeActivity({
            id: `tower-${twoDigits(index)}`,
            companyId: DEFAULT_COMPANY_ID,
            name: `Tower watch ${twoDigits(index)}`,
            projectId: 'watchtower',
          })
        ),
      ],
    })
  })

  it('pages and searches each section on its own', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)

    const internal = screen.getByTestId('internal-activities')
    expect(rowNames(internal)).toHaveLength(25)
    expect(rowNames(screen.getByTestId('cross-project-activities'))).toEqual(['Briefing'])
    expect(
      screen.queryByRole('navigation', { name: 'All-projects activities pages' })
    ).not.toBeInTheDocument()

    const pages = screen.getByRole('navigation', { name: 'Internal activities pages' })
    await user.click(within(pages).getByRole('button', { name: 'Page 2' }))
    expect(rowNames(screen.getByTestId('internal-activities'))).toEqual([
      'Patrol 26',
      'Patrol 27',
      'Patrol 28',
      'Patrol 29',
      'Patrol 30',
    ])
    expect(rowNames(screen.getByTestId('project-specific-activities'))).toHaveLength(25)

    await user.type(screen.getByRole('searchbox', { name: 'Search Internal activities' }), '07')
    expect(rowNames(screen.getByTestId('internal-activities'))).toEqual(['Patrol 07'])
    expect(rowNames(screen.getByTestId('project-specific-activities'))).toHaveLength(25)
  })

  it('keeps the search and page for each group while switching sections', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)
    const tabs = within(screen.getByRole('tablist', { name: 'Activity sections' }))
    const pages = screen.getByRole('navigation', { name: 'Internal activities pages' })
    await user.click(within(pages).getByRole('button', { name: 'Page 2' }))
    const projectTab = tabs.getByRole('tab', { name: 'Project-specific activities' })
    await user.click(projectTab)
    expect(projectTab).toHaveAttribute('aria-selected', 'true')
    expect(projectTab).toHaveFocus()
    expect(screen.getByTestId('internal-activities')).not.toBeVisible()
    const search = screen.getByRole('searchbox', { name: 'Search Project-specific activities' })
    await user.type(search, 'Watchtower')
    const internalTab = tabs.getByRole('tab', { name: 'Internal activities' })
    await user.click(internalTab)
    expect(internalTab).toHaveAttribute('aria-selected', 'true')
    expect(internalTab).toHaveFocus()
    expect(search).not.toBeVisible()
    expect(rowNames(screen.getByTestId('internal-activities'))[0]).toBe('Patrol 26')
    await user.click(tabs.getByRole('tab', { name: 'All' }))
    expect(
      screen.getByRole('searchbox', { name: 'Search Project-specific activities' })
    ).toHaveValue('Watchtower')
    expect(rowNames(screen.getByTestId('internal-activities'))[0]).toBe('Patrol 26')
  })

  it('slices one large client at the activity level and keeps its headings on every page', async () => {
    const user = userEvent.setup()
    render(<ActivityList />)

    const groups = () => {
      const section = screen.getByTestId('project-specific-activities')
      return {
        clients: within(section)
          .getAllByRole('heading', { level: 3 })
          .map((heading) => heading.textContent),
        projects: within(section)
          .getAllByRole('heading', { level: 4 })
          .map((heading) => heading.textContent),
        rows: rowNames(section).length,
      }
    }
    expect(groups()).toEqual({
      clients: ['Wayne Enterprises'],
      projects: ['Batcave', 'Watchtower'],
      rows: 25,
    })
    const pages = screen.getByRole('navigation', { name: 'Project-specific activities pages' })
    await user.click(within(pages).getByRole('button', { name: 'Next' }))
    expect(groups()).toEqual({ clients: ['Wayne Enterprises'], projects: ['Watchtower'], rows: 5 })

    await user.type(
      screen.getByRole('searchbox', { name: 'Search Project-specific activities' }),
      'batcave'
    )
    expect(groups()).toEqual({ clients: ['Wayne Enterprises'], projects: ['Batcave'], rows: 10 })
  })

  it('shows the page holding the selected activity and clears a search that hides it', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<ActivityList selectedActivityId="patrol-28" />)

    const selected = screen.getByText('Patrol 28').closest('[data-testid="activity-row"]')
    expect(selected).toHaveAttribute('aria-current', 'location')
    expect(selected).toHaveFocus()
    const pages = screen.getByRole('navigation', { name: 'Internal activities pages' })
    expect(within(pages).getByRole('button', { name: 'Page 2' })).toHaveAttribute(
      'aria-current',
      'page'
    )

    await user.type(screen.getByRole('searchbox', { name: 'Search Internal activities' }), '28')
    rerender(<ActivityList selectedActivityId="patrol-03" />)

    expect(screen.getByRole('searchbox', { name: 'Search Internal activities' })).toHaveValue('')
    const next = screen.getByText('Patrol 03').closest('[data-testid="activity-row"]')
    expect(next).toHaveAttribute('aria-current', 'location')
    expect(next).toHaveFocus()
  })
})
