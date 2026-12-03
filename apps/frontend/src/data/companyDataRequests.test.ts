import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_BULK_TIMEOUT_MS } from '@/api/fetchApi'
import { companyDataRequests } from './companyDataRequests'

describe('company data requests', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('gives the import preview, which carries a whole export, the bulk deadline', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ errors: [{ message: 'Refused.' }] }, { status: 422 }))
    )
    await expect(companyDataRequests.readImportPreview('a-studio', {})).rejects.toThrow('Refused.')
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([API_BULK_TIMEOUT_MS])
  })
})
