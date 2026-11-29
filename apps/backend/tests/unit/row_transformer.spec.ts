import { test } from '@japa/runner'
import { BaseModel, column } from '@adonisjs/lucid/orm'
import { FIXTURE_TIME_OFF } from '@capacitylens/shared/data/fixtures'
import TimeOff from '#models/time_off'
import { transformRow, transformStoredRows } from '#transformers/row_transformer'
import { booleanColumn } from '#services/models/scalar_column'

test.group('row transformer', () => {
  /** A model with a renamed, a hidden and a converted column, which no product model has together. */
  class Booking extends BaseModel {
    @column({ isPrimary: true }) declare id: string
    @column({ serializeAs: 'from' }) declare startDate: string
    @column({ serializeAs: null }) declare secret: string
    @column(booleanColumn('bookings', 'is_open')) declare isOpen: boolean | null
  }

  test('produces a stored row in its wire shape and key order, without deletion metadata', ({
    assert,
  }) => {
    const stored = TimeOff.$createFromAdapterResult({
      company_id: FIXTURE_TIME_OFF.companyId,
      created_at: FIXTURE_TIME_OFF.createdAt,
      end_date: FIXTURE_TIME_OFF.endDate,
      id: FIXTURE_TIME_OFF.id,
      note: FIXTURE_TIME_OFF.note,
      resource_id: FIXTURE_TIME_OFF.resourceId,
      start_date: FIXTURE_TIME_OFF.startDate,
      type: FIXTURE_TIME_OFF.type,
      updated_at: FIXTURE_TIME_OFF.updatedAt,
      deleted_at: null,
      deleted_batch_id: 'group-1',
    })
    if (!stored) throw new Error('The stored row did not load')
    const row = transformRow(stored)
    assert.deepEqual(row, { ...FIXTURE_TIME_OFF })
    assert.deepEqual(Object.keys(row), [
      'companyId',
      'createdAt',
      'endDate',
      'id',
      'note',
      'resourceId',
      'startDate',
      'type',
      'updatedAt',
    ])
  })

  test('produces a row read as a plain object as the hydrated model serialises it', ({
    assert,
  }) => {
    const stored = {
      is_open: 1,
      secret: 'Kryptonite',
      id: 'booking-1',
      total: 3,
      start_date: '2026-11-30',
    }
    const [row] = transformStoredRows(Booking, [stored])
    assert.deepEqual(row, { isOpen: true, id: 'booking-1', from: '2026-11-30' })
    const model = Booking.$createFromAdapterResult(stored)
    if (!model) throw new Error('The stored row did not load')
    assert.equal(JSON.stringify(row), JSON.stringify(transformRow(model)))
    assert.throws(
      () => transformStoredRows(Booking, [{ ...stored, is_open: 2 }]),
      'Invalid persisted boolean in bookings.is_open'
    )
    assert.throws(
      () => transformStoredRows(Booking, [stored, { ...stored, is_open: 2 }]),
      'Invalid persisted boolean in bookings.is_open'
    )
  })

  test('refuses rows of one read that hold different columns', ({ assert }) => {
    const stored = { id: 'booking-1', start_date: '2026-11-30', is_open: 0 }
    for (const other of [
      { ...stored, secret: 'Kryptonite' },
      { id: 'booking-2', is_open: 1 },
    ]) {
      assert.throws(
        () => transformStoredRows(Booking, [stored, other]),
        'Rows read from bookings hold different columns'
      )
    }
  })

  test('consumes a column left out of the wire without serialising it', ({ assert }) => {
    class Ticket extends BaseModel {
      @column({ isPrimary: true }) declare id: string
      @column({
        serializeAs: null,
        consume: (value: unknown) => {
          if (typeof value !== 'string') throw new Error('Invalid persisted code in tickets.code')
          return value
        },
        serialize: () => {
          throw new Error('A hidden column was serialised')
        },
      })
      declare code: string
    }
    assert.deepEqual(transformStoredRows(Ticket, [{ id: 'ticket-1', code: 'GL-1' }]), [
      { id: 'ticket-1' },
    ])
    assert.throws(
      () => transformStoredRows(Ticket, [{ id: 'ticket-1', code: 7 }]),
      'Invalid persisted code in tickets.code'
    )
  })

  test('reads a timestamp column through its declared step and refuses a noncanonical one', ({
    assert,
  }) => {
    const stored = {
      company_id: FIXTURE_TIME_OFF.companyId,
      created_at: FIXTURE_TIME_OFF.createdAt,
      end_date: FIXTURE_TIME_OFF.endDate,
      id: FIXTURE_TIME_OFF.id,
      note: FIXTURE_TIME_OFF.note,
      resource_id: FIXTURE_TIME_OFF.resourceId,
      start_date: FIXTURE_TIME_OFF.startDate,
      type: FIXTURE_TIME_OFF.type,
      updated_at: FIXTURE_TIME_OFF.updatedAt,
      deleted_at: null,
      deleted_batch_id: null,
    }
    const [row] = transformStoredRows(TimeOff, [stored])
    const model = TimeOff.$createFromAdapterResult(stored)
    if (!model) throw new Error('The stored row did not load')
    assert.deepEqual(row, { ...FIXTURE_TIME_OFF })
    assert.equal(JSON.stringify(row), JSON.stringify(transformRow(model)))
    for (const createdAt of ['2026-07-18T00:00:00Z', undefined]) {
      assert.throws(
        () => transformStoredRows(TimeOff, [{ ...stored, created_at: createdAt }]),
        'Invalid persisted timestamp in time_off.created_at'
      )
    }
  })
})
