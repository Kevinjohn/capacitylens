import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import { MemoryRouter } from 'react-router'
import type { ArchiveRecoveryRow } from '@capacitylens/shared/domain/lifecycle'
import { ArchivedEntitySection } from './ArchivedEntitySection'
const { recovery, restore } = vi.hoisted(() => ({ recovery: vi.fn(), restore: vi.fn() }))
vi.mock('@/hooks/useArchiveRecovery', () => ({ useArchiveRecovery: recovery }))
vi.mock('@/hooks/useLifecycleOperations', () => ({
  useLifecycleOperations: () => ({ restore }),
}))
const row: ArchiveRecoveryRow = {
  entity: 'projects',
  id: 'project',
  label: '"Gotham"',
  archived: true,
  parent: { entity: 'clients', id: 'client/one', label: '"Wayne"' },
}
beforeEach(() => {
  restore.mockReset().mockResolvedValue(undefined)
  recovery.mockReturnValue({ data: { companyId: 'a-studio', rows: [row] }, error: null })
})
describe('identity archive rows', () => {
  it('keeps direct restore and encoded parent navigation distinct', async () => {
    render(
      <MemoryRouter>
        <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
          <ArchivedEntitySection entity="projects" title="Projects" />
        </PermissionContext.Provider>
      </MemoryRouter>
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Archived' }))
    expect(screen.getByRole('link', { name: 'View archived parent' })).toHaveAttribute(
      'href',
      '/clients#archived-client%2Fone'
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Restore "Gotham"' }))
    expect(restore).toHaveBeenCalledWith('projects', 'project')
    expect(screen.queryByRole('button', { name: /Anonymise/ })).not.toBeInTheDocument()
  })
  it('offers only the parent journey for an active inherited-hidden child', async () => {
    recovery.mockReturnValue({ data: { rows: [{ ...row, archived: false }] }, error: null })
    render(
      <MemoryRouter>
        <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
          <ArchivedEntitySection entity="projects" title="Projects" />
        </PermissionContext.Provider>
      </MemoryRouter>
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Archived' }))
    expect(screen.getByRole('link', { name: 'View archived parent' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Restore/ })).not.toBeInTheDocument()
  })
  it('opens on Active and keeps the current view across an archive refresh', async () => {
    const user = userEvent.setup()
    const content = () => (
      <MemoryRouter>
        <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
          <ArchivedEntitySection entity="projects" title="Projects">
            <p>Active projects</p>
          </ArchivedEntitySection>
        </PermissionContext.Provider>
      </MemoryRouter>
    )
    const { rerender } = render(content())

    expect(screen.getByRole('button', { name: 'Active' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('archived-row')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Archived' }))
    expect(screen.getByRole('button', { name: 'Archived' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Active projects')).not.toBeVisible()
    expect(screen.getByTestId('archived-row')).toBeVisible()

    recovery.mockReturnValue({ data: null, error: null })
    rerender(content())
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByTestId('archived-row')).not.toBeInTheDocument()

    recovery.mockReturnValue({ data: { companyId: 'a-studio', rows: [row] }, error: null })
    rerender(content())
    expect(screen.getByTestId('archived-row')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Active' }))
    expect(screen.getByText('Active projects')).toBeVisible()
  })

  it('surfaces failed reads instead of rendering an old list', () => {
    recovery.mockReturnValue({ data: { rows: [row] }, error: 'Archive recovery failed' })
    render(
      <MemoryRouter>
        <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
          <ArchivedEntitySection entity="projects" title="Projects" />
        </PermissionContext.Provider>
      </MemoryRouter>
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Archive recovery failed')
    expect(screen.queryByTestId('archived-row')).not.toBeInTheDocument()
  })
})
