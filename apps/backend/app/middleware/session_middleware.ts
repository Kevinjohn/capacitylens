import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import SessionMiddleware from '@adonisjs/session/session_middleware'

/** Public page loads, redirects and missing assets never need a session. */
export default class RoutedSessionMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (ctx.route?.name === 'spa_fallback') return next()

    const sessions = await ctx.containerResolver.make(SessionMiddleware)
    return sessions.handle(ctx, next)
  }
}
