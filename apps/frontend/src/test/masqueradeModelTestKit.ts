import { setMasqueradeToken } from '@/api/masqueradeToken'
import { vi } from 'vitest'
import { useStore } from '@/store/useStore'
import type { MasqueradeState, MasqueradeStatus } from '@/auth/masqueradeApi'
import { MasqueradeModel } from '@/auth/masqueradeModel'
import type { MasqueradeModelDependencies } from '@/auth/masqueradeModel'
import { masqueradeGrantFor } from './permissionGrants'

export const state: MasqueradeState = {
  companyId: 'a-studio',
  targetUserId: 'u-viewer',
  targetName: 'Selina Kyle',
  effectiveRole: 'viewer',
  ...masqueradeGrantFor('viewer'),
  startedAt: '2026-09-01T10:00:00.000Z',
  expiresAt: '2026-09-01T10:15:00.000Z',
  token: 'server-mode-token',
}

export const inactiveStatus: MasqueradeStatus = {
  active: false,
  masqueradeToken: 'idle-context-token',
}

export function createHarness(overrides: Partial<MasqueradeModelDependencies> = {}) {
  const dependencies: MasqueradeModelDependencies = {
    switchCompany: vi.fn(async () => ({ kind: 'reloaded' as const })),
    readBootstrapCompany: vi.fn(async () => 'Wayne Enterprises'),
    api: {
      status: vi.fn(async () => inactiveStatus),
      start: vi.fn(async () => state),
      end: vi.fn(async () => {}),
    },
    readState: () => useStore.getState(),
    setMasqueradeToken,
    reloadTo: vi.fn(),
    ...overrides,
  }
  return { model: new MasqueradeModel(dependencies), dependencies }
}
