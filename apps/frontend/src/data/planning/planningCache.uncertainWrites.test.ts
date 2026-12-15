import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlanningMutationSuccess } from '@/api/planningContracts'
import type { PlanningSnapshot, PlanningTransport } from './planningCacheTypes'
import { setMasqueradeToken } from '@/api/masqueradeToken'
import { readPlanningProblem } from './planningNotices'
import {
  context,
  intent,
  makeCanonicalData,
  companyToday,
  makeReceipt,
  createHarness,
} from '@/test/planning/planningCacheTestKit'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'

afterEach(() => setMasqueradeToken(null))

type Execute = ReturnType<typeof vi.fn<PlanningTransport['execute']>>

const lostReplies: Array<{ name: string; lose: (execute: Execute) => void }> = [
  {
    name: 'an empty receipt',
    lose: (execute) => execute.mockResolvedValueOnce(null as unknown as PlanningMutationSuccess),
  },
  {
    name: 'a network failure',
    lose: (execute) => execute.mockRejectedValueOnce(new TypeError('offline')),
  },
  { name: 'HTTP 408', lose: (execute) => execute.mockRejectedValueOnce({ status: 408 }) },
  { name: 'HTTP 503', lose: (execute) => execute.mockRejectedValueOnce({ status: 503 }) },
  {
    name: 'a reused mutation id',
    lose: (execute) => execute.mockRejectedValueOnce({ status: 409, code: 'E_MUTATION_ID_REUSED' }),
  },
]

const serverData = makeCanonicalData({ name: 'Wayne Enterprises' })
const serverSnapshot: PlanningSnapshot = {
  revision: 3,
  access: makePlanningAccess(),
  data: serverData,
  today: companyToday,
}

type Read = ReturnType<typeof vi.fn<PlanningTransport['read']>>

/** One acknowledged write with an Undo entry, then a second write whose reply is lost and the
 * server reads that `nextReads` queues. */
async function afterLostReply(lose: (execute: Execute) => void, nextReads: (read: Read) => void) {
  const read = vi.fn<PlanningTransport['read']>()
  const execute = vi
    .fn<PlanningTransport['execute']>()
    .mockImplementationOnce(async (_context, execution) => makeReceipt(execution.mutationId, 2))
  const h = createHarness({ execute, read })
  h.cache.setContext(context)
  await h.readSnapshot({
    revision: 1,
    access: makePlanningAccess(),
    data: makeCanonicalData(),
    today: companyToday,
  })
  await h.cache.execute(h.cache.begin(), intent)
  lose(execute)
  nextReads(read)
  const readsBefore = read.mock.calls.length
  await expect(h.cache.execute(h.cache.begin(), intent)).rejects.toMatchObject({
    uncertain: true,
  })
  return { h, execute, reads: read.mock.calls.length - readsBefore }
}

describe('planning write whose reply was lost', () => {
  it.each(lostReplies)(
    'after $name, shows the server state and asks the person to check, without resending',
    async ({ lose }) => {
      const { h, execute, reads } = await afterLostReply(lose, (read) =>
        read.mockResolvedValueOnce(serverSnapshot)
      )
      expect(execute).toHaveBeenCalledTimes(2)
      expect(reads).toBe(1)
      expect(h.state().data).toEqual(serverData)
      expect(h.state().planning).toMatchObject({
        phase: { kind: 'ready', lastWrite: { kind: 'unconfirmed', mutationId: 'mutation-2' } },
        revision: 3,
      })
      expect(readPlanningProblem(h.state().planning)).toBe('unconfirmed')

      execute.mockImplementationOnce(async (_context, execution) =>
        makeReceipt(execution.mutationId, 4)
      )
      await h.cache.execute(h.cache.begin(), intent)
      expect(h.state().planning.phase).toMatchObject({
        kind: 'ready',
        lastWrite: { kind: 'acknowledged', revision: 4 },
      })
      expect(readPlanningProblem(h.state().planning)).toBeNull()
      expect(execute).toHaveBeenCalledTimes(3)
    }
  )

  it('shows the read failure first, then the unconfirmed change once a read succeeds', async () => {
    const { h, execute } = await afterLostReply(
      (lost) => lost.mockRejectedValueOnce(new TypeError('offline')),
      (read) =>
        read
          .mockRejectedValueOnce(new TypeError('read failed'))
          .mockResolvedValueOnce(serverSnapshot)
    )
    expect(h.state().planning.phase.kind).toBe('failed')
    expect(readPlanningProblem(h.state().planning)).toBe('unavailable')

    await expect(h.cache.refresh()).resolves.toBe(true)
    expect(h.state().planning.phase.kind).toBe('ready')
    expect(h.state().data).toEqual(serverData)
    expect(readPlanningProblem(h.state().planning)).toBe('unconfirmed')
    expect(execute).toHaveBeenCalledTimes(2)
  })
})
