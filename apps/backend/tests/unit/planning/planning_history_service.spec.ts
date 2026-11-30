import { test } from '@japa/runner'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { PlanningHistoryService } from '#services/planning/planning_history_service'

test.group('planning history service', () => {
  test('samples the clock after the history row has been read', async ({ assert }) => {
    const committedAt = Date.parse('2026-09-01T00:00:00.000Z')
    let now = committedAt + 2 * 60 * 60 * 1000 - 1
    let clockReads = 0
    let resolveRow!: (row: unknown) => void
    const rowPending = new Promise<unknown>((resolve) => {
      resolveRow = resolve
    })
    let query: { where: () => typeof query; first: () => Promise<unknown> }
    query = { where: () => query, first: () => rowPending }
    // The fake transaction only implements the query chain used by readHistory.
    const trx = { from: () => query } as unknown as TransactionClientContract
    const service = new PlanningHistoryService()
    const owner = {
      companyId: 'company-1',
      sessionId: 1,
      actorId: 'actor-1',
      historyId: 'history-1',
    }

    const result = service.readHistory({
      trx,
      owner,
      revision: 3,
      readNow: () => {
        clockReads += 1
        return now
      },
    })
    assert.equal(clockReads, 0)
    now = committedAt + 2 * 60 * 60 * 1000
    resolveRow({
      account_session_id: owner.sessionId,
      actor_id: owner.actorId,
      history_id: owner.historyId,
      revision: 3,
      entries_json: JSON.stringify({ past: [{ committedAt }], future: [] }),
    })

    assert.deepEqual(await result, { past: [], future: [] })
    assert.equal(clockReads, 1)
  })
})
