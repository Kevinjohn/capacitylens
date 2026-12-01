import { randomBytes, scryptSync } from 'node:crypto'

/** The scrypt settings in `apps/backend/config/hash.ts`; a backend unit test pins the two together. */
const SCRYPT = { cost: 16384, blockSize: 8, parallelization: 5, maxmem: 33554432 }

const hashes = new Map()

/** PHC base64: standard alphabet without padding. */
function phcBase64(bytes) {
  return bytes.toString('base64').replace(/=+$/, '')
}

/**
 * The AdonisJS scrypt PHC string the backend stores for `password`. A disposable E2E database uses
 * it to give a fixture identity a known password, standing in for the confirmation page the E2E
 * servers cannot email. Each password is hashed once per process.
 */
export function hashFixturePassword(password) {
  const known = hashes.get(password)
  if (known) return known
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, 64, SCRYPT)
  const params = `n=${SCRYPT.cost},r=${SCRYPT.blockSize},p=${SCRYPT.parallelization}`
  const hash = `$scrypt$${params}$${phcBase64(salt)}$${phcBase64(key)}`
  hashes.set(password, hash)
  return hash
}
