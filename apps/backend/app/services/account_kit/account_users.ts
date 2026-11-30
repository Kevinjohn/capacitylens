import { createLucidAdapter } from '@kevinjohn/adonisjs-account-kit'
import { MAX_NAME_LENGTH, countUnicodeCharacters } from '@capacitylens/shared/lib/strings'
import InvariantViolationException from '#exceptions/invariant_violation_exception'

/**
 * The display name, the only registration field CapacityLens keeps on an Account Kit user, which the
 * sign-up routes have already validated.
 */
export function requireRegistrationDisplayName(data: unknown) {
  const name =
    data && typeof data === 'object' && typeof (data as { name?: unknown }).name === 'string'
      ? (data as { name: string }).name.trim()
      : ''
  if (!name || countUnicodeCharacters(name) > MAX_NAME_LENGTH) {
    throw new InvariantViolationException('A display name is required.')
  }
  return name
}

/** Account Kit's maintained Lucid adapter over the product user model and the default hasher. */
export const users = createLucidAdapter(
  async () => {
    const { default: User } = await import('#models/user')
    return User
  },
  {
    mapRegistrationData(data, user) {
      ;(user as unknown as { displayName: string }).displayName =
        requireRegistrationDisplayName(data)
    },
  }
)
