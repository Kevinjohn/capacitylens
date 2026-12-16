import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { MemoryRouter } from 'react-router'
import { GettingStarted } from './GettingStarted'
import { resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { PermissionContext } from '@/auth/permissionContext'
import type { Role } from '@capacitylens/shared/domain/access'
import { permissionValue } from '@/test/permissionGrants'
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

describe('GettingStarted', () => {
  it('renders grouped milestones and tour action for owners', async () => {
    renderChecklist('owner')
    const panel = await screen.findByTestId('getting-started-progress')
    const checklist = within(panel).getByRole('region', { name: 'Getting started' })
    expect(within(checklist).getByRole('heading', { name: 'Make a first booking' })).toBeVisible()
    expect(within(checklist).getByRole('heading', { name: 'Optional client work' })).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')
    expect(screen.getByRole('link', { name: 'Add someone to the schedule' })).toHaveAttribute(
      'href',
      '/resources'
    )
  })

  it('hides the checklist for read-only viewers', () => {
    renderChecklist('viewer')
    expect(screen.queryByTestId('getting-started')).not.toBeInTheDocument()
  })
})
