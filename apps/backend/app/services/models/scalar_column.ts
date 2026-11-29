import { isIsoInstant } from '@capacitylens/shared/account/types'
import { DateTime } from 'luxon'
import { isOneOf } from '@kevinjohn/adonisjs-lucid-checked-columns'

/** Accepts a weekday number, 0 (Sunday) to 6 (Saturday), in a JSON column. */
export const isWeekday = isOneOf([0, 1, 2, 3, 4, 5, 6] as const)

/** Column options for a nullable flag stored as 1 or 0; any other value is refused both ways. */
export function booleanColumn(
  table: string,
  column: string
): {
  prepare: (value: unknown) => boolean | null
  consume: (value: unknown) => boolean | null
} {
  const refuse = () => new Error(`Invalid persisted boolean in ${table}.${column}`)
  return {
    // The SQLite driver binds true and false as 1 and 0.
    prepare: (value: unknown) => {
      if (value === null || typeof value === 'boolean') return value
      throw refuse()
    },
    consume: (value: unknown) => {
      if (value === null) return null
      if (value === 0 || value === 1) return value === 1
      throw refuse()
    },
  }
}

/** A column's own step from a stored value to its wire value, used when rows are read without models. */
export type StoredToWire = (value: unknown) => unknown

/**
 * The stored-to-wire step a column declares in its `meta`, or undefined when it has none and its
 * value goes through `consume` then `serialize`.
 */
export function storedToWire(meta: unknown): StoredToWire | undefined {
  if (typeof meta !== 'object' || meta === null || !('storedToWire' in meta)) return undefined
  return typeof meta.storedToWire === 'function' ? (meta.storedToWire as StoredToWire) : undefined
}

/**
 * Column options for an instant stored and serialised as the canonical UTC ISO string
 * (`Date#toISOString()`), so storage and the wire keep the exact string they hold today.
 * `consume` then `serialize` returns the stored string unchanged, so the column also declares that
 * step in `meta.storedToWire`: the same check, without building a date-time.
 */
export function timestampColumn(
  table: string,
  column: string
): {
  prepare: (value: unknown) => string | null | undefined
  consume: (value: unknown) => DateTime | null
  serialize: (value: unknown) => string | null | undefined
  meta: { storedToWire: (value: unknown) => string | null }
} {
  const toCanonical = (value: unknown) => {
    if (value === undefined || value === null) return value
    if (DateTime.isDateTime(value) && value.isValid) return value.toJSDate().toISOString()
    throw new Error(`Invalid timestamp in ${table}.${column}`)
  }
  const readStored = (value: unknown) => {
    if (value === null) return null
    if (!isIsoInstant(value)) {
      throw new Error(`Invalid persisted timestamp in ${table}.${column}`)
    }
    return value
  }
  return {
    prepare: toCanonical,
    consume: (value: unknown) => {
      const stored = readStored(value)
      return stored === null ? null : DateTime.fromMillis(Date.parse(stored), { zone: 'utc' })
    },
    serialize: toCanonical,
    meta: { storedToWire: readStored },
  }
}
