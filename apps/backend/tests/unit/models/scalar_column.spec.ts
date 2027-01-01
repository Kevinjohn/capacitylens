import { test } from '@japa/runner'
import { DateTime, Settings } from 'luxon'
import { isWeekday } from '#services/models/scalar_column'
import { productModels } from '#services/models/product_models'
import AccountMemberResource from '#models/account_member_resource'
import AuditEntry from '#models/audit_entry'
import Client from '#models/client'
import CompanySetting from '#models/company_setting'
import Membership from '#models/membership'
import PlanningMutation from '#models/planning_mutation'

test.group('booleanColumn', () => {
  const column = Client.$getColumn('isPrivate')!
  const consume = (value: unknown) => column.consume!(value, 'isPrivate', new Client())
  const prepare = (value: unknown) => column.prepare!(value, 'isPrivate', new Client())

  test('consumes 1, 0 and null', ({ assert }) => {
    assert.isTrue(consume(1))
    assert.isFalse(consume(0))
    assert.isNull(consume(null))
  })

  test('keeps native booleans on read', ({ assert }) => {
    assert.isTrue(consume(true))
    assert.isFalse(consume(false))
  })

  test('refuses invalid stored values', ({ assert }) => {
    for (const value of ['true', 2]) {
      assert.throws(() => consume(value), /Invalid persisted boolean in clients\.is_private/)
    }
  })

  test('prepares true, false and null', ({ assert }) => {
    assert.isTrue(prepare(true))
    assert.isFalse(prepare(false))
    assert.isNull(prepare(null))
  })

  test('refuses to prepare a value that is not a boolean', ({ assert }) => {
    assert.throws(() => prepare('true'), /Invalid boolean value for clients\.is_private/)
  })
})

test.group('product timestamp columns', () => {
  const models = [
    ...Object.values(productModels),
    AccountMemberResource,
    AuditEntry,
    CompanySetting,
    Membership,
    PlanningMutation,
  ]
  const instants = ['createdAt', 'updatedAt', 'archivedAt']
  const canonical = [
    '2026-07-18T00:00:00.000Z',
    '1970-01-01T00:00:00.000Z',
    '9999-12-31T23:59:59.999Z',
  ]

  /** Every product instant column, with its table and stored column name. */
  const columns = models.flatMap((model) =>
    instants.flatMap((attribute) => {
      const column = model.$getColumn(attribute)
      return column ? [{ model, attribute, column }] : []
    })
  )

  test('every product instant is a checked ISO column, not a Lucid date-time', ({ assert }) => {
    assert.isAbove(columns.length, 30)
    for (const { model: Model, attribute, column } of columns) {
      assert.notEqual(column.meta?.type, 'datetime', `${Model.table}.${attribute}`)
      assert.isFunction(column.prepare, `${Model.table}.${attribute}`)
      assert.isFunction(column.consume, `${Model.table}.${attribute}`)
    }
  })

  test('keeps the canonical UTC ISO string unchanged both ways in any host zone', ({ assert }) => {
    for (const zone of ['system', 'Asia/Kolkata']) {
      Settings.defaultZone = zone
      try {
        for (const { model: Model, attribute, column } of columns) {
          for (const value of [...canonical, null]) {
            const where = `${zone} ${Model.table}.${attribute} ${value}`
            assert.strictEqual(column.consume!(value, attribute, new Model()), value, where)
            assert.strictEqual(column.prepare!(value, attribute, new Model()), value, where)
          }
        }
      } finally {
        Settings.defaultZone = 'system'
      }
    }
  })

  test('refuses any other spelling of an instant both ways', ({ assert }) => {
    const { column } = columns.find(
      (entry) => entry.model.table === 'clients' && entry.attribute === 'createdAt'
    )!
    for (const value of [
      '2026-07-18T00:00:00Z',
      '2026-07-18T00:00:00.000+00:00',
      'not-a-date',
      undefined,
      0,
      DateTime.fromISO('2026-07-18T00:00:00.000Z'),
    ]) {
      for (const [step, refusal] of [
        [column.consume!, /Invalid persisted timestamp in clients\.created_at/],
        [column.prepare!, /Invalid timestamp value for clients\.created_at/],
      ] as const) {
        assert.throws(() => step(value, 'createdAt', new Client()), refusal)
      }
    }
  })
})

test.group('weekday type guard', () => {
  test('the weekday type guard accepts each weekday from 0 to 6', ({ assert }) => {
    for (const day of [0, 1, 2, 3, 4, 5, 6]) assert.isTrue(isWeekday(day), `weekday ${day}`)
  })

  test('the weekday type guard rejects values outside the weekday numbers', ({ assert }) => {
    for (const value of [7, -1, 1.5, '1', null]) assert.isFalse(isWeekday(value), String(value))
  })
})
