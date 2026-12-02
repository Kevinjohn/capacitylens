/**
 * Admits a confirmed identity in a disposable E2E database, standing in for the operator's
 * approval that a real installation needs.
 * @throws When the identity is absent.
 */
export function admitIdentity(databasePath: string, email: string): void
