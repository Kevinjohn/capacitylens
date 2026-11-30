import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import AccountGateMiddleware from '#middleware/account_gate_middleware'
import type { GatedRouteAccess } from '#middleware/account_gate_middleware'

/**
 * Authenticates the request with the route's guards before its handler runs. A route that names its
 * `access` passes the account gate first, so a gate refusal answers before authentication runs. Each
 * signed-in route group names this one middleware, which keeps the gate and authentication together
 * and in that order.
 */
@inject()
export default class AuthMiddleware {
  #gate: AccountGateMiddleware

  constructor(gate: AccountGateMiddleware) {
    this.#gate = gate
  }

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
    return this.#gate.handle(ctx, authenticate, { access: options.access })
  }
}
