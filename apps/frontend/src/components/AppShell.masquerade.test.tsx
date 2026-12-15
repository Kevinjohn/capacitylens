import { it, expect, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AppShell } from './AppShell'
import { useStore } from '@/store/useStore'
import { DEFAULT_COMPANY_ID } from '@/test/fixtures'
import { setUpAppShellTests, renderAppShell, renderAuthenticated } from '@/test/AppShellTestKit'
import { masqueradeGrantFor } from '@/test/permissionGrants'

const i18nMocks = vi.hoisted(() => ({ syncLocaleFromCompany: vi.fn() }))
vi.mock('@/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n')>()),
  syncLocaleFromCompany: i18nMocks.syncLocaleFromCompany,
}))

setUpAppShellTests(i18nMocks.syncLocaleFromCompany)

const activeState = {
  companyId: DEFAULT_COMPANY_ID,
  targetUserId: 'u-viewer',
  targetName: 'Selina Kyle',
  effectiveRole: 'viewer' as const,
  ...masqueradeGrantFor('viewer'),
  startedAt: '2026-09-01T10:00:00.000Z',
  expiresAt: '2999-09-01T10:15:00.000Z',
  token: 'token-1',
}

it('shows the active masquerade banner with target name and End now control', () => {
  useStore.getState().setMasquerade({
    kind: 'active',
    generation: 1,
    state: activeState,
  })

  renderAppShell({})

  const banner = screen.getByTestId('masquerade-banner')
  expect(banner).toHaveTextContent('Viewing as Selina Kyle')
  expect(within(banner).getByRole('button', { name: 'End now' })).toBeInTheDocument()
  expect(within(banner).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
})

it('renders the active masquerade banner alongside the viewed member route content', () => {
  useStore.getState().setMasquerade({
    kind: 'active',
    generation: 1,
    state: activeState,
  })

  renderAuthenticated(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<div>member schedule view</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )

  expect(screen.getByTestId('masquerade-banner')).toHaveTextContent('Viewing as Selina Kyle')
  expect(screen.getByText('member schedule view')).toBeInTheDocument()
})

it('keeps the banner reachable even when no company is selected yet', () => {
  useStore.getState().clearPlanning()
  useStore.getState().setMasquerade({
    kind: 'active',
    generation: 1,
    state: activeState,
  })
  renderAppShell()
  const banner = screen.getByTestId('masquerade-banner')
  expect(within(banner).getByRole('button', { name: 'End now' })).toBeInTheDocument()
})
