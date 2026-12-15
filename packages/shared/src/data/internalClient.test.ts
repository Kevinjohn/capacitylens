import { describe, it, expect } from 'vitest'
import { buildInternalClient, INTERNAL_CLIENT_NAME } from './internalClient.js'

const TS = '2026-01-01T00:00:00.000Z'

describe('built-in Internal client', () => {
  it('buildInternalClient uses the deterministic id and reserved name/colour with builtin:true', () => {
    const c = buildInternalClient('a9', TS)
    expect(c).toMatchObject({ companyId: 'a9', name: INTERNAL_CLIENT_NAME, builtin: true })
    expect(c.id).toBe('internal:a9')
  })
})
