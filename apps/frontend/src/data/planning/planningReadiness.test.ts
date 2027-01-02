import { describe, expect, it } from 'vitest'
import type { PlanningCacheMetadata } from './planningCacheTypes'
import { isPlanningReadyForChange } from './planningReadiness'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'

const ready: PlanningCacheMetadata = {
  context: { identity: 'bruce-user', companyId: 'wayne' },
  access: makePlanningAccess(),
  revision: 4,
  today: '2026-06-03',
  initialScheduleDate: null,
  phase: { kind: 'ready', lastWrite: null },
}

describe('planning readiness', () => {
  it('admits a new change for a writable, loaded context unless a read is failing', () => {
    expect(isPlanningReadyForChange(ready)).toBe(true)
    expect(
      isPlanningReadyForChange({
        ...ready,
        phase: {
          kind: 'ready',
          lastWrite: { kind: 'refused', mutationId: 'm0', error: new Error('Refused') },
        },
      })
    ).toBe(true)
    expect(isPlanningReadyForChange({ ...ready, context: null })).toBe(false)
    expect(
      isPlanningReadyForChange({ ...ready, access: makePlanningAccess({ canWrite: false }) })
    ).toBe(false)
    expect(isPlanningReadyForChange({ ...ready, revision: null })).toBe(false)
    expect(
      isPlanningReadyForChange({ ...ready, phase: { kind: 'loading', lastWrite: null } })
    ).toBe(false)
    expect(
      isPlanningReadyForChange({
        ...ready,
        phase: {
          kind: 'writing',
          write: {
            execution: {
              mutationId: 'm1',
              baseRevision: 4,
              intent: { operation: 'allocation.delete', id: 'a1' },
            },
            kind: 'new',
          },
          readError: null,
        },
      })
    ).toBe(true)
    expect(
      isPlanningReadyForChange({
        ...ready,
        phase: {
          kind: 'writing',
          write: {
            execution: {
              mutationId: 'm1',
              baseRevision: 4,
              intent: { operation: 'allocation.delete', id: 'a1' },
            },
            kind: 'new',
          },
          readError: new Error('Offline'),
        },
      })
    ).toBe(false)
  })
})
