import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import AdmissionMiddleware from '@kevinjohn/adonisjs-account-admission/middleware/admission'
import { E_ACCOUNT_KIT_INVALID_SESSION } from '@kevinjohn/adonisjs-account-kit/errors'
import ManagedAccountMiddleware from '@kevinjohn/adonisjs-account-kit/middleware/managed_account'
import { managedGuard } from '#services/auth/managed_guard'
import SignInRequiredException from '#exceptions/sign_in_required_exception'

/** What the gate asks of a route: `limited` needs a valid sign-in; `admitted` also needs admission. */
export type GatedRouteAccess = 'limited' | 'admitted'

/**
 * Applies a route's account gate before the handler runs: Account Kit's managed guard checks the
 * sign-in, and admission on product routes. The route's group, or the route itself, names the check
 * with the `access` option of the `auth` named middleware, which runs this gate first; a route
 * without the gate is public, and its handler answers a signed-out caller itself. Handlers still
 * verify the actor inside their own transaction.
 */
@inject()
export default class AccountGateMiddleware {
  #limited: ManagedAccountMiddleware<unknown>
  #admission: AdmissionMiddleware

  /** `limited` is the managed-guard check `AccountGateProvider` binds. */
  constructor(limited: ManagedAccountMiddleware<unknown>, admission: AdmissionMiddleware) {
    this.#limited = limited
    this.#admission = admission
  }

  async handle(ctx: HttpContext, next: NextFn, options: { access: GatedRouteAccess }) {
    try {
      // The check runs alone, so a refusal raised later by the handler is not mistaken for it.
      if (options.access === 'limited') {
        await this.#limited.handle(ctx, async () => undefined)
      } else {
        await this.#admission.handle(ctx, async () => undefined, { guard: managedGuard })
      }
    } catch (error) {
      // Keeps `E_SIGN_IN_REQUIRED`, which the browser reads, where the handler would send the Kit's
      // own code; every other refusal reaches the handler as it is.
      if (error instanceof E_ACCOUNT_KIT_INVALID_SESSION) throw new SignInRequiredException()
      throw error
    }
    return next()
  }
}
