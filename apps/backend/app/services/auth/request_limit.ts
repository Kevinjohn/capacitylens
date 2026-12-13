import { createHash } from 'node:crypto'

const maxLimit = 1_000_000
const maxHeavyLimit = 20
const heavyLimitDivisor = 15

/** The configured requests a minute, or the default when unset; 0 turns the limit off. */
export function readApiLimit(configured: number | undefined, inProduction: boolean): number {
  if (configured === undefined) return inProduction ? 300 : 0
  return Number.isSafeInteger(configured) && configured > 0 && configured <= maxLimit
    ? configured
    : 0
}

/** The tighter requests-a-minute budget for heavy endpoints; 0 when the API limit is off. */
export function readHeavyApiLimit(configured: number | undefined, inProduction: boolean): number {
  const requests = readApiLimit(configured, inProduction)
  if (!requests) return 0
  return Math.max(1, Math.min(maxHeavyLimit, Math.floor(requests / heavyLimitDivisor)))
}

/** Hashes the client address, which follows the HTTP server's proxy trust in `config/app.ts`. */
export function requestClientKey(clientAddress: string): string {
  return createHash('sha256').update(clientAddress).digest('hex')
}

/** Hashes a signed-in user identifier so rate-limit rows never store raw account keys. */
export function requestActorKey(userId: string): string {
  return requestClientKey(`user:${userId}`)
}
