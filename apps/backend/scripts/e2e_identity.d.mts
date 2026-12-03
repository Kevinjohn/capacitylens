import type { DatabaseSync } from 'node:sqlite'

/**
 * Records the operator invitation and approval for a confirmed identity in an open database,
 * standing in for the operator's approval a real installation needs. An existing row keeps its
 * invitation evidence and any pending request; its approval is replaced.
 * @throws When the identity is absent.
 */
export function admitIdentityInDatabase(
  db: DatabaseSync,
  email: string,
  options?: { invitedRole?: string | null }
): void

/**
 * Admits a confirmed identity in a disposable E2E database file.
 * @throws When the identity is absent.
 */
export function admitIdentity(databasePath: string, email: string): void
