import { BaseTransformer } from '@adonisjs/core/transformers'
import type { BaseModel } from '@adonisjs/lucid/orm'
import type { LucidModel, ModelColumnOptions, ModelObject } from '@adonisjs/lucid/types/model'
import { storedToWire, type StoredToWire } from '#services/models/scalar_column'

/** Produces a stored row's camelCase wire shape from the model's column serialisation. */
export default class RowTransformer extends BaseTransformer<InstanceType<typeof BaseModel>> {
  toObject(): ModelObject {
    return this.resource.serialize()
  }
}

export function transformRow(row: InstanceType<typeof BaseModel>): ModelObject {
  return new RowTransformer(row).toObject()
}

/**
 * Produces the wire shape of rows a model query read as plain objects, without building a model
 * instance per row. It applies the model's own column options as a hydrated model and its
 * `serialize()` do: each column the row holds is read through `consume`, then written through
 * `serialize` under its `serializeAs` name, in the row's column order; a column whose `serializeAs`
 * is null is left out, and a value that is not a column is dropped, as Lucid keeps it in `$extras`.
 * A column that declares its own stored-to-wire step in `meta` (see `timestampColumn`) is read
 * through that step instead, which returns what `consume` then `serialize` would.
 * The columns are resolved once, from the first row: every row of one query holds the same
 * columns in the same order, and a row that holds a different number fails the read.
 * The column options receive one blank row of the model; none of the product's options reads it.
 */
export function transformStoredRows(
  model: LucidModel,
  rows: readonly ModelObject[]
): ModelObject[] {
  if (rows.length === 0) return []
  const blank = new model()
  const keys = Object.keys(rows[0])
  const plan = keys.flatMap((key) => {
    const attribute =
      model.$keys.columnAliasesToAttributes.get(key) ?? model.$keys.columnsToAttributes.get(key)
    const column = attribute ? model.$getColumn(attribute) : undefined
    if (!attribute || !column) return []
    const toWire: StoredToWire = storedToWire(column.meta) ?? columnToWire(column, attribute, blank)
    return [{ key, name: column.serializeAs, toWire }]
  })
  return rows.map((stored) => {
    if (Object.keys(stored).length !== keys.length) {
      throw new Error(`Rows read from ${model.table} hold different columns`)
    }
    const row: ModelObject = {}
    for (const { key, name, toWire } of plan) {
      const value = toWire(stored[key])
      if (name) row[name] = value
    }
    return row
  })
}

/**
 * A column's `consume` then `serialize`, each applied when the column defines it. A column left out
 * of the wire is still consumed, so its stored value is checked, but never serialised.
 */
function columnToWire(
  column: ModelColumnOptions,
  attribute: string,
  blank: InstanceType<LucidModel>
): StoredToWire {
  const { consume, serialize, serializeAs } = column
  return (stored) => {
    const value = typeof consume === 'function' ? consume(stored, attribute, blank) : stored
    if (!serializeAs || typeof serialize !== 'function') return value
    return serialize(value, attribute, blank)
  }
}
