import type { Client, Project } from '../types/entities.js'

// The fallback used when an id is absent, empty, or yields no alphanumerics, so a derived label is
// never left with an empty marker. Constant (not random) to keep {@link buildShortIdTag} deterministic;
// `0000` reads clearly as "no usable id".
const SHORT_ID_FALLBACK_TAG = '0000'

/**
 * Derive a short, stable, opaque tag from an entity id, for the labels that must distinguish rows
 * without exposing their real content (a private cover name, an anonymised soft-delete token). Pure:
 * a function of the id only. No Date, no Math.random.
 *
 * Format choice (documented): strip every non-alphanumeric character (so a UUID's hyphens go) and
 * take the first 12 of what remains, enough of a UUID to keep rows distinguishable without exposing
 * user data. A non-string, empty or alphanumeric-free id yields {@link SHORT_ID_FALLBACK_TAG}.
 */
export function buildShortIdTag(id: unknown): string {
  const tag = typeof id === 'string' ? id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) : ''
  return tag.length > 0 ? tag : SHORT_ID_FALLBACK_TAG
}

/** Stable, non-secret cover name used only when repairing malformed private data. Imported records
 * have already received their final remapped id, so the tag distinguishes rows without using the
 * private name. */
export function buildPrivateCodeNameFallback(id: unknown): string {
  return `Confidential #${buildShortIdTag(id)}`
}

const CODE_NAME_QUOTES = new Set(['"', '“', '”'])

/** Strip quotation marks a user may have typed around a code name. Quotes are display chrome, not data. */
export function normalizeCodeName(value: string): string {
  // Index scan rather than an end-anchored regex, which backtracks quadratically on long quote runs.
  const trimmed = value.trim()
  let start = 0
  let end = trimmed.length
  while (start < end && CODE_NAME_QUOTES.has(trimmed.charAt(start))) start++
  while (end > start && CODE_NAME_QUOTES.has(trimmed.charAt(end - 1))) end--
  return trimmed.slice(start, end).trim()
}

/** Code names always render inside straight double quotation marks. */
export function buildQuotedCodeName(value: string, id?: unknown): string {
  return `"${normalizeCodeName(value) || buildPrivateCodeNameFallback(id)}"`
}

/** Ordinary writes must supply a real code name when they make a client/project private. */
export function hasUsablePrivateCodeName(entity: Record<string, unknown>): boolean {
  return (
    entity.isPrivate !== true ||
    (typeof entity.codeName === 'string' && normalizeCodeName(entity.codeName).length > 0)
  )
}

/** Name value to pass into copy that already supplies its own surrounding quotation marks. Private
 * read projections already carry quotes, so remove only those outer marks to prevent `""Code""`. */
export function buildQuotedContextName(value: string): string {
  return normalizeCodeName(value)
}

type PrivateNamedEntity = Client | Project
declare const projectedPrivateName: unique symbol
type RawPrivateName = { [projectedPrivateName]?: never }
type ProjectedPrivateName = { readonly [projectedPrivateName]: true }
const projectedPrivateNames = new WeakMap<object, string>()

/**
 * Replace one private entity's real name with its quoted code name and clear the raw `codeName`
 * field to null. Public rows are returned unchanged. This is the server's field-level read
 * projection and is also used for write/conflict echoes, so no non-owner response path can drift.
 * The result type excludes projected rows from raw redaction, including after a clone or object spread.
 */
export function redactPrivateName<T extends PrivateNamedEntity>(
  entity: T & RawPrivateName
): T & ProjectedPrivateName
export function redactPrivateName<T extends PrivateNamedEntity>(entity: T): T {
  if (!entity.isPrivate) return entity
  // Track same-object projections outside the row and verify the name still matches. A quoted
  // name alone gives no proof that a stored row was projected.
  if (entity.codeName === null && projectedPrivateNames.get(entity) === entity.name) return entity
  const codeName = typeof entity.codeName === 'string' ? entity.codeName : ''
  const name = buildQuotedCodeName(codeName, entity.id)
  const projected = { ...entity, name, codeName: null }
  projectedPrivateNames.set(projected, name)
  return projected
}
