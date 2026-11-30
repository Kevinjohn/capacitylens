import { afterEach, expect, it, vi } from 'vitest'
import { client } from './queryClient'
import { readApiFailure } from './productHttpError'

afterEach(() => vi.unstubAllGlobals())

it('adapts real generated-client 400 failures without a phantom validation status', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json(
          { errors: [{ code: 'E_INVALID_JSON', message: 'Request body must be valid JSON.' }] },
          { status: 400 }
        )
      )
  )
  const [, error] = await client
    .request('api.session.store', { body: { email: 'invalid', password: 'secret' } })
    .safe()
  const failure = readApiFailure(error)
  expect(failure).toEqual({
    status: 400,
    code: 'E_INVALID_JSON',
    message: 'Request body must be valid JSON.',
    body: { errors: [{ code: 'E_INVALID_JSON', message: 'Request body must be valid JSON.' }] },
  })
  if (!failure) throw new Error('Expected HTTP failure')
  // @ts-expect-error The HTTP adapter cannot claim a 422 validation response.
  const status: 422 = failure.status
  // @ts-expect-error Unknown wire codes do not become known product codes automatically.
  const code: 'E_INVALID_JSON' = failure.code
  expect([status, code]).toEqual([400, 'E_INVALID_JSON'])
})

it('keeps native transport and generated network failures distinct from HTTP', async () => {
  const cause = new TypeError('Network unavailable')
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(cause))
  const [, error] = await client
    .request('api.session.store', { body: { email: 'bruce@wayne.example', password: 'secret' } })
    .safe()
  expect(error?.kind).toBe('network')
  expect(readApiFailure(error)).toBeNull()
  expect(readApiFailure(cause)).toBeNull()
})
