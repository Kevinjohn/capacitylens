import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMasqueradeToken, setMasqueradeToken } from '@/api/masqueradeToken'
import { useStore } from '@/store/useStore'
import { fetchBootstrapAuthStatus } from './fetchAuthStatus'
import { masqueradeGrantFor } from '@/test/permissionGrants'

// The identity read is the only request these tests let reach the network.
function stubIdentityRead() {
  const read = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', read)
  return read
}

afterEach(() => vi.unstubAllGlobals())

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
        defaultLanguage: 'en',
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
