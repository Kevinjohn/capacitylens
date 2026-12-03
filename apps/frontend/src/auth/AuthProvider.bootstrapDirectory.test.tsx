import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderFreshProvider, makeBootstrapResponse } from '@/test/AuthProviderTestKit'
import { grantFor } from '@/test/permissionGrants'

// The real app shell is not mounted: a child inside AuthProvider calls useCompanySummaries(),
// the hook the shell mounts, against the fresh module graph's query client.
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('cold boot company directory', () => {
  it('reuses the bootstrap directory instead of requesting /api/v1/companies', async () => {
    const { AuthProvider, useStore } = await renderFreshProvider('server')
    const { QueryClientProvider } = await import('@tanstack/react-query')
    const { queryClient } = await import('@/api/queryClient')
    const { useCompanySummaries } = await import('@/auth/useCompanySummaries')
    const urls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : String(input)
        urls.push(url)
        if (!url.includes('/api/v1/bootstrap')) throw new Error(`Unexpected read: ${url}`)
        return makeBootstrapResponse(
          200,
          { user: { id: 'u-bruce', email: 'bruce@wayne.example' } },
          {
            companies: {
              ambiguous: false,
              items: [
                { id: 'a-studio', name: 'Wayne Enterprises', role: 'owner', ...grantFor('owner') },
                { id: 'b-studio', name: 'Stark Industries', role: 'editor', ...grantFor('editor') },
              ],
            },
          }
        )
      })
    )
    function Shell() {
      useCompanySummaries()
      return <div>shell</div>
    }

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </QueryClientProvider>
    )

    expect(await screen.findByText('shell')).toBeInTheDocument()
    await vi.waitFor(() => expect(useStore.getState().companySummaries).toHaveLength(2))
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(useStore.getState().activeCompanyId).toBeNull()
    expect(urls.filter((url) => url.includes('/api/v1/companies'))).toEqual([])
    expect(urls.filter((url) => url.includes('/api/v1/bootstrap'))).toHaveLength(1)
  })
})
