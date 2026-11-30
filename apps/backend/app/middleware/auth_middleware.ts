import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import AccountGateMiddleware from '#middleware/account_gate_middleware'
import type { GatedRouteAccess } from '#middleware/account_gate_middleware'

const gate = new AccountGateMiddleware()

/**
 * Authenticates the request with the route's guards before its handler runs. A signed-in route
 * group also names its `access`, which the account gate checks first; a gate refusal answers before
 * authentication runs, as it did when the two were listed one after the other. Each signed-in route
 * group names one middleware, so the gate and authentication cannot be listed apart or in the wrong
 * order.
 */
export default class AuthMiddleware {
  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: { guards?: (keyof Authenticators)[]; access?: GatedRouteAccess } = {}
  ) {
    const authenticate = async () => {
      await ctx.auth.authenticateUsing(options.guards)
      return next()
    }
    if (!options.access) return authenticate()
    return gate.handle(ctx, authenticate, { access: options.access })
  }
}
