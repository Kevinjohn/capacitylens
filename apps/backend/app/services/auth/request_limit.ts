import { createHash } from 'node:crypto'

const maxLimit = 1_000_000

/** The configured requests a minute, or the default when unset; 0 turns the limit off. */
export function readApiLimit(configured: number | undefined, inProduction: boolean): number {
  if (configured === undefined) return inProduction ? 300 : 0
  return Number.isSafeInteger(configured) && configured > 0 && configured <= maxLimit
    ? configured
    : 0
}

/** Hashes the client address, which follows the HTTP server's proxy trust in `config/app.ts`. */
export function requestClientKey(clientAddress: string): string {
  return createHash('sha256').update(clientAddress).digest('hex')
}
