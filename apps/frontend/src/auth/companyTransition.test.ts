import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  adoptStatus: vi.fn(),
  captureStatusReconciliation: vi.fn(),
  status: vi.fn(),
  activeCompanyId: 'a-studio' as string | null,
}))

vi.mock('@/store/useStore', () => ({
  useStore: {
    getState: () => ({
      activeCompanyId: mocks.activeCompanyId,
    }),
  },
}))

vi.mock('./masqueradeApi', () => ({
  masqueradeApi: { status: mocks.status },
}))

vi.mock('./masqueradeModelInstance', () => ({
  masqueradeModel: {
    adoptStatus: mocks.adoptStatus,
    captureStatusReconciliation: mocks.captureStatusReconciliation,
  },
}))

describe('company transition boundary', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.adoptStatus.mockReset()
    mocks.captureStatusReconciliation.mockReset()
    mocks.status.mockReset()
    mocks.activeCompanyId = 'a-studio'
  })

  it('skips adoption when its refresh is no longer current', async () => {
    const isCurrent = vi.fn(() => false)
    const boundary = await import('./companyTransition')

    await expect(
      boundary.adoptMasqueradeStatus({ active: false, masqueradeToken: 'idle-context' }, isCurrent)
    ).resolves.toBe(false)
    expect(isCurrent).toHaveBeenCalledOnce()
    expect(mocks.adoptStatus).not.toHaveBeenCalled()
  })

  it('adopts server status through the model boundary', async () => {
    const status = { active: false as const, masqueradeToken: 'idle-context' }
    const boundary = await import('./companyTransition')

    await expect(boundary.adoptMasqueradeStatus(status)).resolves.toBe(true)

    expect(mocks.adoptStatus).toHaveBeenCalledWith(status)
  })

  it('ignores a status response that arrives after its captured projection becomes stale', async () => {
    let isCurrent = true
    let resolveStatus!: (status: { active: false; masqueradeToken: string }) => void
    mocks.captureStatusReconciliation.mockReturnValue(() => isCurrent)
    mocks.status.mockReturnValue(
      new Promise((resolve) => {
        resolveStatus = resolve
      })
    )
    const boundary = await import('./companyTransition')
    const reconciliation = boundary.reconcileMasqueradeStatus()

    await vi.waitFor(() => expect(mocks.status).toHaveBeenCalledWith('a-studio'))
    isCurrent = false
    resolveStatus({ active: false, masqueradeToken: 'stale-idle-context' })

    await expect(reconciliation).resolves.toBeUndefined()
    expect(mocks.adoptStatus).not.toHaveBeenCalled()
  })
})
