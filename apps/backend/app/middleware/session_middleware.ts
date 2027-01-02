import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import SessionMiddleware from '@adonisjs/session/session_middleware'

/** Public page loads, redirects, missing assets and health probes never need a session. */
const SESSION_FREE_ROUTES = new Set(['spa_fallback', 'health.live', 'health.ready'])

export default class RoutedSessionMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (ctx.route?.name && SESSION_FREE_ROUTES.has(ctx.route.name)) return next()

    const sessions = await ctx.containerResolver.make(SessionMiddleware)
    return sessions.handle(ctx, next)
  }
}
