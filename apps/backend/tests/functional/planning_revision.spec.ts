import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { replaceWithSeed } from '#tests/helpers/state_fixture'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import InvariantViolationException from '#exceptions/invariant_violation_exception'

const planningRevisions = new PlanningRevisionService(new PlanningEventsService())

test.group('company planning revision storage', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => replaceWithSeed())

  test('defaults old companies to zero and advances once per company transaction', async ({
    assert,
  }) => {
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-studio')),
      0
    )

    const results = await db.transaction(async (trx) => {
      const first = await planningRevisions.advancePlanningRevision(trx, 'a-studio')
      const repeated = await planningRevisions.advancePlanningRevision(trx, 'a-studio')
      const otherCompany = await planningRevisions.advancePlanningRevision(trx, 'a-loft')
      assert.equal(await planningRevisions.getPlanningRevision(trx, 'a-studio'), 1)
      return [first, repeated, otherCompany]
    })
    assert.deepEqual(results, [1, 1, 1])
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-studio')),
      1
    )
    assert.equal(
      await db.transaction((trx) => planningRevisions.advancePlanningRevision(trx, 'a-studio')),
      2
    )
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-studio')),
      2
    )
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-loft')),
      1
    )
  })

  test('a skipped increment cannot return a new revision', async ({ assert }) => {
    await db.transaction((trx) => planningRevisions.advancePlanningRevision(trx, 'a-studio'))
    await db.rawQuery(`CREATE TRIGGER skip_revision BEFORE UPDATE ON company_planning_revisions
      BEGIN SELECT RAISE(IGNORE); END`)
    try {
      await assert.rejects(
        () => db.transaction((trx) => planningRevisions.advancePlanningRevision(trx, 'a-studio')),
        InvariantViolationException
      )
    } finally {
      await db.rawQuery('DROP TRIGGER skip_revision')
    }
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-studio')),
      1
    )
  })

  test('rolls back a revision advance with the caller transaction', async ({
    assert,
    db: dbAssert,
  }) => {
    await assert.rejects(
      () =>
        db.transaction(async (trx) => {
          await planningRevisions.advancePlanningRevision(trx, 'a-studio')
          throw new Error('rollback')
        }),
      /rollback/
    )
    assert.equal(
      await db.transaction((trx) => planningRevisions.getPlanningRevision(trx, 'a-studio')),
      0
    )
    await dbAssert.assertMissing('company_planning_revisions', { company_id: 'a-studio' })
  })
})
