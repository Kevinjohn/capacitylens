import type { Client, ISOTimestamp, Resource } from '../../types/entities.js'
import { parseISOTimestamp } from '../../lib/isoDates.js'
import { buildShortIdTag } from '../privateNames.js'
import { resolveLifecycleStatus } from './types.js'
import type { LifecycleFields } from './types.js'

/** The shared archive guard also reads the Internal client's built-in marker. */
type ArchivableFields = LifecycleFields & Partial<Pick<Client, 'builtin'>>

/**
 * May this entity be archived? Pure affordance predicate for active entities other than Internal. Lets a caller enable an "Archive" control without a try/catch; it is the single-source
 * check the {@link archive} transition itself re-uses, so the affordance and the transition can't
 * disagree (mirrors access.ts's `can*` predicates).
 *
 * @param entity - the entity to test.
 * @returns Whether the entity is eligible for archiving.
 */
export function canArchive(entity: ArchivableFields): boolean {
  return entity.builtin !== true && resolveLifecycleStatus(entity) === 'active'
}

/**
 * May this entity be un-archived (restored to active)? Pure affordance predicate, true iff the
 * entity is currently `'archived'`; an `'active'` entity has nothing to undo.
 *
 * @param entity - the entity to test.
 * @returns `true` iff {@link resolveLifecycleStatus} is `'archived'`.
 */
export function canRestore(entity: LifecycleFields): boolean {
  return resolveLifecycleStatus(entity) === 'archived'
}

/** Why a lifecycle transition was refused. */
export type LifecycleTransitionErrorCode = 'already_inactive' | 'invalid_transition'

/** A lifecycle precondition failure that API adapters may classify without inspecting prose. */
export class LifecycleTransitionError extends Error {
  readonly code: LifecycleTransitionErrorCode

  constructor(code: LifecycleTransitionErrorCode, message: string) {
    super(message)
    this.name = 'LifecycleTransitionError'
    this.code = code
  }
}

/**
 * Archive an entity (active → archived). Returns a new object with `archivedAt` set to `nowISO`; the
 * input is not mutated and every other field flows through unchanged (the generic `<T>` preserves the
 * concrete type, so `archive(aResource)` returns a `Resource`).
 *
 * The shared {@link canArchive} guard rejects the built-in Internal client and archived entities.
 *
 * @param entity - the entity to archive (must be `'active'`).
 * @param nowISO - the caller-supplied archive timestamp (the store/server owns the clock).
 * @returns a new entity of the same type with a canonical `archivedAt`.
 * @throws {LifecycleTransitionError} if the entity or timestamp is ineligible.
 */
export function archive<T extends ArchivableFields>(entity: T, nowISO: ISOTimestamp): T {
  if (!canArchive(entity)) {
    if (entity.builtin === true) {
      throw new LifecycleTransitionError(
        'invalid_transition',
        'Cannot archive the Internal client.'
      )
    }
    throw new LifecycleTransitionError(
      'already_inactive',
      'Cannot archive: entity is already archived.'
    )
  }
  const archivedMs = parseISOTimestamp(nowISO)
  if (archivedMs === null) {
    throw new LifecycleTransitionError(
      'invalid_transition',
      'Cannot archive: archive time must be a valid ISO timestamp.'
    )
  }
  return Object.assign({ ...entity }, { archivedAt: new Date(archivedMs).toISOString() })
}

/** Restore an archived entity to active without mutating it by removing archivedAt.
 * @throws LifecycleTransitionError when the entity is not archived. */
export function restore<T extends LifecycleFields>(entity: T): T {
  if (!canRestore(entity)) {
    throw new LifecycleTransitionError(
      'invalid_transition',
      `Cannot restore: entity is ${resolveLifecycleStatus(entity)}, not archived.`
    )
  }
  // Remove archivedAt to represent the active state by absence.
  return Object.assign({ ...entity }, { archivedAt: null })
}

/**
 * Scrub a Resource's name and job title for anonymisation, preserving all other fields.
 * Returns a new Resource with a deterministic token from {@link buildShortIdTag}, for every resource kind.
 * This standalone transform sets no tombstones; callers scrub dependent notes and avatars.
 * Extend this scrub if Resource gains personal fields such as an email address. Authentication-member
 * erasure remains a separate server concern because those fields do not exist on a Resource.
 */
export function obfuscateResource(resource: Resource): Resource {
  return {
    ...resource,
    name: `Removed person #${buildShortIdTag(resource.id)}`,
    jobTitle: 'Removed resource',
  }
}
