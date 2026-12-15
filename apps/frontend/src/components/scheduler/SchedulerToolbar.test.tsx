import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render as renderTestingLibrary, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PermissionContext } from '@/auth/permissionContext'
import { SchedulerToolbar } from './SchedulerToolbar'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { permissionValue } from '@/test/permissionGrants'

const render = (ui: Parameters<typeof renderTestingLibrary>[0]) =>
  renderTestingLibrary(ui, { wrapper: OwnerPermissions })

beforeEach(async () => {
  await resetStoreWithCompany()
  useStore.getState().clearFilters()
  useStore.getState().setZoom(4)
})

describe('SchedulerToolbar', () => {
  it('offers visible week spans and navigates dates', async () => {
    const user = userEvent.setup()
    const panDays = vi.fn()
    const goToToday = vi.fn()
    useStore.setState({ panDays, goToToday })

    render(<SchedulerToolbar />)

    const trigger = screen.getByRole('combobox', { name: /Weeks visible/ })
    expect(trigger).toHaveAccessibleName('Weeks visible, 4 weeks')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: '1 week' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '8 weeks' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Prev' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(panDays).toHaveBeenNthCalledWith(1, -7)
    expect(panDays).toHaveBeenNthCalledWith(2, 7)
    expect(goToToday).toHaveBeenCalledOnce()
  })

  it('toggles the filter panel and updates search filter', async () => {
    const user = userEvent.setup()
    render(<SchedulerToolbar />)

    const toggle = screen.getByRole('button', { name: 'Show filters' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(screen.getByLabelText('Search people')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Search people'), 'Bruce')
    expect(screen.getByLabelText('Search people')).toHaveValue('Bruce')
  })

  it('hides write controls for read-only viewers', () => {
    renderTestingLibrary(
      <PermissionContext.Provider value={permissionValue('viewer')}>
        <SchedulerToolbar />
      </PermissionContext.Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show filters' }))
    expect(screen.queryByRole('radiogroup', { name: 'Draw mode' })).not.toBeInTheDocument()
  })
})
