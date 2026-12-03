import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMasqueradeToken, setMasqueradeToken } from '@/api/masqueradeToken'
import { useStore } from '@/store/useStore'
import { fetchAuthStatus, fetchBootstrapAuthStatus } from './fetchAuthStatus'
import { masqueradeApi } from './masqueradeApi'
import { masqueradeModel } from './masqueradeModelInstance'
import { masqueradeGrantFor } from '@/test/permissionGrants'

// The identity read is the only request these tests let reach the network.
function stubIdentityRead() {
  const read = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', read)
  return read
}

afterEach(() => vi.unstubAllGlobals())

it.each([true, false, undefined, 'true'])(
  'parses the signed-out reset-email flag %s',
  async (passwordResetEmail) => {
    const status = vi
      .spyOn(masqueradeApi, 'status')
      .mockResolvedValue({ active: false, masqueradeToken: 'idle-context' })
    const request = stubIdentityRead().mockResolvedValue(
      new Response(
        JSON.stringify({
          errors: [
            { code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.', passwordResetEmail },
          ],
        }),
        {
          status: 401,
        }
      )
    )
    try {
      expect(await fetchAuthStatus(() => true)).toMatchObject({
        kind: 'signIn',
        passwordResetEmail: passwordResetEmail === true,
      })
    } finally {
      status.mockRestore()
      request.mockRestore()
    }
  }
)

describe('fetchAuthStatus when masquerade status is unreachable', () => {
  it('does not treat a successful /me response as proof that the projection is inactive', async () => {
    const status = vi.spyOn(masqueradeApi, 'status').mockRejectedValue(new TypeError('offline'))
    const request = stubIdentityRead().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: 'real-user', email: 'real@example.test', name: 'Real User' },
        }),
        { status: 200 }
      )
    )
    try {
      expect(await fetchAuthStatus(() => false)).toMatchObject({ kind: 'error' })
    } finally {
      status.mockRestore()
      request.mockRestore()
    }
  })

  it('uses a live 401 to offer sign-in while masquerade status is unreachable', async () => {
    const status = vi.spyOn(masqueradeApi, 'status').mockRejectedValue(new TypeError('offline'))
    const request = stubIdentityRead().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 401 })
    )
    try {
      expect(await fetchAuthStatus(() => false)).toMatchObject({ kind: 'signIn' })
    } finally {
      status.mockRestore()
      request.mockRestore()
    }
  })

  it('does not query /me after a non-transport status failure', async () => {
    const status = vi.spyOn(masqueradeApi, 'status').mockRejectedValue(new Error('status rejected'))
    const request = stubIdentityRead()
    try {
      expect(await fetchAuthStatus(() => false)).toMatchObject({ kind: 'error' })
      expect(request).not.toHaveBeenCalled()
    } finally {
      status.mockRestore()
      request.mockRestore()
    }
  })
})

describe('fetchAuthStatus masquerade reconciliation', () => {
  it('adopts the idle request proof before querying the authenticated setup boundary', async () => {
    const status = vi.spyOn(masqueradeApi, 'status').mockResolvedValue({
      active: false,
      masqueradeToken: 'idle-context',
    })
    const request = stubIdentityRead().mockImplementation(async () => {
      expect(getMasqueradeToken()).toBe('idle-context')
      return new Response(JSON.stringify({}), { status: 401 })
    })
    try {
      await expect(fetchAuthStatus(() => true)).resolves.toMatchObject({ kind: 'signIn' })
      expect(status).toHaveBeenCalledOnce()
      expect(request).toHaveBeenCalledOnce()
    } finally {
      status.mockRestore()
      request.mockRestore()
      setMasqueradeToken(null)
    }
  })

  it('routes an inactive auth status through recovery for a locally active projection', async () => {
    const status = vi.spyOn(masqueradeApi, 'status').mockResolvedValue({
      active: false,
      masqueradeToken: 'new-idle-context',
    })
    const request = stubIdentityRead().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 401 })
    )
    const restore = vi
      .spyOn(masqueradeModel, 'restoreServerEndedProjection')
      .mockImplementation(() => {})
    useStore.setState({
      activeCompanyId: 'a-studio',
      masquerade: {
        kind: 'active',
        projection: 'warm',
        generation: 8,
        state: {
          companyId: 'a-studio',
          targetUserId: 'u-viewer',
          targetName: 'Selina Kyle',
          effectiveRole: 'viewer',
          ...masqueradeGrantFor('viewer'),
          startedAt: '2026-09-01T10:00:00.000Z',
          expiresAt: '2026-09-01T10:15:00.000Z',
          token: 'old-mode-context',
        },
      },
    })
    try {
      await expect(fetchAuthStatus(() => true)).resolves.toMatchObject({ kind: 'signIn' })
      expect(restore).toHaveBeenCalledOnce()
      expect(getMasqueradeToken()).toBe('new-idle-context')
    } finally {
      status.mockRestore()
      request.mockRestore()
      restore.mockRestore()
      masqueradeModel.invalidate()
      setMasqueradeToken(null)
    }
  })

  it('fails closed without adopting an active status whose actor is not a valid user', async () => {
    const status = vi.spyOn(masqueradeApi, 'status').mockResolvedValue({
      active: true,
      companyId: 'a-studio',
      targetUserId: 'u-viewer',
      targetName: 'Selina Kyle',
      effectiveRole: 'viewer',
      ...masqueradeGrantFor('viewer'),
      startedAt: '2026-09-01T10:00:00.000Z',
      expiresAt: '2026-09-01T10:15:00.000Z',
      token: 'mode-token',
      masqueradeToken: 'mode-token',
      actor: { id: '', name: null, email: 'real@example.test' },
    })
    const adopt = vi.spyOn(masqueradeModel, 'adoptStatus')
    try {
      await expect(fetchAuthStatus(() => true)).resolves.toMatchObject({ kind: 'error' })
      expect(adopt).not.toHaveBeenCalled()
    } finally {
      status.mockRestore()
      adopt.mockRestore()
    }
  })

  it('ignores an active status read that resolves after local identity invalidation', async () => {
    let resolveStatus!: (status: Awaited<ReturnType<typeof masqueradeApi.status>>) => void
    const status = vi.spyOn(masqueradeApi, 'status').mockReturnValue(
      new Promise((resolve) => {
        resolveStatus = resolve
      })
    )
    const adopt = vi.spyOn(masqueradeModel, 'adoptStatus')
    const activeStatus = {
      active: true as const,
      companyId: 'a-studio',
      targetUserId: 'u-viewer',
      targetName: 'Selina Kyle',
      effectiveRole: 'viewer' as const,
      ...masqueradeGrantFor('viewer'),
      startedAt: '2026-09-01T10:00:00.000Z',
      expiresAt: '2026-09-01T10:15:00.000Z',
      token: 'stale-mode-token',
      masqueradeToken: 'stale-mode-token',
      actor: { id: 'real-user', name: null, email: 'real@example.test' },
    }
    try {
      const pending = fetchAuthStatus(() => true)
      await vi.waitFor(() => expect(status).toHaveBeenCalledOnce())
      masqueradeModel.invalidate()
      resolveStatus(activeStatus)

      await expect(pending).resolves.toBeNull()
      expect(adopt).not.toHaveBeenCalled()
      expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
      expect(getMasqueradeToken()).toBeNull()
    } finally {
      status.mockRestore()
      adopt.mockRestore()
      masqueradeModel.invalidate()
    }
  })
})

describe('fetchBootstrapAuthStatus', () => {
  it('adopts masquerade token, returns pass and publishes company summaries in one read', async () => {
    useStore.setState({
      companySummaries: [],
      companySummariesComplete: false,
      companySummariesAmbiguous: false,
      companySummariesLoadState: 'idle',
    })
    const request = stubIdentityRead().mockResolvedValue(
      Response.json({
        data: {
          masquerade: { active: false, masqueradeToken: 'boot-idle-token' },
          session: {
            authenticated: true,
            user: { id: 'u-bruce', name: 'Bruce Wayne', email: 'bruce@wayne.example' },
            emailVerified: true,
            membershipRequired: false,
            companySetupRequired: false,
            admission: { admitted: true, requirements: {} },
          },
          companies: {
            ambiguous: false,
            items: [
              {
                id: 'a-studio',
                name: 'Wayne Enterprises',
                role: 'owner',
                ...masqueradeGrantFor('owner'),
              },
            ],
          },
        },
      })
    )
    try {
      await expect(fetchBootstrapAuthStatus(() => true)).resolves.toMatchObject({
        kind: 'pass',
        user: { id: 'u-bruce', email: 'bruce@wayne.example' },
        companySetupRequired: false,
      })
      expect(request).toHaveBeenCalledOnce()
      expect(getMasqueradeToken()).toBe('boot-idle-token')
      expect(useStore.getState().companySummaries).toEqual([
        expect.objectContaining({ id: 'a-studio', name: 'Wayne Enterprises', role: 'owner' }),
      ])
      expect(useStore.getState().companySummariesComplete).toBe(true)
    } finally {
      request.mockRestore()
      setMasqueradeToken(null)
    }
  })

  it('marks an ambiguous company directory from the bootstrap payload', async () => {
    useStore.setState({
      companySummaries: [],
      companySummariesComplete: false,
      companySummariesAmbiguous: false,
      companySummariesLoadState: 'idle',
    })
    const request = stubIdentityRead().mockResolvedValue(
      Response.json({
        data: {
          masquerade: { active: false, masqueradeToken: 'boot-idle-token' },
          session: {
            authenticated: true,
            user: { id: 'u-clark', name: 'Clark Kent', email: 'clark@dailyplanet.example' },
            emailVerified: true,
            membershipRequired: false,
            companySetupRequired: false,
            admission: { admitted: true, requirements: {} },
          },
          companies: { ambiguous: true, items: [] },
        },
      })
    )
    try {
      await expect(fetchBootstrapAuthStatus(() => true)).resolves.toMatchObject({ kind: 'pass' })
      expect(useStore.getState().companySummariesAmbiguous).toBe(true)
    } finally {
      request.mockRestore()
      setMasqueradeToken(null)
    }
  })

  it('skips seeding company summaries when seedCompanyDirectory is false', async () => {
    useStore.setState({
      companySummaries: [],
      companySummariesComplete: false,
      companySummariesAmbiguous: false,
      companySummariesLoadState: 'idle',
    })
    const request = stubIdentityRead().mockResolvedValue(
      Response.json({
        data: {
          masquerade: { active: false, masqueradeToken: 'recheck-idle-token' },
          session: {
            authenticated: true,
            user: { id: 'u-diana', name: 'Diana Prince', email: 'diana@themyscira.example' },
            emailVerified: true,
            membershipRequired: false,
            companySetupRequired: false,
            admission: { admitted: true, requirements: {} },
          },
          companies: {
            ambiguous: false,
            items: [
              {
                id: 'a-studio',
                name: 'Wayne Enterprises',
                role: 'owner',
                ...masqueradeGrantFor('owner'),
              },
            ],
          },
        },
      })
    )
    try {
      await expect(
        fetchBootstrapAuthStatus(() => true, { seedCompanyDirectory: false })
      ).resolves.toMatchObject({ kind: 'pass', user: { id: 'u-diana' } })
      expect(getMasqueradeToken()).toBe('recheck-idle-token')
      expect(useStore.getState().companySummaries).toEqual([])
      expect(useStore.getState().companySummariesComplete).toBe(false)
    } finally {
      request.mockRestore()
      setMasqueradeToken(null)
    }
  })

  it('names the open company so a view-as mode is reported where this page holds it', async () => {
    useStore.setState({ activeCompanyId: 'b-studio' })
    const request = stubIdentityRead().mockResolvedValue(
      Response.json({
        data: {
          masquerade: { active: false, masqueradeToken: 'idle-context' },
          session: { authenticated: false },
          companies: null,
        },
      })
    )
    try {
      await fetchBootstrapAuthStatus(() => true, { seedCompanyDirectory: false })
      const input = request.mock.calls[0]?.[0]
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost')
      expect(url.pathname).toBe('/api/v1/bootstrap')
      expect(url.searchParams.get('companyId')).toBe('b-studio')
    } finally {
      request.mockRestore()
      setMasqueradeToken(null)
      useStore.setState({ activeCompanyId: null })
    }
  })
})
