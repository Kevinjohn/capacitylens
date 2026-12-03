import type { ApplicationService } from '@adonisjs/core/types'
import ManagedAccountMiddleware from '@kevinjohn/adonisjs-account-kit/middleware/managed_account'

/**
 * Binds the Account Kit check the account gate's `limited` access runs: a valid sign-in through the
 * managed guard, which a limited account also passes. The container builds the gate with it.
 */
export default class AccountGateProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(ManagedAccountMiddleware, async () => {
      const { managedGuard } = await import('#services/auth/managed_guard')
      return new ManagedAccountMiddleware({
        kit: async () => {
          const { default: accountKit } =
            await import('@kevinjohn/adonisjs-account-kit/services/main')
          return accountKit
        },
        guard: managedGuard,
        active: false,
      })
    })
  }
}
