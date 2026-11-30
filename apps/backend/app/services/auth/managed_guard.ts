import { createManagedGuard } from '@kevinjohn/adonisjs-account-kit/http'

/**
 * Account Kit's adapter for the `web` session guard. Sign-in, sign-out, the account gate and the
 * view-as access all read and write the session through this one guard.
 */
export const managedGuard = createManagedGuard({
  strategy: 'session',
  name: 'web',
  loadUser: async () => {
    const { default: User } = await import('#models/user')
    return User
  },
})
