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
 * The column options receive one blank row of the model; none of the product's options reads it.
 */
export function transformStoredRows(
  model: LucidModel,
  rows: readonly ModelObject[]
): ModelObject[] {
  const blank = new model()
  const columns = new Map<
    string,
    { attribute: string; column: ModelColumnOptions; toWire: StoredToWire | undefined } | null
  >()
  const columnOf = (key: string) => {
    let found = columns.get(key)
    if (found === undefined) {
      const attribute =
        model.$keys.columnAliasesToAttributes.get(key) ?? model.$keys.columnsToAttributes.get(key)
      const column = attribute ? model.$getColumn(attribute) : undefined
      found = attribute && column ? { attribute, column, toWire: storedToWire(column.meta) } : null
      columns.set(key, found)
    }
    return found
  }
  return rows.map((stored) => {
    const row: ModelObject = {}
    for (const key of Object.keys(stored)) {
      const found = columnOf(key)
      if (!found) continue
      const { attribute, column, toWire } = found
      if (toWire) {
        const wire = toWire(stored[key])
        if (column.serializeAs) row[column.serializeAs] = wire
        continue
      }
      const value =
        typeof column.consume === 'function'
          ? column.consume(stored[key], attribute, blank)
          : stored[key]
      if (!column.serializeAs) continue
      row[column.serializeAs] =
        typeof column.serialize === 'function' ? column.serialize(value, attribute, blank) : value
    }
    return row
  })
}
