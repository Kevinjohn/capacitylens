import { test } from '@japa/runner'
import { errors } from '@kevinjohn/adonisjs-lucid-scoped-models'
import { transactionalDatabase } from '#tests/helpers/transactional_database'
import Client from '#models/client'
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
      { id: 'c-stark', companyId: 'a-loft', name: 'Stark' },
    ]).createMany(2)
  })

  test('rejects unscoped reads and bulk writes', async ({ assert, db }) => {
    await assert.rejects(() => Client.query().pojo(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(() => Client.query(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    assert.throws(() => Client.forScope(' '), errors.E_SCOPED_MODEL_INVALID_SCOPE)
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
      .orWhere('id', 'c-stark')
    assert.deepEqual(
      clients.map((client) => client.id),
      ['c-wayne']
    )

    const plainClients = await Client.query()
      .withScopes((scopes) => scopes.applyScope('a-loft'))
      .pojo<{ id: string }>()
      .where('id', 'c-stark')
      .orWhere('id', 'c-wayne')
    assert.deepEqual(
      plainClients.map((client) => client.id),
      ['c-stark']
    )
  })

  test('keeps bulk writes inside the selected company with OR conditions', async ({ db }) => {
    await Client.forScope('a-studio')
      .where('id', 'c-wayne')
      .orWhere('id', 'c-stark')
      .update({ name: 'Updated Wayne' })
    await db.assertHas('clients', { id: 'c-wayne', name: 'Updated Wayne' })
    await db.assertHas('clients', { id: 'c-stark', name: 'Stark' })

    await Client.forScope('a-studio').where('id', 'c-wayne').orWhere('id', 'c-stark').delete()
    await db.assertMissing('clients', { id: 'c-wayne' })
    await db.assertHas('clients', { id: 'c-stark', name: 'Stark' })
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
