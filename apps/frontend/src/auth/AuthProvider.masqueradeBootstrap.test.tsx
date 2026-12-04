import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderFreshProvider, makeMeResponse } from '@/test/AuthProviderTestKit'
import { SessionProbe } from '@/test/SessionProbe'
import { masqueradeGrantFor } from '@/test/permissionGrants'

afterEach(() => {
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('AuthProvider — server mode', () => {
  it('bootstraps an active masquerade from its validated real user without calling auth/me', async () => {
    const activeMasquerade = {
      active: true,
      companyId: 'a-studio',
      targetUserId: 'target-user',
      targetName: 'Selina Kyle',
      effectiveRole: 'viewer',
      ...masqueradeGrantFor('viewer'),
      startedAt: '2026-09-01T10:00:00.000Z',
      expiresAt: '2026-09-01T10:15:00.000Z',
      token: 'session-token',
      masqueradeToken: 'session-token',
      actor: { id: 'real-user', name: 'Bruce Wayne', email: 'bruce@example.test' },
    }
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input)
      if (!url.includes('/api/v1/bootstrap')) throw new Error(`Unexpected read: ${url}`)
      return Response.json({
        data: { masquerade: activeMasquerade, session: null, companies: null },
      })
    })
    vi.stubGlobal('fetch', fetchSpy)
    const { AuthProvider, useAuth, useStore, resetStoreWithCompany } = await renderFreshProvider()
    await resetStoreWithCompany('a-studio')

    render(
      <AuthProvider>
        <SessionProbe useAuth={useAuth} />
      </AuthProvider>
    )

    expect(await screen.findByText('user:real-user')).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledOnce()
    expect(useStore.getState().activeCompanyId).toBe('a-studio')
    expect(useStore.getState().masquerade.kind).toBe('active')
  })

  it('bootstraps a cold active masquerade only after its scoped canonical company read', async () => {
    const activeMasquerade = {
      active: true,
      companyId: 'a-studio',
      targetUserId: 'target-user',
      targetName: 'Selina Kyle',
      effectiveRole: 'viewer',
      ...masqueradeGrantFor('viewer'),
      startedAt: '2026-09-01T10:00:00.000Z',
      expiresAt: '2026-09-01T10:15:00.000Z',
      token: 'session-token',
      masqueradeToken: 'session-token',
      actor: { id: 'real-user', name: 'Bruce Wayne', email: 'bruce@example.test' },
    }
    vi.doUnmock('@/data/planning/planningTransport')
    try {
      const { AuthProvider, useStore } = await renderFreshProvider('server')
      const { makeCompany, makeAppData } = await import('@/test/fixtures')
      const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.includes('/api/v1/bootstrap')) {
          return Response.json({
            data: { masquerade: activeMasquerade, session: null, companies: null },
          })
        }
        if (!url.includes('/api/v1/companies/a-studio/planning')) {
          throw new Error(`Unexpected read: ${url}`)
        }
        return makeMeResponse(200, {
          companyId: 'a-studio',
          revision: 1,
          access: {
            actorId: 'real-user',
            effectiveActorId: 'target-user',
            role: 'viewer',
            canWrite: false,
            canSeePrivateNames: false,
            canSeeTimeOffNote: false,
          },
          data: makeAppData({
            companies: [makeCompany({ id: 'a-studio', name: 'Wayne Enterprises' })],
          }),
          today: '2026-06-03',
        })
      })
      vi.stubGlobal('fetch', fetchSpy)
      expect(useStore.getState().activeCompanyId).toBeNull()
      expect(useStore.getState().companySummaries).toEqual([])

      render(
        <AuthProvider>
          <div>member-content</div>
        </AuthProvider>
      )

      expect(await screen.findByText('member-content')).toBeInTheDocument()
      expect(useStore.getState().activeCompanyId).toBe('a-studio')
      expect(useStore.getState().companySummaries).toEqual([
        { id: 'a-studio', name: 'Wayne Enterprises', role: 'viewer' },
      ])
      expect(useStore.getState().masquerade.kind).toBe('active')
      expect(fetchSpy).toHaveBeenCalled()
    } finally {
      vi.doMock('@/data/planning/planningTransport', async () => {
        const { createTestPlanningTransport } = await import('@/test/createTestPlanningTransport')
        return { createPlanningTransport: createTestPlanningTransport }
      })
    }
  })

  it('starts one planning read on cold masquerade entry when bootstrap carries companyName', async () => {
    const activeMasquerade = {
      active: true,
      companyId: 'a-studio',
      companyName: 'Wayne Enterprises',
      targetUserId: 'target-user',
      targetName: 'Selina Kyle',
      effectiveRole: 'viewer',
      ...masqueradeGrantFor('viewer'),
      startedAt: '2026-09-01T10:00:00.000Z',
      expiresAt: '2026-09-01T10:15:00.000Z',
      token: 'session-token',
      masqueradeToken: 'session-token',
      actor: { id: 'real-user', name: 'Bruce Wayne', email: 'bruce@example.test' },
    }
    vi.doUnmock('@/data/planning/planningTransport')
    let unsubscribePlanningRefresh: (() => void) | undefined
    try {
      const { AuthProvider, useStore } = await renderFreshProvider('server')
      const { subscribePlanningRefresh } = await import('@/store/planningRefresh')
      const { makeCompany, makeAppData } = await import('@/test/fixtures')
      unsubscribePlanningRefresh = subscribePlanningRefresh()
      let planningReads = 0
      const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.includes('/api/v1/bootstrap')) {
          return Response.json({
            data: { masquerade: activeMasquerade, session: null, companies: null },
          })
        }
        if (!url.includes('/api/v1/companies/a-studio/planning')) {
          throw new Error(`Unexpected read: ${url}`)
        }
        planningReads += 1
        return makeMeResponse(200, {
          companyId: 'a-studio',
          revision: 1,
          access: {
            actorId: 'real-user',
            effectiveActorId: 'target-user',
            role: 'viewer',
            canWrite: false,
            canSeePrivateNames: false,
            canSeeTimeOffNote: false,
          },
          data: makeAppData({
            companies: [makeCompany({ id: 'a-studio', name: 'Wayne Enterprises' })],
          }),
          today: '2026-06-03',
        })
      })
      vi.stubGlobal('fetch', fetchSpy)

      render(
        <AuthProvider>
          <div>member-content</div>
        </AuthProvider>
      )

      expect(await screen.findByText('member-content')).toBeInTheDocument()
      expect(useStore.getState().activeCompanyId).toBe('a-studio')
      expect(useStore.getState().companySummaries).toEqual([
        { id: 'a-studio', name: 'Wayne Enterprises', role: 'viewer' },
      ])
      expect(useStore.getState().masquerade.kind).toBe('active')
      expect(planningReads).toBe(1)
    } finally {
      unsubscribePlanningRefresh?.()
      vi.doMock('@/data/planning/planningTransport', async () => {
        const { createTestPlanningTransport } = await import('@/test/createTestPlanningTransport')
        return { createPlanningTransport: createTestPlanningTransport }
      })
    }
  })
})
