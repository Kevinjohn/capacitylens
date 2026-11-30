import type { LucidModel, ModelAttributes } from '@adonisjs/lucid/types/model'

/**
 * The model attributes for a product row: every model column, with a missing value as null. Each
 * value goes to its column unchanged; the column's `prepare` checks it on the write. This is the
 * one way a product row becomes model attributes for a write.
 */
export function rowAttributes<Model extends LucidModel>(
  model: Model,
  row: object
): Partial<ModelAttributes<InstanceType<Model>>> {
  const values = row as Record<string, unknown>
  const attributes: Record<string, unknown> = {}
  for (const property of model.$columnsDefinitions.keys()) {
    attributes[property] = values[property] ?? null
  }
  // The loop covers exactly the model's columns, so the record is the model's attribute shape.
  return attributes as Partial<ModelAttributes<InstanceType<Model>>>
}
