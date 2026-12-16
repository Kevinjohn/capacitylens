import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, within } from '@testing-library/react'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { GettingStarted } from './GettingStarted'
import { resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { PermissionContext } from '@/auth/permissionContext'
import type { Role } from '@capacitylens/shared/domain/access'
import { permissionValue, masqueradeGrantFor } from '@/test/permissionGrants'
import { createRequestLog, readRequestTarget } from '@/test/fetchRequests'
import type { GettingStartedSteps } from '@/account/gettingStartedApi'

const NO_STEPS: GettingStartedSteps = {
  person: false,
  client: false,
  project: false,
  activity: false,
  scheduled: false,
}

function setPlanningGettingStarted(
  dismissed: boolean,
  steps: Partial<GettingStartedSteps> = {}
): void {
  useStore.setState((state) => ({
    planning: {
      ...state.planning,
      gettingStarted: { dismissed, steps: { ...NO_STEPS, ...steps } },
    },
  }))
}

const tourMock = vi.hoisted(() => ({ startTour: vi.fn<() => Promise<void>>() }))
vi.mock('@/lib/tour', () => ({ startTour: tourMock.startTour }))

beforeEach(async () => {
  await resetStoreWithCompany()
  setPlanningGettingStarted(false)
  useStore.getState().setMasquerade({ kind: 'inactive' })
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 204 }))
  )
  tourMock.startTour.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderChecklist(role: Role | null, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PermissionContext.Provider
        value={permissionValue(role, role ? 'resolved' : 'not-applicable')}
      >
        <GettingStarted />
      </PermissionContext.Provider>
    </MemoryRouter>
  )
}

describe('Getting started', () => {
  it('renders grouped milestones in one compact panel with clear tour action', () => {
    renderChecklist('owner')
    const panel = screen.getByTestId('getting-started-progress')
    const checklist = within(panel).getByRole('region', { name: 'Getting started' })
    expect(checklist).toHaveAttribute('data-testid', 'getting-started')
    expect(within(checklist).getByRole('heading', { name: 'Make a first booking' })).toBeVisible()
    expect(within(checklist).getByRole('heading', { name: 'Optional client work' })).toBeVisible()
    expect(
      within(checklist).getByRole('button', { name: 'Explore with example data' })
    ).toBeVisible()
    expect(checklist.closest('[data-slot="card"]')).toBeNull()
    expect(within(checklist).getByTestId('getting-started-tour')).toHaveAttribute(
      'data-variant',
      'outline'
    )
    expect(screen.getAllByRole('button', { name: 'Hide checklist' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Dismiss' })).toHaveLength(1)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows first-booking steps and separates optional client work', () => {
    renderChecklist('owner')
    expect(screen.getByTestId('getting-started')).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')
    expect(screen.getByRole('link', { name: 'Add someone to the schedule' })).toHaveAttribute(
      'href',
      '/resources'
    )
    expect(screen.getByRole('link', { name: 'Add a client' })).toHaveAttribute('href', '/clients')
    expect(screen.getByRole('link', { name: 'Add a project to the client' })).toHaveAttribute(
      'href',
      '/projects'
    )
    expect(screen.getByRole('link', { name: 'Add an Activity' })).toHaveAttribute(
      'href',
      '/activities'
    )
    expect(screen.getByRole('link', { name: 'Schedule the first piece of work' })).toHaveAttribute(
      'href',
      '/'
    )
    expect(screen.getByText('Optional client work')).toBeVisible()
  })

  it('offers eligible admins example data with a clear editable-record warning before adding', async () => {
    useStore.setState((state) => ({
      planning: { ...state.planning, exampleDataAvailable: true },
    }))
    const user = userEvent.setup()
    renderChecklist('admin')
    expect(screen.getByTestId('getting-started')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Explore with example data' }))
    const warning = screen.getByRole('alertdialog', { name: 'Add example data?' })
    expect(warning).toHaveTextContent('ordinary editable company records')
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([input, init]) => readRequestTarget(input, init).method === 'POST')
    ).toBe(false)
    await user.click(within(warning).getByRole('button', { name: 'Add example data' }))
    await vi.waitFor(() =>
      expect(
        vi
          .mocked(fetch)
          .mock.calls.some(([input, init]) =>
            readRequestTarget(input, init).path.includes('/example-data')
          )
      ).toBe(true)
    )
  })

  it('opens from another page and lets an editor hide the card', async () => {
    const user = userEvent.setup()
    renderChecklist('editor', '/settings')
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    expect(screen.queryByTestId('getting-started')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show checklist' }))
    expect(screen.getByTestId('getting-started')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Hide checklist', expanded: true }))
    expect(screen.queryByTestId('getting-started')).not.toBeInTheDocument()
    expect(screen.queryByTestId('getting-started-dismiss')).not.toBeInTheDocument()
  })

  it('requires confirmation before an owner dismisses incomplete setup', async () => {
    const user = userEvent.setup()
    renderChecklist('owner')
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    await user.click(screen.getByTestId('getting-started-dismiss'))
    expect(screen.getByText('Hide this checklist for everyone?')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    await user.click(screen.getByTestId('getting-started-dismiss'))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
  })

  it.each([
    [
      409,
      'E_MASQUERADE_CONTEXT_CHANGED',
      'This page is out of date because View as member started or ended. Refresh the page and try again.',
    ],
    [
      428,
      'E_MASQUERADE_CONTEXT_REQUIRED',
      'This page is out of date. Refresh the page and try again.',
    ],
  ])(
    'tells the person to refresh when a %s refuses the dismissal',
    async (status, code, message) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      vi.mocked(fetch).mockResolvedValueOnce(
        Response.json({ errors: [{ code, message: code }] }, { status })
      )
      const user = userEvent.setup()
      renderChecklist('owner')
      await user.click(screen.getByTestId('getting-started-dismiss'))
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Yes' }))
      await vi.waitFor(() => expect(useStore.getState().notice).toEqual({ message, tone: 'error' }))
      expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    }
  )

  it.each([200, 503])(
    'keeps dismissal confirmation pending until a %s response',
    async (status) => {
      let finishSave!: (response: Response) => void
      const pendingSave = new Promise<Response>((resolve) => {
        finishSave = resolve
      })
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(fetch).mockReturnValueOnce(pendingSave)
      const user = userEvent.setup()
      renderChecklist('owner')
      await user.click(screen.getByTestId('getting-started-dismiss'))
      const confirmation = screen.getByRole('alertdialog')
      await user.click(within(confirmation).getByRole('button', { name: 'Yes' }))
      expect(confirmation).toBeVisible()
      expect(within(confirmation).getByRole('button', { name: 'Yes' })).toBeDisabled()
      expect(within(confirmation).getByRole('button', { name: 'No' })).toBeDisabled()
      await act(async () => finishSave(new Response(null, { status })))
      await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      if (status === 200) {
        expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
      } else {
        expect(screen.getByTestId('getting-started-progress')).toBeVisible()
        expect(useStore.getState().notice?.tone).toBe('error')
      }
    }
  )

  it('renders nothing once planningCache reports all five steps done', () => {
    setPlanningGettingStarted(false, {
      person: true,
      client: true,
      project: true,
      activity: true,
      scheduled: true,
    })
    renderChecklist('owner')
    expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
    expect(screen.queryByTestId('getting-started')).not.toBeInTheDocument()
    expect(useStore.getState().notice).toBeNull()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('renders nothing before planningCache delivers gettingStarted', () => {
    useStore.setState((state) => ({
      planning: { ...state.planning, gettingStarted: null },
    }))
    renderChecklist('owner')
    expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('updates milestones from planningCache without issuing extra fetches', () => {
    setPlanningGettingStarted(false, { person: true })
    renderChecklist('owner')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    act(() => setPlanningGettingStarted(false, { person: true, activity: true, client: true }))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('announces a first booking completed during this visit, but skips the notice for existing bookings', () => {
    renderChecklist('owner')
    expect(screen.getByTestId('getting-started')).toBeVisible()
    act(() => setPlanningGettingStarted(false, { person: true, activity: true, scheduled: true }))
    expect(useStore.getState().notice).toEqual({
      message: 'Your first booking is on the Schedule.',
      tone: 'info',
    })
    expect(screen.queryByTestId('getting-started')).not.toBeInTheDocument()
  })

  it('renders nothing when planningCache reports the company dismissed', () => {
    setPlanningGettingStarted(true)
    renderChecklist('owner')
    expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('hides getting-started guidance while masquerade is active and restores it when inactive', () => {
    const state = {
      companyId: 'a-studio',
      targetUserId: 'u-editor',
      targetName: 'Clark Kent',
      effectiveRole: 'editor' as const,
      ...masqueradeGrantFor('editor'),
      startedAt: '2026-10-19T10:00:00.000Z',
      expiresAt: '2999-10-19T10:15:00.000Z',
      token: 'test-projection',
    }
    useStore.getState().setMasquerade({ kind: 'active', state })

    renderChecklist('editor', '/resources')
    expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
    expect(useStore.getState().notice).toBeNull()

    act(() => useStore.getState().setMasquerade({ kind: 'inactive' }))
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    expect(screen.queryByTestId('getting-started-dismiss')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('excludes viewers', () => {
    renderChecklist('viewer')
    expect(screen.queryByTestId('getting-started-progress')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('ignores the legacy device flag and keeps guidance after a failed server save', async () => {
    localStorage.setItem('capacitylens/gettingStartedDismissed', 'on')
    const requests = createRequestLog()
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      requests.record(input, init)
      return new Response(null, { status: 503 })
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    renderChecklist('owner')
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    await user.click(screen.getByTestId('getting-started-dismiss'))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    expect(useStore.getState().notice?.tone).toBe('error')
    const sent = await requests.read()
    expect(
      sent.some(
        ({ path, method, body }) =>
          /^\/api\/v1\/companies\/[^/]+\/getting-started$/.test(path) &&
          method === 'PUT' &&
          body === JSON.stringify({ dismissed: true })
      )
    ).toBe(true)
    expect(console.error).toHaveBeenCalledWith('GettingStarted: dismissal could not be saved')
  })

  it('does not fetch getting-started state on route navigation', async () => {
    const user = userEvent.setup()
    renderChecklist('owner')
    expect(screen.getByTestId('getting-started-progress')).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Add a client' }))
    expect(fetch).not.toHaveBeenCalled()
  })
})
