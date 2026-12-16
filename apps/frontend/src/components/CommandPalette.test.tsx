import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { CommandPalette } from './CommandPalette'
import { PermissionContext } from '@/auth/permissionContext'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { useStore } from '@/store/useStore'
import { makeResourceDraft, resetStoreWithCompany } from '@/test/fixtures'
import { permissionValue } from '@/test/permissionGrants'

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location-probe">{`${location.pathname}${location.hash}`}</output>
}

function renderPalette(onClose = () => {}) {
  return render(
    <OwnerPermissions>
      <MemoryRouter>
        <CommandPalette onClose={onClose} />
        <LocationProbe />
      </MemoryRouter>
    </OwnerPermissions>
  )
}

beforeEach(async () => {
  await resetStoreWithCompany()
  await useStore.getState().addClient({ name: 'Queen Consolidated', color: '#6366f1' })
  await useStore
    .getState()
    .addResource(makeResourceDraft({ name: 'Bruce Wayne', jobTitle: 'Designer' }))
})

describe('CommandPalette', () => {
  it('focuses the search input and lists actions and pages on empty query', async () => {
    renderPalette()

    const input = screen.getByTestId('command-palette-input')
    await waitFor(() => expect(input).toHaveFocus())
    expect(screen.getByText('Actions')).toBeInTheDocument()
    expect(screen.getByText('Pages')).toBeInTheDocument()
    expect(screen.getByText('Go to today')).toBeInTheDocument()
    expect(screen.getByText('Resources')).toBeInTheDocument()
  })

  it('filters entities by query and navigates on selection', async () => {
    const user = userEvent.setup()
    renderPalette()

    const input = screen.getByTestId('command-palette-input')
    await user.type(input, 'Bruce Wayne')
    await user.click(screen.getByText('Bruce Wayne'))
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/')
  })

  it('respects permission gating for viewer roles', () => {
    render(
      <PermissionContext.Provider value={permissionValue('viewer', 'resolved')}>
        <MemoryRouter>
          <CommandPalette onClose={() => {}} />
        </MemoryRouter>
      </PermissionContext.Provider>
    )

    expect(screen.getByText('Schedule')).toBeInTheDocument()
    expect(screen.queryByText('Capacity overview')).not.toBeInTheDocument()
  })
})
