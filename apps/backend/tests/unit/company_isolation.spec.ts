import { test } from '@japa/runner'
import { errors } from '@kevinjohn/adonisjs-lucid-scoped-models'
import { transactionalDatabase } from '#tests/helpers/transactional_database'
import Client from '#models/client'
import CompanyPlanningRevision from '#models/company_planning_revision'
import { ClientFactory } from '#database/factories/client_factory'
import { CompanyFactory } from '#database/factories/company_factory'

test.group('company isolation', (group) => {
  transactionalDatabase(group)
  group.each.setup(async () => {
    await CompanyFactory.merge([
      { id: 'a-studio', name: 'Wayne Enterprises' },
      { id: 'a-loft', name: 'Stark Industries' },
    ]).createMany(2)
    await ClientFactory.merge([
      { id: 'c-wayne', companyId: 'a-studio', name: 'Wayne' },
      { id: 'c-gotham', companyId: 'a-studio', name: 'Gotham' },
      { id: 'c-control', companyId: 'a-studio', name: 'Control' },
      { id: 'c-stark', companyId: 'a-loft', name: 'Stark' },
    ]).createMany(4)
  })

  test('rejects unscoped reads and bulk writes', async ({ assert, db }) => {
    await assert.rejects(() => Client.query().pojo(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(() => Client.query(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    assert.throws(() => Client.unscoped(), errors.E_SCOPED_MODEL_UNSCOPED_DISALLOWED)
    await assert.rejects(
      () => Client.query().update({ name: 'Changed' }),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(() => Client.query().delete(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await db.assertHas('clients', { id: 'c-wayne', name: 'Wayne' })
    await db.assertHas('clients', { id: 'c-stark', name: 'Stark' })
  })

  test('limits model and plain-object reads to the selected company', async ({ assert }) => {
    const clients = await Client.forScope('a-studio')
      .where('id', 'c-wayne')
      .orWhereIn('id', ['c-gotham', 'c-stark'])
      .orderBy('id')
    assert.deepEqual(
      clients.map((client) => client.id),
      ['c-gotham', 'c-wayne']
    )

    const plainClients = await Client.query()
      .withScopes((scopes) => scopes.applyScope('a-studio'))
      .pojo<{ id: string }>()
      .where('id', 'c-wayne')
      .orWhereIn('id', ['c-gotham', 'c-stark'])
      .orderBy('id')
    assert.deepEqual(
      plainClients.map((client) => client.id),
      ['c-gotham', 'c-wayne']
    )
  })

  test('keeps bulk writes inside the selected company with OR conditions', async ({ db }) => {
    await Client.forScope('a-studio')
      .where('id', 'c-wayne')
      .orWhereIn('id', ['c-gotham', 'c-stark'])
      .update({ name: 'Updated Wayne' })
    await db.assertHas('clients', { id: 'c-wayne', name: 'Updated Wayne' })
    await db.assertHas('clients', { id: 'c-gotham', name: 'Updated Wayne' })
    await db.assertHas('clients', { id: 'c-control', name: 'Control' })
    await db.assertHas('clients', { id: 'c-stark', name: 'Stark' })

    await Client.forScope('a-studio')
      .where('id', 'c-wayne')
      .orWhereIn('id', ['c-gotham', 'c-stark'])
      .delete()
    await db.assertMissing('clients', { id: 'c-wayne' })
    await db.assertMissing('clients', { id: 'c-gotham' })
    await db.assertHas('clients', { id: 'c-control', name: 'Control' })
    await db.assertHas('clients', { id: 'c-stark', name: 'Stark' })
  })

  test('the database rejects changing a company through a scoped bulk update', async ({
    assert,
    db,
  }) => {
    await assert.rejects(
      () => Client.forScope('a-studio').where('id', 'c-wayne').update({ companyId: 'a-loft' }),
      /company_id is immutable/
    )
    await db.assertHas('clients', { id: 'c-wayne', company_id: 'a-studio' })
    await db.assertHas('clients', { id: 'c-stark', company_id: 'a-loft' })
  })

  test('rejects invalid company keys at runtime', ({ assert }) => {
    for (const key of ['', ' ', null, undefined, 42, {}, 'x'.repeat(256)]) {
      assert.throws(() => Client.forScope(key as string), errors.E_SCOPED_MODEL_INVALID_SCOPE)
    }
  })

  test('static finders reject unscoped reads', async ({ assert }) => {
    for (const read of [
      () => Client.find('c-wayne'),
      () => Client.findOrFail('c-wayne'),
      () => Client.findBy('name', 'Wayne'),
      () => Client.first(),
      () => Client.all(),
    ]) {
      await assert.rejects(read, errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    }
  })

  test('revision counters reject unscoped increments and decrements', async ({ assert }) => {
    await CompanyPlanningRevision.create({ companyId: 'a-studio', revision: 3 })
    await assert.rejects(
      () => CompanyPlanningRevision.query().increment('revision', 1),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => CompanyPlanningRevision.query().decrement('revision', 1),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    const stored = await CompanyPlanningRevision.forScope('a-studio').firstOrFail()
    assert.equal(stored.revision, 3)
  })
})

test.group('transactional database helper', (group) => {
  transactionalDatabase(group)

  test('a test may leave a row behind', async ({ db }) => {
    await CompanyFactory.merge({ id: 'a-gotham', name: 'Gotham', color: '#333' }).create()
    await db.assertHas('companies', { id: 'a-gotham' })
  })

  test('the next test starts without it', async ({ db }) => {
    await db.assertMissing('companies', { id: 'a-gotham' })
  })
})
