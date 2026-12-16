import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fetchApi, requests } = await vi.hoisted(async () => {
  const { createRequestLog } = await import('@/test/fetchRequests')
  return {
    fetchApi: vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(),
    requests: createRequestLog(),
  }
})
vi.mock('@/api/fetchApi', () => ({
  fetchApi: (input: RequestInfo | URL, init?: RequestInit) => {
    requests.record(input, init)
    return fetchApi(input, init)
  },
}))

import { gettingStartedApi } from './gettingStartedApi'

describe('getting-started account api', () => {
  beforeEach(() => {
    fetchApi
      .mockReset()
      .mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })))
    requests.clear()
  })

  it('dismisses getting started and product orientation at the encoded company URL', async () => {
    await gettingStartedApi.dismiss('company / one')
    await gettingStartedApi.dismissOrientation('company / one')
    const [dismiss, dismissOrientation] = await requests.read()
    expect(fetchApi).toHaveBeenCalledTimes(2)
    expect(dismiss).toMatchObject({
      path: '/api/v1/companies/company%20%2F%20one/getting-started',
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify({ dismissed: true }),
    })
    expect(dismiss?.headers.get('content-type')).toBe('application/json')
    expect(dismissOrientation).toMatchObject({
      path: '/api/v1/companies/company%20%2F%20one/orientation',
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify({ dismissed: true }),
    })
    expect(dismissOrientation?.headers.get('content-type')).toBe('application/json')
  })

  it('throws for a refused dismissal', async () => {
    fetchApi.mockResolvedValueOnce(new Response(null, { status: 403 }))
    await expect(gettingStartedApi.dismiss('c-1')).rejects.toThrow('(403)')
    fetchApi.mockResolvedValueOnce(new Response(null, { status: 503 }))
    await expect(gettingStartedApi.dismissOrientation('c-1')).rejects.toThrow('(503)')
  })
})
