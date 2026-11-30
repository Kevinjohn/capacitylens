import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  fetchApi: vi
    .fn<(url: string, init?: RequestInit) => Promise<Response>>()
    .mockResolvedValue(new Response(null, { status: 204 })),
  requestSignal: vi.fn((signal?: AbortSignal) => signal),
}))

vi.mock('@/data/requestTimeout', () => ({
  fetchApi: mocks.fetchApi,
  API_BULK_TIMEOUT_MS: 120_000,
  createRequestSignal: mocks.requestSignal,
}))

import { readUnknownAccountOperationOutcome } from './operationOutcome'

describe('browser account api', () => {
  beforeEach(() => {
    mocks.fetchApi
      .mockReset()
      .mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })))
    mocks.requestSignal.mockClear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it('classifies server and in-progress responses as unknown without consuming the body', async () => {
    const inProgress = Response.json(
      { errors: [{ code: 'E_COMMAND_IN_PROGRESS', message: 'Still running.' }] },
      { status: 409 }
    )
    await expect(readUnknownAccountOperationOutcome(inProgress)).resolves.toBe(true)
    await expect(inProgress.json()).resolves.toMatchObject({
      errors: [{ message: 'Still running.' }],
    })
    await expect(
      readUnknownAccountOperationOutcome(new Response(null, { status: 408 }))
    ).resolves.toBe(true)
    await expect(
      readUnknownAccountOperationOutcome(new Response(null, { status: 503 }))
    ).resolves.toBe(true)
    await expect(
      readUnknownAccountOperationOutcome(
        Response.json(
          { errors: [{ code: 'E_DEPENDENCY_UNAVAILABLE', message: 'Refused.' }] },
          { status: 503 }
        )
      )
    ).resolves.toBe(true)
    await expect(
      readUnknownAccountOperationOutcome(
        Response.json(
          { errors: [{ code: 'E_MAIL_UNAVAILABLE', message: 'Refused.' }] },
          { status: 503 }
        )
      )
    ).resolves.toBe(false)
    await expect(
      readUnknownAccountOperationOutcome(
        Response.json(
          { errors: [{ code: 'E_IDEMPOTENCY_CONFLICT', message: 'Refused.' }] },
          { status: 409 }
        )
      )
    ).resolves.toBe(false)
  })
  it.each([
    'E_INVITATION_USED',
    'E_CONFLICT',
    'E_AUTHORIZATION_CHANGED',
    'E_IDEMPOTENCY_CONFLICT',
    'E_ACCESS_CONTROL_ALREADY_MEMBER',
    'E_ACCESS_CONTROL_CONFLICT',
  ])('classifies the known terminal 409 code %s as final', async (code) => {
    await expect(
      readUnknownAccountOperationOutcome(
        Response.json({ errors: [{ code, message: 'Refused.' }] }, { status: 409 })
      )
    ).resolves.toBe(false)
  })

  it('classifies unreadable and unrecognised 409 responses as unknown', async () => {
    const unreadable = {
      status: 409,
      clone: () => ({
        json: () => Promise.reject(new Error('response body disconnected')),
      }),
    } as unknown as Response

    await expect(
      readUnknownAccountOperationOutcome(new Response('truncated', { status: 409 }))
    ).resolves.toBe(true)
    await expect(readUnknownAccountOperationOutcome(unreadable)).resolves.toBe(true)
    await expect(
      readUnknownAccountOperationOutcome(
        Response.json(
          { errors: [{ code: 'FUTURE_CONFLICT_CODE', message: 'Refused.' }] },
          { status: 409 }
        )
      )
    ).resolves.toBe(true)
  })
})
