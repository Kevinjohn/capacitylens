import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { grantFor } from '@/test/permissionGrants'
import {
  publishBootstrapCompanySummaries,
  readFreshBootstrapDirectory,
  refreshCompanySummaries,
} from './useCompanySummaries'

const companies = {
  ambiguous: false,
  items: [{ id: 'a-studio', name: 'Wayne Enterprises', role: 'owner', ...grantFor('owner') }],
}

function publish(userId = 'u1') {
  publishBootstrapCompanySummaries(companies, userId, () => true)
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
  await resetStoreWithCompany()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('readFreshBootstrapDirectory', () => {
  it('returns the published directory right after a bootstrap publish', () => {
    publish()

    expect(readFreshBootstrapDirectory('u1')).toEqual([
      expect.objectContaining({ id: 'a-studio', role: 'owner' }),
    ])
  })

  it('returns null for another user or no user', () => {
    publish()

    expect(readFreshBootstrapDirectory('u2')).toBeNull()
    expect(readFreshBootstrapDirectory(null)).toBeNull()
  })

  it('returns null after a later publication replaces the directory', () => {
    publish()
    useStore.getState().setCompanySummaries({ list: [], complete: true })

    expect(readFreshBootstrapDirectory('u1')).toBeNull()
  })

  it('returns null once a newer directory refresh starts', () => {
    publish()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {}))
    )
    void refreshCompanySummaries()

    expect(readFreshBootstrapDirectory('u1')).toBeNull()
  })

  it('returns null after the membership revision changes', () => {
    publish()
    useStore.getState().invalidateMemberships()

    expect(readFreshBootstrapDirectory('u1')).toBeNull()
  })

  it('returns null once five seconds have passed', () => {
    publish()

    vi.setSystemTime(Date.now() + 4999)
    expect(readFreshBootstrapDirectory('u1')).not.toBeNull()
    vi.setSystemTime(Date.now() + 1)
    expect(readFreshBootstrapDirectory('u1')).toBeNull()
  })

  it('clears the bootstrap handoff when planning is cleared', () => {
    publish()
    useStore.getState().clearPlanning()

    expect(readFreshBootstrapDirectory('u1')).toBeNull()
  })
})
